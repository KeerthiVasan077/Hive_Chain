import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  AlertOctagon,
  Beaker,
  GitBranch,
  Layers,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { api, type Batch, type FraudAlert, type LineageGraph } from '../api/client';
import { ErrorBanner } from '../components/ErrorBanner';
import { CardSkeleton } from '../components/LoadingSkeleton';
import { HexIconBadge } from '../components/HexIconBadge';

interface BatchNodeData {
  label: string;
  batch_code: string;
  stage: string;
  quantity_kg: number;
  floral_source: string;
  status: string;
  is_focus: boolean;
  owner_id?: number;
  [key: string]: unknown;
}

interface JarNodeData {
  label: string;
  qr_token: string;
  batch_code: string;
  jar_weight_g: number;
  scan_count: number;
  status: string;
  [key: string]: unknown;
}

function BatchNode({ data }: NodeProps<Node<BatchNodeData>>) {
  const isFlagged = data.status === 'flagged';
  const isBlended = data.stage === 'blended' || data.stage === 'bottled';
  const borderClass = isFlagged
    ? 'border-red-500/70 bg-red-950/35 shadow-[0_0_24px_-6px_rgba(239,68,68,0.55)]'
    : data.is_focus
      ? 'border-amber-400/70 bg-[#171C2A]/95 shadow-[0_0_28px_-6px_rgba(245,158,11,0.5)]'
      : isBlended
        ? 'border-amber-500/40 bg-[#121620]/90'
        : 'border-emerald-500/40 bg-[#101A1A]/90';

  const badgeTone = isFlagged
    ? 'bg-red-500/20 text-red-300 border-red-500/40'
    : isBlended
      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';

  return (
    <div className={`min-w-[225px] rounded-2xl border backdrop-blur-md p-3.5 transition ${borderClass}`}>
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2.5 !w-2.5 !border-2 !border-[#090B10] !bg-amber-400"
      />
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          {isBlended ? (
            <Layers className="h-4 w-4 text-amber-400 shrink-0" />
          ) : (
            <Beaker className="h-4 w-4 text-emerald-400 shrink-0" />
          )}
          <span className="font-mono text-sm font-semibold text-amber-50">
            {data.batch_code}
          </span>
        </div>
        <span
          className={`rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider font-semibold ${badgeTone}`}
        >
          {isFlagged ? 'flagged' : data.stage}
        </span>
      </div>
      <p className="mt-2 text-xs text-cream/85 truncate">{data.floral_source}</p>
      <div className="mt-2.5 flex items-center justify-between border-t border-amber-500/10 pt-2 font-mono text-[10px] text-slate-300">
        <span className="text-amber-300 font-semibold">{data.quantity_kg} kg</span>
        <span className="inline-flex items-center gap-1 text-slate-400">
          <UserCheck className="h-3 w-3 text-amber-400/70" />
          Owner #{data.owner_id ?? '—'}
        </span>
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border-2 !border-[#090B10] !bg-amber-400"
      />
    </div>
  );
}

function JarNode({ data }: NodeProps<Node<JarNodeData>>) {
  const cloned = data.status === 'cloned_alert';
  return (
    <div
      className={`min-w-[205px] rounded-xl border backdrop-blur-md p-3 ${
        cloned
          ? 'border-red-500/60 bg-red-950/30 shadow-[0_0_18px_-5px_rgba(239,68,68,0.5)]'
          : 'border-cyan-500/35 bg-[#0F1722]/90'
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2 !w-2 !border-2 !border-[#090B10] !bg-cyan-400"
      />
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <QrCode className={`h-3.5 w-3.5 shrink-0 ${cloned ? 'text-red-400' : 'text-cyan-300'}`} />
          <span className="font-mono text-[11px] font-semibold text-amber-50 truncate">
            {data.qr_token}
          </span>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between font-mono text-[10px]">
        <span className="text-slate-300">{data.jar_weight_g.toFixed(0)} g jar</span>
        <span
          className={`rounded-full border px-1.5 py-0.5 text-[9px] uppercase ${
            cloned
              ? 'border-red-500/40 bg-red-500/20 text-red-300'
              : 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
          }`}
        >
          {cloned ? 'cloned!' : `${data.scan_count} scans`}
        </span>
      </div>
    </div>
  );
}

const nodeTypes = {
  batchNode: BatchNode,
  jarNode: JarNode,
};

function LineageCanvas({
  graph,
  batchMap,
}: {
  graph: LineageGraph;
  batchMap: Map<string, Batch>;
}) {
  const { flowNodes, flowEdges } = useMemo(() => {
    const batchTotals = new Map<string, number>();
    graph.nodes.forEach((n) => {
      if (n.data.node_type === 'batch') {
        const code = String(n.data.batch_code ?? '');
        const qty = Number(n.data.quantity_kg ?? 0);
        batchTotals.set(code, qty);
      }
    });

    const nodes: Node[] = graph.nodes.map((n) => {
      const isJar = n.data.node_type === 'qr_jar';
      const batchCode = String(n.data.batch_code ?? '');
      const ownerId = batchMap.get(batchCode)?.owner_id;
      return {
        id: n.id,
        type: isJar ? 'jarNode' : 'batchNode',
        position: n.position,
        data: isJar
          ? (n.data as unknown as JarNodeData)
          : ({ ...(n.data as unknown as BatchNodeData), owner_id: ownerId } as BatchNodeData),
      };
    });

    const edges: Edge[] = graph.edges.map((e) => {
      const targetCode = e.target.startsWith('batch-') ? e.target.replace('batch-', '') : '';
      const targetQty = targetCode ? batchTotals.get(targetCode) ?? 0 : 0;
      const weightMatch = e.label.match(/([\d.]+)\s*kg/i);
      let label = e.label;
      if (weightMatch && targetQty > 0) {
        const pct = Math.round((parseFloat(weightMatch[1]) / targetQty) * 100);
        label = `${weightMatch[1]} kg (${pct}%)`;
      }
      const isJarEdge = e.target.startsWith('qr-');
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        label,
        animated: true,
        style: {
          stroke: isJarEdge ? '#22D3EE' : '#F59E0B',
          strokeWidth: 2,
          strokeDasharray: '6 4',
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: isJarEdge ? '#22D3EE' : '#F59E0B',
        },
      };
    });

    return { flowNodes: nodes, flowEdges: edges };
  }, [graph, batchMap]);

  return (
    <div className="h-[540px] w-full rounded-2xl overflow-hidden border border-amber-500/20 bg-[#090B10]/90">
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        proOptions={{ hideAttribution: true }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={22}
          size={1.2}
          color="rgba(245, 158, 11, 0.14)"
        />
        <Controls />
        <MiniMap
          nodeColor={(node) => {
            if (node.type === 'jarNode') return '#22D3EE';
            const d = node.data as BatchNodeData;
            if (d?.status === 'flagged') return '#EF4444';
            return d?.is_focus ? '#FBBF24' : '#10B981';
          }}
          maskColor="rgba(9, 11, 16, 0.72)"
        />
      </ReactFlow>
    </div>
  );
}

export function LineagePage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [selectedCode, setSelectedCode] = useState<string>('B_MIX');
  const [graph, setGraph] = useState<LineageGraph | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Simulator drawer state
  const [simOpen, setSimOpen] = useState(false);
  const [b1Weight, setB1Weight] = useState(40);
  const [b2Weight, setB2Weight] = useState(35);
  const [outputWeight, setOutputWeight] = useState(95);
  const [newCode, setNewCode] = useState(`B_DILUTE_${Math.floor(100 + Math.random() * 899)}`);
  const [submitting, setSubmitting] = useState(false);
  const [simAlert, setSimAlert] = useState<{ alert: FraudAlert; batchCode: string } | null>(
    null
  );
  const [simSuccess, setSimSuccess] = useState<string | null>(null);

  const loadBatches = useCallback(async () => {
    try {
      const list = await api.getBatches();
      setBatches(list);
      if (list.length > 0 && !list.some((b) => b.batch_code === selectedCode)) {
        const preferred = list.find((b) => b.batch_code === 'B_MIX') ?? list[0];
        setSelectedCode(preferred.batch_code);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load batches.');
    }
  }, [selectedCode]);

  const loadLineage = useCallback(async (code: string) => {
    setLoading(true);
    setError(null);
    try {
      const g = await api.getBatchLineage(code);
      setGraph(g);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load lineage graph.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBatches();
  }, [loadBatches]);

  useEffect(() => {
    if (selectedCode) {
      void loadLineage(selectedCode);
    }
  }, [selectedCode, loadLineage]);

  const batchMap = useMemo(
    () => new Map(batches.map((b) => [b.batch_code, b])),
    [batches]
  );

  const inputSum = b1Weight + b2Weight;
  const willViolate = outputWeight > inputSum;

  const handleSimulateBlend = async () => {
    setSubmitting(true);
    setError(null);
    setSimAlert(null);
    setSimSuccess(null);
    try {
      const res = await api.blendBatches({
        inputs: [
          { batch_code: 'B1', weight_kg: b1Weight },
          { batch_code: 'B2', weight_kg: b2Weight },
        ],
        batch_code: newCode.trim() || `B_BLEND_${Date.now().toString().slice(-4)}`,
        output_weight_kg: outputWeight,
        processing_date: new Date().toISOString(),
        owner_id: 4,
        floral_source: willViolate
          ? 'Suspected Syrup-Diluted Blend'
          : 'Verified Multi-Floral Blend',
      });

      await loadBatches();
      setSelectedCode(res.batch.batch_code);
      await loadLineage(res.batch.batch_code);

      if (res.alerts.length > 0) {
        setSimAlert({ alert: res.alerts[0], batchCode: res.batch.batch_code });
      } else {
        setSimSuccess(
          `Balanced blend '${res.batch.batch_code}' recorded (${res.mass_balance.output_weight_kg} kg).`
        );
      }
      setNewCode(`B_DILUTE_${Math.floor(100 + Math.random() * 899)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Blend simulation failed.');
    } finally {
      setSubmitting(false);
    }
  };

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
            DAG Provenance & Mass-Balance
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-bold tracking-tight text-amber-50">
            Lineage Graph
          </h1>
          <p className="mt-1.5 text-sm text-cream/70">
            Interactive batch-mixing graph tracing raw apiary harvests to serialized consumer QR jars.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => void loadLineage(selectedCode)}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-500/25 bg-surface/80 px-3.5 py-2.5 text-xs font-medium text-amber-200 transition hover:border-amber-400/50 hover:bg-amber-500/10"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setSimOpen((o) => !o)}
            className="inline-flex items-center gap-2 rounded-xl border border-red-500/45 bg-red-500/15 px-4 py-2.5 text-xs font-semibold text-red-200 transition hover:bg-red-500/25 hover:border-red-400/70"
          >
            <ShieldAlert className="h-4 w-4 text-red-400" />
            Simulate Illegal Blend
          </motion.button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void loadLineage(selectedCode)} />}

      {/* Mass-Balance Violation Banner */}
      <AnimatePresence>
        {simAlert && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8 }}
            className="glass-card border-red-500/60 bg-red-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-crimson-pulse"
          >
            <div className="flex items-start gap-3">
              <AlertOctagon className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold uppercase tracking-wider text-red-300">
                    {simAlert.alert.alert_type}
                  </span>
                  <span className="rounded-full border border-red-500/40 bg-red-500/20 px-2 py-0.5 font-mono text-[10px] uppercase text-red-200">
                    {simAlert.alert.severity}
                  </span>
                </div>
                <p className="mt-1 text-sm text-red-100/90">{simAlert.alert.message}</p>
              </div>
            </div>
            <button
              onClick={() => setSelectedCode(simAlert.batchCode)}
              className="shrink-0 rounded-lg border border-red-400/40 bg-red-500/20 px-3 py-1.5 font-mono text-xs text-red-100 hover:bg-red-500/30"
            >
              Inspect {simAlert.batchCode}
            </button>
          </motion.div>
        )}
        {simSuccess && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="glass-card border-emerald-500/40 bg-emerald-950/20 p-3.5 text-sm text-emerald-200 flex items-center gap-2.5"
          >
            <Sparkles className="h-4 w-4 text-emerald-400 shrink-0" />
            {simSuccess}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Batch Selector Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500 mr-1">
          Focus Batch:
        </span>
        {batches.map((b) => {
          const active = b.batch_code === selectedCode;
          const flagged = b.status === 'flagged';
          return (
            <button
              key={b.batch_code}
              onClick={() => setSelectedCode(b.batch_code)}
              className={`rounded-lg border px-3 py-1.5 font-mono text-xs transition ${
                active
                  ? flagged
                    ? 'border-red-400/70 bg-red-500/20 text-red-100'
                    : 'border-amber-400/60 bg-amber-500/20 text-amber-100 shadow-[0_0_16px_-4px_rgba(245,158,11,0.45)]'
                  : 'border-amber-500/15 bg-surface/70 text-slate-300 hover:border-amber-400/35'
              }`}
            >
              {b.batch_code}{' '}
              <span className="text-[10px] opacity-70">({b.quantity_kg}kg)</span>
            </button>
          );
        })}
      </div>

      {/* Simulate Illegal Blend Drawer */}
      <AnimatePresence>
        {simOpen && (
          <motion.section
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="glass-card border-amber-500/25 p-5 sm:p-6 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <HexIconBadge icon={ShieldAlert} tone="crimson" size="sm" />
                  <div>
                    <h2 className="font-display text-lg font-semibold text-amber-50">
                      Simulate Illegal Blend (Syrup Dilution)
                    </h2>
                    <p className="text-xs text-cream/65">
                      Submit an output weight exceeding the sum of inputs to trigger a live <span className="font-mono text-red-300">MASS_BALANCE_VIOLATION</span> alert.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setSimOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:text-amber-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <label className="space-y-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    New Batch Code
                  </span>
                  <input
                    type="text"
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value)}
                    className="w-full rounded-xl border border-amber-500/20 bg-[#090B10]/80 px-3 py-2 font-mono text-xs text-amber-100 focus:border-amber-400/60 focus:outline-none"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Input B1 (kg)
                  </span>
                  <input
                    type="number"
                    min={1}
                    value={b1Weight}
                    onChange={(e) => setB1Weight(Number(e.target.value) || 0)}
                    className="w-full rounded-xl border border-amber-500/20 bg-[#090B10]/80 px-3 py-2 font-mono text-xs text-amber-100 focus:border-amber-400/60 focus:outline-none"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Input B2 (kg)
                  </span>
                  <input
                    type="number"
                    min={1}
                    value={b2Weight}
                    onChange={(e) => setB2Weight(Number(e.target.value) || 0)}
                    className="w-full rounded-xl border border-amber-500/20 bg-[#090B10]/80 px-3 py-2 font-mono text-xs text-amber-100 focus:border-amber-400/60 focus:outline-none"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Output Weight (kg)
                  </span>
                  <input
                    type="number"
                    min={1}
                    value={outputWeight}
                    onChange={(e) => setOutputWeight(Number(e.target.value) || 0)}
                    className={`w-full rounded-xl border bg-[#090B10]/80 px-3 py-2 font-mono text-xs focus:outline-none ${
                      willViolate
                        ? 'border-red-500/60 text-red-200 focus:border-red-400'
                        : 'border-amber-500/20 text-amber-100 focus:border-amber-400/60'
                    }`}
                  />
                </label>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-amber-500/10 pt-4">
                <div className="font-mono text-xs">
                  Input sum:{' '}
                  <span className="text-amber-300 font-semibold">{inputSum} kg</span> → Output:{' '}
                  <span
                    className={`font-semibold ${
                      willViolate ? 'text-red-400' : 'text-emerald-400'
                    }`}
                  >
                    {outputWeight} kg
                  </span>{' '}
                  {willViolate && (
                    <span className="ml-2 rounded bg-red-500/20 px-2 py-0.5 text-[10px] text-red-300 border border-red-500/35">
                      +{outputWeight - inputSum} kg unexplained excess
                    </span>
                  )}
                </div>
                <button
                  onClick={() => void handleSimulateBlend()}
                  disabled={submitting}
                  className="btn-honey inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2 text-xs disabled:opacity-60"
                >
                  <GitBranch className="h-3.5 w-3.5" />
                  {submitting ? 'Submitting Blend…' : 'Execute Blend Check'}
                </button>
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* React Flow DAG Canvas */}
      {loading || !graph ? (
        <CardSkeleton height="h-[540px]" />
      ) : (
        <ReactFlowProvider>
          <LineageCanvas graph={graph} batchMap={batchMap} />
        </ReactFlowProvider>
      )}
    </div>
  );
}
