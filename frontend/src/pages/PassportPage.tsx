import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertOctagon,
  Check,
  CheckCircle2,
  Copy,
  FlaskConical,
  GitBranch,
  MapPin,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldX,
} from 'lucide-react';
import {
  api,
  type ConsumerPassport,
  type FraudAlert,
  type LedgerVerify,
} from '../api/client';
import { ErrorBanner } from '../components/ErrorBanner';
import { CardSkeleton } from '../components/LoadingSkeleton';
import { HexIconBadge } from '../components/HexIconBadge';

const SEEDED_TOKENS = [
  'HC-QR-BMIX-001',
  'HC-QR-BMIX-002',
  'HC-QR-BMIX-003',
  'HC-QR-BMIX-004',
  'HC-QR-BMIX-005',
];

const CITIES = ['Bengaluru', 'Mumbai', 'Delhi'] as const;

export function PassportPage() {
  const [tokenInput, setTokenInput] = useState('HC-QR-BMIX-001');
  const [activeToken, setActiveToken] = useState('HC-QR-BMIX-001');
  const [passport, setPassport] = useState<ConsumerPassport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [ledgerCheck, setLedgerCheck] = useState<LedgerVerify | null>(null);
  const [verifying, setVerifying] = useState(false);

  const [selectedCity, setSelectedCity] = useState<(typeof CITIES)[number]>('Bengaluru');
  const [scanning, setScanning] = useState(false);
  const [scanAlert, setScanAlert] = useState<FraudAlert | null>(null);
  const [scanNote, setScanNote] = useState<string | null>(null);

  const [copiedHash, setCopiedHash] = useState<string | null>(null);

  const loadPassport = useCallback(async (token: string) => {
    const clean = token.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    setScanAlert(null);
    setScanNote(null);
    try {
      const data = await api.getPassport(clean);
      setPassport(data);
      setLedgerCheck({
        valid: data.ledger_proof.valid,
        total_blocks: data.ledger_proof.total_blocks,
        tampered_block_id: data.ledger_proof.tampered_block_id,
      });
    } catch (err) {
      setPassport(null);
      setError(err instanceof Error ? err.message : 'Failed to load consumer passport.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPassport(activeToken);
  }, [activeToken, loadPassport]);

  const handleSelectToken = (token: string) => {
    setTokenInput(token);
    setActiveToken(token);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (tokenInput.trim()) {
      setActiveToken(tokenInput.trim());
    }
  };

  const handleVerifyLedger = async () => {
    setVerifying(true);
    try {
      const res = await api.verifyLedger();
      setLedgerCheck(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ledger verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  const handleTestScan = async () => {
    if (!passport) return;
    setScanning(true);
    setScanAlert(null);
    setScanNote(null);
    try {
      const res = await api.scanQrCode(passport.jar.qr_token, selectedCity);
      if (res.cloned_detected && res.alert) {
        setScanAlert(res.alert);
      } else {
        setScanNote(
          `Scan #${res.qr_tag.scan_count} recorded from ${res.qr_tag.last_scan_city}. Try scanning from another city immediately to trigger a clone alert.`
        );
      }
      const refreshed = await api.getPassport(passport.jar.qr_token);
      setPassport(refreshed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to simulate QR scan.');
    } finally {
      setScanning(false);
    }
  };

  const handleCopy = async (hash: string) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedHash(hash);
      window.setTimeout(() => setCopiedHash(null), 1600);
    } catch {
      // clipboard unavailable
    }
  };

  const isSuspicious =
    passport !== null &&
    (passport.jar.status === 'cloned_alert' ||
      passport.batch.status === 'flagged' ||
      passport.lab_reports.some((lr) => lr.verified_status === 'flagged'));

  const parentTotalWeight =
    passport?.batch.parent_batch_ids.reduce((acc, p) => acc + p.weight_kg, 0) ?? 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div
          aria-hidden="true"
          className="pointer-events-none -top-8 -left-8 absolute h-32 w-72 rounded-full bg-amber-500/10 blur-3xl"
        />
        <div className="relative">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-amber-400/80">
            Public Jar Verification Portal
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-bold tracking-tight text-amber-50">
            Consumer Honey Passport
          </h1>
          <p className="mt-1.5 text-sm text-cream/70">
            Verify jar authenticity, trace upstream apiaries, inspect lab purity hashes, and test multi-city clone detection.
          </p>
        </div>

        <button
          onClick={() => void loadPassport(activeToken)}
          className="inline-flex items-center gap-2 self-start sm:self-auto rounded-xl border border-amber-500/25 bg-surface/80 px-4 py-2 text-xs font-medium text-amber-200 transition hover:border-amber-400/50 hover:bg-amber-500/10"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Reload Passport
        </button>
      </div>

      {/* Token selector & manual lookup */}
      <div className="glass-card p-5 space-y-4">
        <form
          onSubmit={handleSearchSubmit}
          className="flex flex-col sm:flex-row gap-3"
        >
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-amber-400/70" />
            <input
              type="text"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="Enter QR token (e.g. HC-QR-BMIX-001)"
              className="w-full rounded-xl border border-amber-500/20 bg-[#090B10]/85 pl-10 pr-4 py-2.5 font-mono text-xs text-amber-100 placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="btn-honey inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-xs shrink-0"
          >
            <QrCode className="h-4 w-4" />
            Lookup Jar
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500 mr-1">
            Seeded Jars:
          </span>
          {SEEDED_TOKENS.map((tok) => (
            <button
              key={tok}
              onClick={() => handleSelectToken(tok)}
              className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] transition ${
                activeToken === tok
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-100 shadow-[0_0_14px_-4px_rgba(245,158,11,0.45)]'
                  : 'border-amber-500/15 bg-surface/70 text-slate-400 hover:border-amber-400/35 hover:text-amber-100'
              }`}
            >
              {tok}
            </button>
          ))}
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void loadPassport(activeToken)} />}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <CardSkeleton height="h-80" />
          <div className="lg:col-span-2">
            <CardSkeleton height="h-80" />
          </div>
        </div>
      ) : (
        passport && (
          <div className="space-y-6">
            {/* Authenticity Status Banner */}
            <motion.div
              key={`${passport.jar.qr_token}-${isSuspicious ? 'bad' : 'ok'}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28 }}
              className={`glass-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                isSuspicious
                  ? 'border-red-500/60 bg-red-950/30 animate-crimson-pulse'
                  : 'border-emerald-500/45 bg-emerald-950/20'
              }`}
            >
              <div className="flex items-center gap-4">
                <HexIconBadge
                  icon={isSuspicious ? ShieldX : ShieldCheck}
                  tone={isSuspicious ? 'crimson' : 'emerald'}
                  size="lg"
                />
                <div>
                  <p
                    className={`font-display text-2xl font-bold tracking-tight ${
                      isSuspicious ? 'text-red-300' : 'text-emerald-300'
                    }`}
                  >
                    {isSuspicious ? 'SUSPICIOUS / CLONED' : 'VERIFIED PURE'}
                  </p>
                  <p className="text-xs sm:text-sm text-cream/80 mt-0.5">
                    {isSuspicious
                      ? `Security warning detected on jar ${passport.jar.qr_token}. Inspect fraud alerts or scan history below.`
                      : `Jar ${passport.jar.qr_token} is backed by verified lab purity reports and an intact SHA-256 ledger chain.`}
                  </p>
                </div>
              </div>
              <Link
                to="/lineage"
                className="inline-flex items-center gap-2 self-start sm:self-center rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/20 shrink-0"
              >
                <GitBranch className="h-3.5 w-3.5" />
                View Lineage DAG
              </Link>
            </motion.div>

            {/* Live scan feedback */}
            <AnimatePresence>
              {scanAlert && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="glass-card border-red-500/60 bg-red-950/35 p-4 flex items-start gap-3"
                >
                  <AlertOctagon className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-mono text-xs font-semibold text-red-300 uppercase">
                      {scanAlert.alert_type} • {scanAlert.severity}
                    </p>
                    <p className="text-xs sm:text-sm text-red-100 mt-0.5">
                      {scanAlert.message}
                    </p>
                  </div>
                </motion.div>
              )}
              {scanNote && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="glass-card border-emerald-500/35 bg-emerald-950/20 p-3.5 text-xs text-emerald-200 flex items-center gap-2.5"
                >
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  {scanNote}
                </motion.div>
              )}
            </AnimatePresence>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left: QR Code Card + Multi-City Scan Simulator */}
              <div className="space-y-6">
                <div className="glass-card-hover p-6 flex flex-col items-center text-center gap-4">
                  <div className="rounded-2xl border-2 border-amber-400/50 bg-white p-4 shadow-[0_0_28px_-6px_rgba(245,158,11,0.35)]">
                    <QRCodeSVG
                      value={`${window.location.origin}/passport?token=${passport.jar.qr_token}`}
                      size={172}
                      level="M"
                    />
                  </div>
                  <div>
                    <p className="font-mono text-sm font-semibold text-amber-300">
                      {passport.jar.qr_token}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Batch <span className="font-mono text-amber-200">{passport.batch.batch_code}</span> •{' '}
                      {passport.jar.jar_weight_g.toFixed(0)} g net weight
                    </p>
                  </div>
                  <div className="w-full grid grid-cols-2 gap-2.5 border-t border-amber-500/10 pt-4 text-xs">
                    <div className="rounded-xl bg-[#090B10]/70 p-2.5">
                      <p className="font-mono text-[10px] uppercase text-slate-500">Scans</p>
                      <p className="mt-0.5 font-display text-xl font-bold text-amber-50">
                        {passport.jar.scan_count}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#090B10]/70 p-2.5">
                      <p className="font-mono text-[10px] uppercase text-slate-500">Last City</p>
                      <p className="mt-1 font-mono text-xs font-medium text-amber-200 truncate">
                        {passport.jar.last_scan_city ?? 'Unscanned'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Test Scan from City */}
                <div className="glass-card p-5 space-y-3.5">
                  <div>
                    <h2 className="font-display text-base font-semibold text-amber-50">
                      Test Scan from City
                    </h2>
                    <p className="text-xs text-cream/60">
                      Simulate scanning this QR tag from a different city within 15 minutes to trigger a clone alert.
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {CITIES.map((city) => (
                      <button
                        key={city}
                        onClick={() => setSelectedCity(city)}
                        className={`rounded-lg border px-2 py-2 text-xs font-medium transition ${
                          selectedCity === city
                            ? 'border-amber-400/60 bg-amber-500/20 text-amber-100'
                            : 'border-amber-500/15 bg-[#090B10]/70 text-slate-400 hover:text-amber-100'
                        }`}
                      >
                        {city}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() => void handleTestScan()}
                    disabled={scanning}
                    className="btn-honey w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs disabled:opacity-60"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    {scanning ? 'Recording Scan…' : `Scan from ${selectedCity}`}
                  </button>
                </div>
              </div>

              {/* Right: Origin Breakdown, Lab Purity & Ledger Proof */}
              <div className="lg:col-span-2 space-y-6">
                {/* Origin & Floral Source Breakdown */}
                <div className="glass-card p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-lg font-semibold text-amber-50">
                        Origin & Floral Source Breakdown
                      </h2>
                      <p className="text-xs text-cream/65">
                        {passport.batch.floral_source} • {passport.batch.quantity_kg} kg batch ({passport.batch.stage})
                      </p>
                    </div>
                    <Link
                      to="/lineage"
                      className="font-mono text-[11px] text-amber-300 hover:text-amber-200 underline underline-offset-4"
                    >
                      Open full lineage →
                    </Link>
                  </div>

                  {passport.batch.parent_batch_ids.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {passport.batch.parent_batch_ids.map((p) => {
                        const pct =
                          parentTotalWeight > 0
                            ? Math.round((p.weight_kg / parentTotalWeight) * 100)
                            : 0;
                        return (
                          <div
                            key={p.batch_code}
                            className="rounded-xl border border-amber-500/15 bg-[#090B10]/65 p-3"
                          >
                            <div className="flex items-center justify-between font-mono text-xs">
                              <span className="font-semibold text-amber-300">
                                {p.batch_code}
                              </span>
                              <span className="text-emerald-300">{pct}%</span>
                            </div>
                            <div className="mt-2 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <p className="mt-1.5 font-mono text-[10px] text-slate-400">
                              {p.weight_kg} kg contribution
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {passport.apiaries.map((ap) => (
                      <div
                        key={ap.hive_id}
                        className="rounded-xl border border-amber-500/15 bg-[#090B10]/55 p-3.5 flex items-start gap-3"
                      >
                        <MapPin className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-amber-50 truncate">
                            {ap.hive_name}
                          </p>
                          <p className="text-[11px] text-cream/70">{ap.location}</p>
                          <p className="mt-1 font-mono text-[10px] text-slate-500">
                            {ap.beekeeper_name ?? 'Beekeeper'} • {ap.gps_lat.toFixed(4)},{' '}
                            {ap.gps_lng.toFixed(4)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Lab Quality Certificates */}
                <div className="glass-card p-6 space-y-4">
                  <div className="flex items-center gap-2.5">
                    <FlaskConical className="h-4 w-4 text-amber-400" />
                    <h2 className="font-display text-lg font-semibold text-amber-50">
                      Linked Lab Quality Metrics
                    </h2>
                  </div>

                  <div className="space-y-3">
                    {passport.lab_reports.map((lr) => (
                      <div
                        key={lr.id}
                        className="rounded-xl border border-amber-500/15 bg-[#090B10]/65 p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-amber-300">
                              {lr.batch_code}
                            </span>
                            <span className="text-xs text-slate-400">{lr.pollen_origin}</span>
                          </div>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase font-semibold ${
                              lr.verified_status === 'verified'
                                ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                                : 'border-red-500/40 bg-red-500/15 text-red-300'
                            }`}
                          >
                            {lr.verified_status}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 font-mono text-xs">
                          <div className="rounded-lg bg-surface/70 px-3 py-2">
                            <span className="text-[10px] text-slate-500 block">Moisture</span>
                            <span className="text-amber-100 font-semibold">{lr.moisture_pct}%</span>
                          </div>
                          <div className="rounded-lg bg-surface/70 px-3 py-2">
                            <span className="text-[10px] text-slate-500 block">HMF</span>
                            <span className="text-amber-100 font-semibold">{lr.hmf_level} mg/kg</span>
                          </div>
                          <div className="rounded-lg bg-surface/70 px-3 py-2">
                            <span className="text-[10px] text-slate-500 block">C4 Sugar</span>
                            <span className="text-amber-100 font-semibold">{lr.c4_sugar_pct}%</span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-500/10 bg-[#090B10]/80 px-3 py-2">
                          <p className="font-mono text-[10px] text-amber-300/85 truncate">
                            SHA-256: {lr.document_hash}
                          </p>
                          <button
                            onClick={() => void handleCopy(lr.document_hash)}
                            className="shrink-0 text-amber-300 hover:text-amber-200"
                            title="Copy SHA-256 proof"
                          >
                            {copiedHash === lr.document_hash ? (
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Cryptographic Ledger Verification */}
                <div className="glass-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <HexIconBadge
                      icon={ledgerCheck?.valid === false ? ShieldX : ShieldCheck}
                      tone={ledgerCheck?.valid === false ? 'crimson' : 'emerald'}
                      size="md"
                    />
                    <div>
                      <p className="font-display text-base font-semibold text-amber-50">
                        {ledgerCheck?.valid === false
                          ? `Ledger Tamper Detected (Block #${ledgerCheck.tampered_block_id})`
                          : 'Ledger Chain Verified'}
                      </p>
                      <p className="font-mono text-[11px] text-slate-400">
                        {ledgerCheck?.total_blocks ?? 0} total blocks •{' '}
                        {passport.ledger_proof.related_blocks.length} linked to this jar
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => void handleVerifyLedger()}
                    disabled={verifying}
                    className="btn-honey inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs shrink-0 disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${verifying ? 'animate-spin' : ''}`} />
                    {verifying ? 'Verifying…' : 'Verify Ledger Chain'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )
      )}
    </div>
  );
}
