import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  FlaskConical,
  ShieldAlert,
} from 'lucide-react';
import { api, type LabReport, type Transaction } from '../api/client';
import { ErrorBanner } from '../components/ErrorBanner';
import { CardSkeleton } from '../components/LoadingSkeleton';
import { HexIconBadge } from '../components/HexIconBadge';

type ActiveTab = 'lab' | 'trade';

function ThresholdBar({
  label,
  value,
  max,
  unit,
}: {
  label: string;
  value: number;
  max: number;
  unit: string;
}) {
  const pct = Math.min(100, Math.round((value / max) * 100));
  const exceeds = value > max;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-300">{label}</span>
        <span className={`font-mono font-medium ${exceeds ? 'text-red-300' : 'text-amber-100'}`}>
          {value}
          {unit} <span className="text-slate-500">/ {max}{unit} max</span>
        </span>
      </div>
      <div className="h-2 w-full rounded-full bg-slate-800/90 overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.55, ease: 'easeOut' }}
          className={`h-full rounded-full ${
            exceeds
              ? 'bg-gradient-to-r from-red-500 to-rose-400'
              : 'bg-gradient-to-r from-emerald-500 to-amber-400'
          }`}
        />
      </div>
    </div>
  );
}

export function LabAndTradePage() {
  const [tab, setTab] = useState<ActiveTab>('lab');
  const [reports, setReports] = useState<LabReport[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedHash, setCopiedHash] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [lr, txs] = await Promise.all([
        api.getLabReports(),
        api.getTransactions(),
      ]);
      setReports(lr);
      setTransactions(txs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load quality & trade data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCopy = async (hash: string) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedHash(hash);
      window.setTimeout(() => setCopiedHash(null), 1600);
    } catch {
      // clipboard API unavailable
    }
  };

  return (
    <div className="space-y-6">
      {/* Hero header */}
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div
          aria-hidden="true"
          className="pointer-events-none -top-8 -left-8 absolute h-32 w-72 rounded-full bg-amber-500/10 blur-3xl"
        />
        <div className="relative">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-amber-400/80">
            Purity Certification & Fair Trade
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-bold tracking-tight text-amber-50">
            Lab Quality & Fair-Price Ledger
          </h1>
          <p className="mt-1.5 text-sm text-cream/70">
            SHA-256 anchored laboratory purity reports and transparent benchmark-verified trade settlements.
          </p>
        </div>

        {/* Animated segmented tab switcher */}
        <div className="relative inline-flex rounded-xl border border-amber-500/20 bg-surface/80 p-1 backdrop-blur-md self-start sm:self-auto">
          {(
            [
              { id: 'lab', label: 'Lab Quality Passports', icon: FlaskConical },
              { id: 'trade', label: 'Fair-Price Transactions', icon: Coins },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`relative flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                  active ? 'text-[#090B10]' : 'text-slate-300 hover:text-amber-100'
                }`}
              >
                {active && (
                  <motion.div
                    layoutId="qualityTradeTab"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-gradient-to-r from-amber-500 to-amber-400 shadow-[0_0_16px_-4px_rgba(245,158,11,0.5)]"
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void loadData()} />}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <CardSkeleton height="h-72" />
          <CardSkeleton height="h-72" />
        </div>
      ) : (
        <AnimatePresence mode="wait">
          {tab === 'lab' ? (
            <motion.div
              key="lab-tab"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22 }}
              className="grid grid-cols-1 lg:grid-cols-2 gap-6"
            >
              {reports.map((report) => {
                const verified = report.verified_status === 'verified';
                return (
                  <div key={report.id} className="glass-card-hover p-6 space-y-5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <HexIconBadge
                          icon={verified ? CheckCircle2 : ShieldAlert}
                          tone={verified ? 'emerald' : 'crimson'}
                          size="md"
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-semibold text-amber-300">
                              {report.batch_code}
                            </span>
                            <span className="text-xs text-slate-500">
                              Report #{report.id}
                            </span>
                          </div>
                          <p className="text-xs text-cream/75 mt-0.5">
                            {report.pollen_origin}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase ${
                          verified
                            ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                            : 'border-red-500/40 bg-red-500/15 text-red-300'
                        }`}
                      >
                        {report.verified_status}
                      </span>
                    </div>

                    <div className="space-y-3.5">
                      <ThresholdBar
                        label="Moisture Content"
                        value={report.moisture_pct}
                        max={20}
                        unit="%"
                      />
                      <ThresholdBar
                        label="HMF Level"
                        value={report.hmf_level}
                        max={40}
                        unit=" mg/kg"
                      />
                      <ThresholdBar
                        label="C4 Sugar Adulteration"
                        value={report.c4_sugar_pct}
                        max={7}
                        unit="%"
                      />
                    </div>

                    {/* Copyable SHA-256 hash */}
                    <div className="rounded-xl border border-amber-500/15 bg-[#090B10]/70 p-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                          Document SHA-256 Hash
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-amber-300/90 truncate">
                          {report.document_hash}
                        </p>
                      </div>
                      <button
                        onClick={() => void handleCopy(report.document_hash)}
                        className="shrink-0 rounded-lg border border-amber-500/20 bg-surface p-2 text-amber-300 transition hover:border-amber-400/50 hover:bg-amber-500/10"
                        title="Copy SHA-256 hash"
                      >
                        {copiedHash === report.document_hash ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>

                    <p className="font-mono text-[10px] text-slate-500">
                      Tested: {new Date(report.tested_at).toLocaleString('en-IN')}
                    </p>
                  </div>
                );
              })}
            </motion.div>
          ) : (
            <motion.div
              key="trade-tab"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22 }}
              className="glass-card overflow-hidden"
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-amber-500/15 bg-[#090B10]/60">
                    <tr className="font-mono text-[11px] uppercase tracking-wider text-amber-200/60">
                      <th className="px-5 py-3.5">Batch</th>
                      <th className="px-5 py-3.5">Seller → Buyer</th>
                      <th className="px-5 py-3.5 text-right">Qty</th>
                      <th className="px-5 py-3.5 text-right">Agreed / kg</th>
                      <th className="px-5 py-3.5 text-right">Benchmark</th>
                      <th className="px-5 py-3.5 text-right">Fair-Pay Premium</th>
                      <th className="px-5 py-3.5 text-right">Total</th>
                      <th className="px-5 py-3.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-amber-500/10">
                    {transactions.map((tx) => {
                      const premium = tx.price_diff_inr >= 0;
                      const statusStyle =
                        tx.payment_status === 'PAID'
                          ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                          : tx.payment_status === 'ESCROW'
                            ? 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                            : 'border-red-500/35 bg-red-500/15 text-red-300';
                      return (
                        <tr
                          key={tx.id}
                          className="transition hover:bg-amber-500/[0.04]"
                        >
                          <td className="px-5 py-4 font-mono text-xs font-semibold text-amber-300">
                            {tx.batch_code}
                          </td>
                          <td className="px-5 py-4 text-xs text-slate-200">
                            <span>{tx.seller_name}</span>
                            <span className="mx-1.5 text-amber-400/70">→</span>
                            <span className="text-cream/85">{tx.buyer_name}</span>
                          </td>
                          <td className="px-5 py-4 text-right font-mono text-xs text-slate-200">
                            {tx.quantity_kg} kg
                          </td>
                          <td className="px-5 py-4 text-right font-mono text-xs font-medium text-amber-50">
                            ₹{tx.unit_price_inr.toLocaleString('en-IN')}
                          </td>
                          <td className="px-5 py-4 text-right font-mono text-xs text-slate-400">
                            ₹{tx.market_benchmark_inr.toLocaleString('en-IN')}
                          </td>
                          <td className="px-5 py-4 text-right font-mono text-xs">
                            <span
                              className={`inline-flex items-center gap-0.5 font-semibold ${
                                premium ? 'text-emerald-400' : 'text-red-400'
                              }`}
                            >
                              {premium && <ArrowUpRight className="h-3.5 w-3.5" />}
                              {tx.price_diff_inr >= 0 ? '+' : ''}₹{tx.price_diff_inr} ({tx.price_diff_pct}%)
                            </span>
                          </td>
                          <td className="px-5 py-4 text-right font-mono text-xs font-semibold text-amber-200">
                            ₹{tx.total_amount_inr.toLocaleString('en-IN')}
                          </td>
                          <td className="px-5 py-4">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${statusStyle}`}
                            >
                              {tx.payment_status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  );
}
