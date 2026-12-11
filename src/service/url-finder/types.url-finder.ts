interface UrlFinderDealPorepSlis {
  retrievability_bps: number | null;
  bandwidth_mbps: number | null;
  latency_ms: number | null;
  indexing_pct: number | null;
}

export interface UrlFinderDealBmsResult {
  status: string;
}

export interface UrlFinderDealBmsOutcome {
  failure_attribution: string | null;
}

export interface UrlFinderDealMeasurement {
  id: string;
  deal_id: string;
  measurement_state: string;
  tested_at: string | null;
  porep_slis: UrlFinderDealPorepSlis;
  bms_results: UrlFinderDealBmsResult[];
  bms_next_cursor: string | null;
  bms_outcome: UrlFinderDealBmsOutcome | null;
}

export interface UrlFinderDealSliHistoryResponse {
  deal_id: string;
  from: string;
  to: string;
  data: Record<string, UrlFinderDealMeasurement[]>;
  next_cursor: string | null;
}

export interface UrlFinderDealRunBmsResponse {
  deal_id: string;
  run_id: string;
  data: UrlFinderDealBmsResult[];
  next_cursor: string | null;
}
