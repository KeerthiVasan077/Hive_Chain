import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  AlertOctagon,
  Droplets,
  MapPin,
  Radio,
  Scale,
  Thermometer,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  api,
  type FraudAlert,
  type Hive,
  type SensorReading,
} from '../api/client';
import { ErrorBanner } from '../components/ErrorBanner';
import { CardSkeleton } from '../components/LoadingSkeleton';
import { HexIconBadge } from '../components/HexIconBadge';

interface ChartPoint {
  time: string;
  temperature_c: number;
  humidity_pct: number;
  weight_kg: number;
  acoustic_hz: number;
}

const statusDot: Record<Hive['status'], string> = {
  healthy: 'bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.75)]',
  warning: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.75)]',
  critical: 'bg-red-400 shadow-[0_0_8px_rgba(239,68,68,0.85)]',
};

function HealthGauge({ score, status }: { score: number; status: Hive['status'] }) {
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const strokeOffset = circumference - (clamped / 100) * circumference;

  const color =
    status === 'healthy'
      ? '#10B981'
      : status === 'warning'
        ? '#F59E0B'
        : '#EF4444';

  const labelTone =
    status === 'healthy'
      ? 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10'
      : status === 'warning'
        ? 'text-amber-300 border-amber-500/30 bg-amber-500/10'
        : 'text-red-300 border-red-500/35 bg-red-500/15';

  return (
    <div className="flex flex-col items-center">
      <div className="relative h-40 w-40">
        <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90">
          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke="rgba(148, 163, 184, 0.14)"
            strokeWidth="12"
          />
          <motion.circle
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: strokeOffset }}
            transition={{ duration: 0.7, ease: 'easeOut' }}
            style={{ filter: `drop-shadow(0 0 10px ${color}66)` }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <motion.span
            key={clamped}
            initial={{ scale: 0.85, opacity: 0.6 }}
            animate={{ scale: 1, opacity: 1 }}
            className="font-display text-4xl font-bold text-amber-50"
          >
            {clamped}
          </motion.span>
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-400">
            / 100 Score
          </span>
        </div>
      </div>
      <span
        className={`mt-2 rounded-full border px-3 py-1 font-mono text-[11px] uppercase tracking-wider font-medium ${labelTone}`}
      >
        {status}
      </span>
    </div>
  );
}

interface TooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
  dataKey?: string;
}

function GlassTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl border border-amber-500/30 bg-[#0D1018]/95 px-3.5 py-2.5 backdrop-blur-xl shadow-2xl">
      <p className="font-mono text-[10px] uppercase tracking-wider text-amber-300/80 mb-1.5">
        {label}
      </p>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div key={entry.dataKey} className="flex items-center justify-between gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-slate-300">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}
            </span>
            <span className="font-mono font-medium text-amber-50">{entry.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HiveHealthPage() {
  const [hives, setHives] = useState<Hive[]>([]);
  const [selectedHiveId, setSelectedHiveId] = useState<number | null>(null);
  const [readings, setReadings] = useState<SensorReading[]>([]);
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);
  const [liveAlert, setLiveAlert] = useState<FraudAlert | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadHives = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.getHives();
      setHives(list);
      if (list.length > 0) {
        setSelectedHiveId((prev) => prev ?? list[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load hives.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadReadings = useCallback(async (hiveId: number) => {
    try {
      const data = await api.getHiveReadings(hiveId);
      setReadings(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sensor readings.');
    }
  }, []);

  useEffect(() => {
    void loadHives();
  }, [loadHives]);

  useEffect(() => {
    if (selectedHiveId !== null) {
      setLiveAlert(null);
      void loadReadings(selectedHiveId);
    }
  }, [selectedHiveId, loadReadings]);

  const selectedHive = useMemo(
    () => hives.find((h) => h.id === selectedHiveId) ?? null,
    [hives, selectedHiveId]
  );

  const chartData: ChartPoint[] = useMemo(
    () =>
      readings.map((r) => ({
        time: new Date(r.recorded_at).toLocaleString('en-IN', {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        temperature_c: r.temperature_c,
        humidity_pct: r.humidity_pct,
        weight_kg: r.weight_kg,
        acoustic_hz: r.acoustic_hz,
      })),
    [readings]
  );

  const handleSimulateStress = async () => {
    if (!selectedHive) return;
    setSimulating(true);
    setError(null);
    try {
      const res = await api.simulateHiveStress(selectedHive.id);
      setHives((prev) =>
        prev.map((h) => (h.id === selectedHive.id ? res.analysis : h))
      );
      setReadings((prev) => [...prev, res.injected_reading]);
      setLiveAlert(res.alert);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to simulate stress event.');
    } finally {
      setSimulating(false);
    }
  };

  const latest = selectedHive?.latest_reading;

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
            Z-Score & Anomaly Intelligence
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-bold tracking-tight text-amber-50">
            AI Hive Health
          </h1>
          <p className="mt-1.5 text-sm text-cream/70">
            Live multi-sensor telemetry monitoring temperature, humidity, hive weight, and acoustic frequency.
          </p>
        </div>

        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => void handleSimulateStress()}
          disabled={simulating || !selectedHive}
          className="btn-honey inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm shrink-0 disabled:opacity-50"
        >
          <Zap className={`h-4 w-4 ${simulating ? 'animate-pulse' : ''}`} />
          {simulating ? 'Injecting Anomaly…' : 'Simulate Stress Event'}
        </motion.button>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void loadHives()} />}

      {/* Live alert banner */}
      <AnimatePresence>
        {liveAlert && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8 }}
            className="glass-card border-red-500/60 bg-red-950/25 p-4 flex items-start gap-3 animate-crimson-pulse"
          >
            <AlertOctagon className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-red-300">
                  {liveAlert.alert_type}
                </span>
                <span className="rounded-full border border-red-500/40 bg-red-500/20 px-2 py-0.5 font-mono text-[10px] uppercase text-red-200">
                  {liveAlert.severity}
                </span>
              </div>
              <p className="mt-1 text-sm text-red-100/90">{liveAlert.message}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <CardSkeleton height="h-96" />
          </div>
          <CardSkeleton height="h-96" />
        </div>
      ) : (
        <>
          {/* Hive Selector Pills */}
          <div className="flex flex-wrap gap-2.5">
            {hives.map((hive) => {
              const active = hive.id === selectedHiveId;
              return (
                <button
                  key={hive.id}
                  onClick={() => setSelectedHiveId(hive.id)}
                  className={`flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-left transition ${
                    active
                      ? 'border-amber-400/60 bg-amber-500/15 text-amber-50 shadow-[0_0_20px_-6px_rgba(245,158,11,0.45)]'
                      : 'border-amber-500/15 bg-surface/70 text-slate-300 hover:border-amber-400/35 hover:text-amber-100'
                  }`}
                >
                  <span className={`h-2.5 w-2.5 rounded-full ${statusDot[hive.status]}`} />
                  <div>
                    <div className="text-xs font-semibold leading-tight">{hive.name}</div>
                    <div className="mt-0.5 flex items-center gap-1 font-mono text-[10px] text-amber-200/60">
                      <MapPin className="h-2.5 w-2.5" />
                      {hive.location}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {selectedHive && (
            <>
              {/* Quick live metric tiles */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    label: 'Temperature',
                    val: latest ? `${latest.temperature_c.toFixed(1)}°C` : '—',
                    icon: Thermometer,
                    tone: (latest && (latest.temperature_c > 38 || latest.temperature_c < 31) ? 'crimson' : 'amber') as 'crimson' | 'amber',
                  },
                  {
                    label: 'Humidity',
                    val: latest ? `${latest.humidity_pct.toFixed(1)}%` : '—',
                    icon: Droplets,
                    tone: 'cyan' as const,
                  },
                  {
                    label: 'Hive Weight',
                    val: latest ? `${latest.weight_kg.toFixed(2)} kg` : '—',
                    icon: Scale,
                    tone: 'amber' as const,
                  },
                  {
                    label: 'Acoustics',
                    val: latest ? `${latest.acoustic_hz.toFixed(0)} Hz` : '—',
                    icon: Radio,
                    tone: (latest && latest.acoustic_hz > 350 ? 'crimson' : 'emerald') as 'crimson' | 'emerald',
                  },
                ].map((m) => (
                  <div key={m.label} className="glass-card-hover p-4 flex items-center gap-3.5">
                    <HexIconBadge icon={m.icon} tone={m.tone} size="sm" />
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-slate-400">
                        {m.label}
                      </p>
                      <p className="font-mono text-lg font-semibold text-amber-50">
                        {m.val}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Charts + Gauge */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-6">
                  {/* Temp & Humidity chart */}
                  <div className="glass-card p-5">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h2 className="font-display text-base font-semibold text-amber-50">
                          Thermal & Humidity Telemetry
                        </h2>
                        <p className="font-mono text-[11px] text-slate-400">
                          Temperature (°C) & Relative Humidity (%)
                        </p>
                      </div>
                      <Activity className="h-4 w-4 text-amber-400/70" />
                    </div>
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={chartData}>
                          <defs>
                            <linearGradient id="tempGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.4} />
                              <stop offset="95%" stopColor="#F59E0B" stopOpacity={0} />
                            </linearGradient>
                            <linearGradient id="humGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#22D3EE" stopOpacity={0.35} />
                              <stop offset="95%" stopColor="#22D3EE" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                          <XAxis
                            dataKey="time"
                            tick={{ fill: '#94A3B8', fontSize: 10 }}
                            axisLine={false}
                            tickLine={false}
                            minTickGap={24}
                          />
                          <YAxis
                            tick={{ fill: '#94A3B8', fontSize: 10 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip content={<GlassTooltip />} />
                          <Area
                            type="monotone"
                            dataKey="temperature_c"
                            name="Temp (°C)"
                            stroke="#FBBF24"
                            strokeWidth={2}
                            fill="url(#tempGrad)"
                          />
                          <Area
                            type="monotone"
                            dataKey="humidity_pct"
                            name="Humidity (%)"
                            stroke="#22D3EE"
                            strokeWidth={2}
                            fill="url(#humGrad)"
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Weight & Acoustic chart */}
                  <div className="glass-card p-5">
                    <div className="mb-4">
                      <h2 className="font-display text-base font-semibold text-amber-50">
                        Weight & Acoustic Frequency
                      </h2>
                      <p className="font-mono text-[11px] text-slate-400">
                        Colony Weight (kg) & Buzz Frequency (Hz)
                      </p>
                    </div>
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={chartData}>
                          <defs>
                            <linearGradient id="weightGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#FBBF24" stopOpacity={0.35} />
                              <stop offset="95%" stopColor="#FBBF24" stopOpacity={0} />
                            </linearGradient>
                            <linearGradient id="acoustGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.32} />
                              <stop offset="95%" stopColor="#06B6D4" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                          <XAxis
                            dataKey="time"
                            tick={{ fill: '#94A3B8', fontSize: 10 }}
                            axisLine={false}
                            tickLine={false}
                            minTickGap={24}
                          />
                          <YAxis
                            yAxisId="left"
                            tick={{ fill: '#94A3B8', fontSize: 10 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis
                            yAxisId="right"
                            orientation="right"
                            tick={{ fill: '#94A3B8', fontSize: 10 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip content={<GlassTooltip />} />
                          <Area
                            yAxisId="left"
                            type="monotone"
                            dataKey="weight_kg"
                            name="Weight (kg)"
                            stroke="#F59E0B"
                            strokeWidth={2}
                            fill="url(#weightGrad)"
                          />
                          <Area
                            yAxisId="right"
                            type="monotone"
                            dataKey="acoustic_hz"
                            name="Acoustic (Hz)"
                            stroke="#22D3EE"
                            strokeWidth={2}
                            fill="url(#acoustGrad)"
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>

                {/* AI Risk Score Gauge & Recommendations */}
                <div
                  className={`glass-card p-6 flex flex-col gap-6 ${
                    selectedHive.status === 'critical'
                      ? 'border-red-500/45 animate-crimson-pulse'
                      : ''
                  }`}
                >
                  <div className="text-center">
                    <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-amber-300/70">
                      AI Health Score
                    </p>
                    <h2 className="mt-1 font-display text-lg font-semibold text-amber-50">
                      {selectedHive.name}
                    </h2>
                  </div>

                  <HealthGauge
                    score={selectedHive.health_score}
                    status={selectedHive.status}
                  />

                  {selectedHive.anomalies.length > 0 && (
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-red-300/80 mb-2">
                        Detected Anomalies
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedHive.anomalies.map((a) => (
                          <span
                            key={a}
                            className="rounded-lg border border-red-500/35 bg-red-500/15 px-2.5 py-1 font-mono text-[10px] text-red-200"
                          >
                            {a}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex-1">
                    <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-amber-300/70 mb-2.5">
                      Recommendations
                    </p>
                    <ul className="space-y-2.5">
                      {selectedHive.recommendations.map((rec, i) => (
                        <li
                          key={i}
                          className="rounded-xl border border-amber-500/15 bg-[#090B10]/60 px-3.5 py-2.5 text-xs leading-relaxed text-cream/85"
                        >
                          {rec}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="border-t border-amber-500/10 pt-3 flex items-center justify-between font-mono text-[10px] text-slate-500">
                    <span>Readings: {selectedHive.reading_count}</span>
                    <span>Model: {selectedHive.model_used}</span>
                  </div>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
