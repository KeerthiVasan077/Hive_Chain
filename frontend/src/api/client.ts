export const API_BASE_URL = 'http://localhost:8000/api';

export type UserRole = 'beekeeper' | 'processor' | 'lab' | 'buyer' | 'consumer';
export type HiveStatus = 'healthy' | 'warning' | 'critical';
export type BatchStage = 'harvested' | 'lab_tested' | 'blended' | 'bottled' | 'sold';
export type BatchStatus = 'active' | 'flagged';
export type LabVerifiedStatus = 'verified' | 'pending' | 'flagged';
export type PaymentStatus = 'ESCROW' | 'PAID' | 'DISPUTED';
export type QRStatus = 'valid' | 'cloned_alert';
export type AlertSeverity = 'low' | 'medium' | 'high';

export interface SensorReading {
  id: number;
  hive_id?: number;
  temperature_c: number;
  humidity_pct: number;
  weight_kg: number;
  acoustic_hz: number;
  recorded_at: string;
}

export interface Hive {
  id: number;
  beekeeper_id: number;
  name: string;
  location: string;
  gps_lat: number;
  gps_lng: number;
  health_score: number;
  status: HiveStatus;
  anomalies: string[];
  recommendations: string[];
  reading_count: number;
  latest_reading: SensorReading | null;
  z_scores: Record<string, number>;
  model_used: string;
}

export interface SimulateStressResponse {
  hive_id: number;
  injected_reading: SensorReading;
  analysis: Hive;
  alert: FraudAlert;
}

export interface ParentBatchContribution {
  batch_code: string;
  weight_kg: number;
}

export interface Batch {
  id: number;
  batch_code: string;
  owner_id: number;
  stage: BatchStage;
  quantity_kg: number;
  floral_source: string;
  parent_batch_ids: ParentBatchContribution[];
  harvest_date: string;
  processing_date: string | null;
  status: BatchStatus;
}

export interface LabReport {
  id: number;
  batch_code: string;
  lab_id: number;
  moisture_pct: number;
  hmf_level: number;
  c4_sugar_pct: number;
  pollen_origin: string;
  document_hash: string;
  verified_status: LabVerifiedStatus;
  tested_at: string;
}

export interface Transaction {
  id: number;
  batch_code: string;
  seller_id: number;
  buyer_id: number;
  seller_name: string;
  buyer_name: string;
  quantity_kg: number;
  unit_price_inr: number;
  total_amount_inr: number;
  market_benchmark_inr: number;
  price_diff_inr: number;
  price_diff_pct: number;
  benchmark_comparison: 'above_benchmark' | 'at_benchmark' | 'below_benchmark';
  payment_status: PaymentStatus;
  created_at: string;
}

export interface FraudAlert {
  id: number;
  severity: AlertSeverity;
  alert_type: string;
  batch_code: string | null;
  message: string;
  resolved: boolean;
  created_at: string;
}

export interface LedgerVerify {
  valid: boolean;
  total_blocks: number;
  tampered_block_id: number | null;
}

export interface LedgerBlock {
  id: number;
  index: number;
  event_type: string;
  payload_json: string;
  prev_hash: string;
  current_hash: string;
  created_at: string;
}

export interface ConsumerPassport {
  jar: {
    qr_token: string;
    batch_code: string;
    jar_weight_g: number;
    scan_count: number;
    last_scan_city: string | null;
    last_scan_at: string | null;
    status: QRStatus;
  };
  batch: {
    batch_code: string;
    stage: BatchStage;
    quantity_kg: number;
    floral_source: string;
    harvest_date: string;
    processing_date: string | null;
    status: BatchStatus;
    parent_batch_ids: ParentBatchContribution[];
  };
  upstream_beekeepers: Array<{
    id: number;
    name: string;
    role: UserRole;
  }>;
  apiaries: Array<{
    hive_id: number;
    hive_name: string;
    location: string;
    gps_lat: number;
    gps_lng: number;
    status: HiveStatus;
    beekeeper_name: string | null;
  }>;
  lab_reports: LabReport[];
  ledger_proof: LedgerVerify & {
    related_blocks: Array<{
      index: number;
      event_type: string;
      current_hash: string;
      prev_hash: string;
      created_at: string;
    }>;
  };
}

export interface LineageGraph {
  nodes: Array<{
    id: string;
    type: string;
    position: { x: number; y: number };
    data: Record<string, unknown>;
  }>;
  edges: Array<{
    id: string;
    source: string;
    target: string;
    label: string;
    animated: boolean;
  }>;
}

class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      ...init,
    });
  } catch {
    throw new ApiError(
      'Unable to reach the HiveChain backend at http://localhost:8000. Ensure FastAPI is running.',
      0
    );
  }

  if (!response.ok) {
    let detail = `Request failed with status ${response.status}`;
    try {
      const errBody = await response.json();
      if (typeof errBody?.detail === 'string') {
        detail = errBody.detail;
      } else if (typeof errBody?.detail?.error === 'string') {
        detail = errBody.detail.error;
      }
    } catch {
      // ignore non-json error body
    }
    throw new ApiError(detail, response.status);
  }

  return response.json() as Promise<T>;
}

export interface BlendRequest {
  inputs: ParentBatchContribution[];
  batch_code: string;
  output_weight_kg: number;
  processing_date: string;
  owner_id: number;
  floral_source?: string;
}

export interface BlendResponse {
  batch: Batch;
  mass_balance: {
    input_sum_kg: number;
    output_weight_kg: number;
    valid: boolean;
  };
  alerts: FraudAlert[];
  ledger_block_index: number;
}

export interface SplitRequest {
  batch_code: string;
  jar_count: number;
  jar_weight_g?: number;
  token_prefix?: string;
}

export interface SplitResponse {
  batch_code: string;
  jar_count: number;
  jar_weight_g: number;
  qr_codes: Array<{
    id: number;
    qr_token: string;
    batch_code: string;
    jar_weight_g: number;
    scan_count: number;
    last_scan_city: string | null;
    last_scan_at: string | null;
    status: QRStatus;
  }>;
  alerts: FraudAlert[];
  ledger_block_index: number;
}

export interface QRScanResponse {
  qr_tag: {
    id: number;
    qr_token: string;
    batch_code: string;
    jar_weight_g: number;
    scan_count: number;
    last_scan_city: string | null;
    last_scan_at: string | null;
    status: QRStatus;
  };
  cloned_detected: boolean;
  alert: FraudAlert | null;
}

export const api = {
  health: () => request<{ status: string; service: string }>('/health'),
  verifyLedger: () => request<LedgerVerify>('/ledger/verify'),
  getLedgerBlocks: () => request<LedgerBlock[]>('/ledger/blocks'),
  getHives: () => request<Hive[]>('/hives'),
  getHiveReadings: (hiveId: number) =>
    request<SensorReading[]>(`/hives/${hiveId}/readings`),
  simulateHiveStress: (hiveId: number) =>
    request<SimulateStressResponse>(`/hives/${hiveId}/simulate-stress`, {
      method: 'POST',
    }),
  getBatches: () => request<Batch[]>('/batches'),
  getBatchLineage: (batchCode: string) =>
    request<LineageGraph>(`/batches/${encodeURIComponent(batchCode)}/lineage`),
  blendBatches: (payload: BlendRequest) =>
    request<BlendResponse>('/batches/blend', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  splitBatch: (payload: SplitRequest) =>
    request<SplitResponse>('/batches/split', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  scanQrCode: (qrToken: string, city: string) =>
    request<QRScanResponse>(`/qr/${encodeURIComponent(qrToken)}/scan`, {
      method: 'POST',
      body: JSON.stringify({ city }),
    }),
  getLabReports: () => request<LabReport[]>('/lab-reports'),
  getTransactions: () => request<Transaction[]>('/transactions'),
  getAlerts: (params?: { severity?: AlertSeverity; resolved?: boolean }) => {
    const query = new URLSearchParams();
    if (params?.severity) query.set('severity', params.severity);
    if (typeof params?.resolved === 'boolean') {
      query.set('resolved', String(params.resolved));
    }
    const qs = query.toString();
    return request<FraudAlert[]>(`/alerts${qs ? `?${qs}` : ''}`);
  },
  resolveAlert: (alertId: number) =>
    request<FraudAlert>(`/alerts/resolve/${alertId}`, { method: 'POST' }),
  getPassport: (qrToken: string) =>
    request<ConsumerPassport>(`/passport/${encodeURIComponent(qrToken)}`),
};
