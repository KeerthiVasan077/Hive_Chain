import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  CopyX,
  FlaskConicalOff,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { api, type AlertSeverity, type FraudAlert } from '../api/client';
import { ErrorBanner } from '../components/ErrorBanner';
import { CardSkeleton } from '../components/LoadingSkeleton';
import { HexIconBadge } from '../components/HexIconBadge';

const severityBadge: Record<AlertSeverity, string> = {
  high: 'border-red-500/45 bg-red-500/15 text-red-300 shadow-[0_0_12px_-3px_rgba(239,68,68,0.65)]',
  medium: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  low: 'border-slate-500/35 bg-slate-500/15 text-slate-300',
};

interface Toast {
  id: number;
  tone: 'emerald' | 'crimson' | 'amber';
  message: string;
}

export function FraudWatchdogPage() {
  const [alerts, setAlerts] = useState<FraudAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'open' | 'resolved'>('all');
  const [toast, setToast] = useState<Toast | null>(null);

  const showToast = (tone: Toast['tone'], message: string) => {
    const id = Date.now();
    setToast({ id, tone, message });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3500);
  };

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.getAlerts();
      setAlerts(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load fraud alerts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAlerts();
  }, [loadAlerts]);

  const handleResolve = async (alertId: number) => {
    setBusyAction(`resolve-${alertId}`);
    try {
      const updated = await api.resolveAlert(alertId);
      setAlerts((prev) => prev.map((a) => (a.id === alertId ? updated : a)));
      showToast('emerald', `Alert #${alertId} marked as resolved.`);
    } catch (err) {
      showToast('crimson', err instanceof Error ? err.message : 'Failed to resolve alert.');
    } finally {
      setBusyAction(null);
    }
  };

  const triggerDuplicateBatch = async () => {
    setBusyAction('dup');
    try {
      await api.blendBatches({
        inputs: [{ batch_code: 'B1', weight_kg: 10 }],
        batch_code: 'B1',
        output_weight_kg: 10,
        processing_date: new Date().toISOString(),
        owner_id: 4,
      });
      showToast('amber', 'Duplicate batch request completed.');
    } catch (err) {
      // Expected 409 Conflict from backend after logging DUPLICATE_BATCH_CODE alert
      showToast(
        'crimson',
        err instanceof Error ? `Blocked & logged: ${err.message}` : 'Duplicate batch blocked.'
      );
    } finally {
      await loadAlerts();
      setBusyAction(null);
    }
  };

  const triggerMissingLabHop = async () => {
    setBusyAction('lab');
    try {
      const res = await api.splitBatch({
        batch_code: 'B3',
        jar_count: 2,
        jar_weight_g: 500,
      });
      if (res.alerts.length > 0) {
        showToast('crimson', `Flagged: ${res.alerts[0].alert_type} on batch B3.`);
      } else {
        showToast('amber', 'Batch B3 already has a verified lab report.');
      }
    } catch (err) {
      showToast('crimson', err instanceof Error ? err.message : 'Missing lab hop trigger failed.');
    } finally {
      await loadAlerts();
      setBusyAction(null);
    }
  };

  const triggerClonedQr = async () => {
    setBusyAction('qr');
    try {
      await api.scanQrCode('HC-QR-BMIX-001', 'Bengaluru');
      const second = await api.scanQrCode('HC-QR-BMIX-001', 'Mumbai');
      if (second.cloned_detected) {
        showToast('crimson', 'Cloned QR detected: Bengaluru → Mumbai within seconds!');
      } else {
        showToast('amber', 'QR scans recorded.');
      }
    } catch (err) {
      showToast('crimson', err instanceof Error ? err.message : 'Cloned QR simulation failed.');
    } finally {
      await loadAlerts();
      setBusyAction(null);
    }
  };

  const filtered = alerts.filter((a) => {
    if (filter === 'open') return !a.resolved;
    if (filter === 'resolved') return a.resolved;
    return true;
  });

  const openCount = alerts.filter((a) => !a.resolved).length;
  const highCount = alerts.filter((a) => !a.resolved && a.severity === 'high').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div
          aria-hidden="true"
          className="pointer-events-none -top-8 -left-8 absolute h-32 w-72 rounded-full bg-red-500/10 blur-3xl"
        />
        <div className="relative">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-amber-400/80">
            Real-Time Integrity Watchdog
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-bold tracking-tight text-amber-50">
            Fraud Watchdog
          </h1>
          <p className="mt-1.5 text-sm text-cream/70">
            Automated anomaly triage for duplicate IDs, mass-balance violations, missing lab hops, and cloned QR tags.
          </p>
        </div>

        <button
          onClick={() => void loadAlerts()}
          className="inline-flex items-center gap-2 self-start sm:self-auto rounded-xl border border-amber-500/25 bg-surface/80 px-4 py-2 text-xs font-medium text-amber-200 transition hover:border-amber-400/50 hover:bg-amber-500/10"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Alerts
        </button>
      </div>

      {/* Toast confirmation */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={`glass-card px-4 py-3 text-xs font-medium flex items-center gap-2.5 ${
              toast.tone === 'crimson'
                ? 'border-red-500/50 bg-red-950/35 text-red-200'
                : toast.tone === 'emerald'
                  ? 'border-emerald-500/45 bg-emerald-950/25 text-emerald-200'
                  : 'border-amber-500/45 bg-amber-950/25 text-amber-200'
            }`}
          >
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Demo Attack Simulator Toolbar */}
      <section className="glass-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-amber-50">
              Demo Attack Simulator
            </h2>
            <p className="text-xs text-cream/60">
              Fire live adversarial requests against the FastAPI backend to watch Fraud Watchdog catch them instantly.
            </p>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px]">
            <span className="rounded-full border border-red-500/35 bg-red-500/15 px-2.5 py-0.5 text-red-300">
              {highCount} HIGH open
            </span>
            <span className="rounded-full border border-amber-500/25 bg-amber-500/10 px-2.5 py-0.5 text-amber-300">
              {openCount} total open
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <button
            onClick={() => void triggerDuplicateBatch()}
            disabled={busyAction !== null}
            className="flex items-center justify-center gap-2 rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs font-semibold text-red-200 transition hover:bg-red-500/20 hover:border-red-400/60 disabled:opacity-50"
          >
            <CopyX className="h-4 w-4 text-red-400 shrink-0" />
            {busyAction === 'dup' ? 'Triggering…' : 'Trigger Duplicate Batch ID'}
          </button>

          <button
            onClick={() => void triggerMissingLabHop()}
            disabled={busyAction !== null}
            className="flex items-center justify-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/20 hover:border-amber-400/60 disabled:opacity-50"
          >
            <FlaskConicalOff className="h-4 w-4 text-amber-400 shrink-0" />
            {busyAction === 'lab' ? 'Triggering…' : 'Trigger Missing Lab Hop'}
          </button>

          <button
            onClick={() => void triggerClonedQr()}
            disabled={busyAction !== null}
            className="flex items-center justify-center gap-2 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-4 py-3 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20 hover:border-cyan-400/60 disabled:opacity-50"
          >
            <QrCode className="h-4 w-4 text-cyan-400 shrink-0" />
            {busyAction === 'qr'
              ? 'Scanning…'
              : 'Simulate Cloned QR (Bengaluru → Mumbai)'}
          </button>
        </div>
      </section>

      {error && <ErrorBanner message={error} onRetry={() => void loadAlerts()} />}

      {/* Filter pills */}
      <div className="flex items-center gap-2">
        {(['all', 'open', 'resolved'] as const).map((key) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`rounded-lg border px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider transition ${
              filter === key
                ? 'border-amber-400/60 bg-amber-500/20 text-amber-100'
                : 'border-amber-500/15 bg-surface/70 text-slate-400 hover:text-amber-100'
            }`}
          >
            {key}
          </button>
        ))}
      </div>

      {/* Alert list */}
      {loading ? (
        <div className="space-y-3">
          <CardSkeleton height="h-24" />
          <CardSkeleton height="h-24" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass-card p-10 text-center flex flex-col items-center gap-3">
          <HexIconBadge icon={ShieldCheck} tone="emerald" size="lg" />
          <h3 className="font-display text-lg font-semibold text-amber-50">
            No Matching Fraud Alerts
          </h3>
          <p className="text-xs text-cream/60 max-w-md">
            Everything looks clean. Use the Demo Attack Simulator above to test real-time fraud detection.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <AnimatePresence initial={false}>
            {filtered.map((alert) => (
              <motion.div
                key={alert.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, height: 0 }}
                className={`glass-card-hover p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  !alert.resolved && alert.severity === 'high'
                    ? 'border-red-500/35'
                    : ''
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <HexIconBadge
                    icon={alert.resolved ? CheckCircle2 : ShieldAlert}
                    tone={
                      alert.resolved
                        ? 'emerald'
                        : alert.severity === 'high'
                          ? 'crimson'
                          : 'amber'
                    }
                    size="sm"
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                          severityBadge[alert.severity]
                        } ${!alert.resolved && alert.severity === 'high' ? 'animate-pulse' : ''}`}
                      >
                        {alert.severity}
                      </span>
                      <span className="font-mono text-xs font-semibold text-amber-100">
                        {alert.alert_type}
                      </span>
                      {alert.batch_code && (
                        <span className="rounded bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                          {alert.batch_code}
                        </span>
                      )}
                      {alert.resolved && (
                        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] uppercase text-emerald-300">
                          Resolved
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-cream/85 leading-relaxed">
                      {alert.message}
                    </p>
                    <p className="font-mono text-[10px] text-slate-500">
                      Alert #{alert.id} • {new Date(alert.created_at).toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>

                {!alert.resolved && (
                  <button
                    onClick={() => void handleResolve(alert.id)}
                    disabled={busyAction === `resolve-${alert.id}`}
                    className="shrink-0 self-start sm:self-center inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20 hover:border-emerald-400/60 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {busyAction === `resolve-${alert.id}` ? 'Resolving…' : 'Resolve'}
                  </button>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
