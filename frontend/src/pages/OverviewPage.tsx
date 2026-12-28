import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  Blocks,
  CheckCircle2,
  FlaskConical,
  Link2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
} from 'lucide-react';
import {
  api,
  type Batch,
  type FraudAlert,
  type Hive,
  type LedgerBlock,
  type LedgerVerify,
} from '../api/client';
import { HexIconBadge } from '../components/HexIconBadge';
import { ErrorBanner } from '../components/ErrorBanner';
import { CardSkeleton, KpiSkeletonGrid } from '../components/LoadingSkeleton';

interface OverviewPageProps {
  onLedgerStatusChange?: (valid: boolean | null) => void;
}

const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.06 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.28, ease: 'easeOut' } },
};

export function OverviewPage({ onLedgerStatusChange }: OverviewPageProps) {
  const [hives, setHives] = useState<Hive[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [alerts, setAlerts] = useState<FraudAlert[]>([]);
  const [ledger, setLedger] = useState<LedgerVerify | null>(null);
  const [blocks, setBlocks] = useState<LedgerBlock[]>([]);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [h, b, a, lv, blks] = await Promise.all([
        api.getHives(),
        api.getBatches(),
        api.getAlerts({ resolved: false }),
        api.verifyLedger(),
        api.getLedgerBlocks(),
      ]);
      setHives(h);
      setBatches(b);
      setAlerts(a);
      setLedger(lv);
      setBlocks(blks);
      onLedgerStatusChange?.(lv.valid);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data.');
      onLedgerStatusChange?.(null);
    } finally {
      setLoading(false);
    }
  }, [onLedgerStatusChange]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleVerifyLedger = async () => {
    setVerifying(true);
    try {
      const lv = await api.verifyLedger();
      const blks = await api.getLedgerBlocks();
      setLedger(lv);
      setBlocks(blks);
      onLedgerStatusChange?.(lv.valid);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification request failed.');
    } finally {
      setVerifying(false);
    }
  };

  const activeBatches = batches.filter((b) => b.status === 'active').length;
  const healthyHives = hives.filter((h) => h.status === 'healthy').length;
  const recentBlocks = blocks.slice(-5);

  const kpis = [
    {
      label: 'Active Hives',
      value: hives.length,
      sub: `${healthyHives} healthy • ${hives.length - healthyHives} monitored`,
      icon: Activity,
      tone: 'amber' as const,
    },
    {
      label: 'Verified Batches',
      value: activeBatches,
      sub: `${batches.length} total batches tracked`,
      icon: FlaskConical,
      tone: 'emerald' as const,
    },
    {
      label: 'Ledger Blocks',
      value: ledger?.total_blocks ?? blocks.length,
      sub: 'SHA-256 hash-chained events',
      icon: Blocks,
      tone: 'amber' as const,
    },
    {
      label: 'Active Fraud Alerts',
      value: alerts.length,
      sub: alerts.length === 0 ? 'All checks clear' : 'Unresolved anomalies',
      icon: ShieldAlert,
      tone: alerts.length > 0 ? ('crimson' as const) : ('emerald' as const),
    },
  ];

  return (
    <div className="space-y-8">
      {/* Hero header */}
      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div
          aria-hidden="true"
          className="pointer-events-none -top-8 -left-8 absolute h-32 w-72 rounded-full bg-amber-500/10 blur-3xl"
        />
        <div className="relative">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-amber-400/80">
            Live Telemetry & Cryptographic Proof
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-bold tracking-tight text-amber-50">
            Overview & Live Integrity
          </h1>
          <p className="mt-1.5 text-sm text-cream/70 max-w-2xl">
            Real-time snapshot of connected apiaries, verified honey batches, and immutable SHA-256 ledger health.
          </p>
        </div>

        <button
          onClick={() => void loadData()}
          className="inline-flex items-center gap-2 self-start sm:self-auto rounded-xl border border-amber-500/25 bg-surface/80 px-4 py-2 text-xs font-medium text-amber-200 transition hover:border-amber-400/50 hover:bg-amber-500/10"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Snapshot
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void loadData()} />}

      {loading ? (
        <>
          <KpiSkeletonGrid />
          <CardSkeleton height="h-72" />
        </>
      ) : (
        <>
          {/* KPI Cards */}
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="show"
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5"
          >
            {kpis.map((kpi) => (
              <motion.div
                key={kpi.label}
                variants={itemVariants}
                className="glass-card-hover p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                      {kpi.label}
                    </p>
                    <p className="mt-2 font-display text-4xl font-bold tracking-tight text-amber-50">
                      {kpi.value}
                    </p>
                  </div>
                  <HexIconBadge icon={kpi.icon} tone={kpi.tone} size="md" />
                </div>
                <p className="font-mono text-[11px] text-amber-200/60">{kpi.sub}</p>
              </motion.div>
            ))}
          </motion.div>

          {/* Interactive Live Ledger Verification Card */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.15 }}
            className={`glass-card-hover p-6 sm:p-7 ${
              ledger?.valid === false ? 'border-red-500/50 animate-crimson-pulse' : ''
            }`}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="flex items-start gap-4">
                <HexIconBadge
                  icon={ledger?.valid === false ? ShieldX : ShieldCheck}
                  tone={ledger?.valid === false ? 'crimson' : 'emerald'}
                  size="lg"
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="font-display text-xl font-semibold text-amber-50">
                      Live Ledger Integrity Verification
                    </h2>
                    {ledger && (
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-semibold ${
                          ledger.valid
                            ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300 shadow-[0_0_18px_-4px_rgba(16,185,129,0.6)]'
                            : 'border-red-500/40 bg-red-500/15 text-red-300'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {ledger.valid
                          ? '100% Tamper-Free'
                          : `Tampered Block #${ledger.tampered_block_id}`}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-cream/65">
                    Recomputes every SHA-256 hash (<span className="font-mono text-amber-300">prev_hash + payload_json + timestamp</span>) across{' '}
                    <span className="font-mono text-amber-200">{ledger?.total_blocks ?? 0}</span> chained blocks.
                  </p>
                </div>
              </div>

              <button
                onClick={() => void handleVerifyLedger()}
                disabled={verifying}
                className="btn-honey inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm shrink-0 disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${verifying ? 'animate-spin' : ''}`} />
                {verifying ? 'Verifying Chain…' : 'Verify Chain Now'}
              </button>
            </div>

            {/* Cryptographic Chain-Link Visual */}
            <div className="mt-7 overflow-x-auto pb-2">
              <div className="flex items-center gap-2 min-w-max">
                {recentBlocks.map((blk, i) => (
                  <div key={blk.id} className="flex items-center gap-2">
                    <div
                      className={`w-48 rounded-xl border p-3.5 backdrop-blur-md transition ${
                        ledger?.tampered_block_id === blk.id
                          ? 'border-red-500/60 bg-red-950/25'
                          : 'border-amber-500/20 bg-[#090B10]/70 hover:border-amber-400/45'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px] font-semibold text-amber-400">
                          BLOCK #{blk.index}
                        </span>
                        <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[9px] text-emerald-300 border border-emerald-500/20">
                          SHA-256
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs font-medium text-slate-200 truncate">
                        {blk.event_type}
                      </p>
                      <p className="mt-2 font-mono text-[10px] text-slate-400 truncate">
                        prev: {blk.prev_hash.slice(0, 12)}…
                      </p>
                      <p className="font-mono text-[10px] text-amber-300/90 truncate">
                        hash: {blk.current_hash.slice(0, 12)}…
                      </p>
                    </div>
                    {i < recentBlocks.length - 1 && (
                      <div className="flex items-center text-amber-400/60">
                        <Link2 className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {blocks.length > 5 && (
                <p className="mt-2.5 font-mono text-[11px] text-slate-500">
                  Showing latest 5 of {blocks.length} immutable blocks in the chain.
                </p>
              )}
            </div>
          </motion.section>
        </>
      )}
    </div>
  );
}
