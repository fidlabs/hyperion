import {
  DealRailState,
  PaginationMetadata,
  PaginationParameters,
} from '../po-rep/types.po-rep';

export type EconomicsServiceType = 'fcss' | 'fwss';

export interface EconomicsServiceValue {
  total: number | null;
  fcss: number | null;
  fwss: number | null;
}

export type EconomicsServiceSplitValue = Omit<EconomicsServiceValue, 'total'>;

export interface EconomicsServiceRevenueHistoryEntry {
  date: string;
  revenueUSD: EconomicsServiceValue;
}

export interface EconomicsServiceFeeShareHistoryEntry {
  date: string;
  feeShare: EconomicsServiceSplitValue;
}

export interface EconomicsServiceRailsParameters extends PaginationParameters {
  service?: EconomicsServiceType | 'all';
}

export interface EconomicsServiceRail {
  railId: string;
  service: EconomicsServiceType;
  clientAddress: string;
  manifestHash: string;
  railState: DealRailState | null;
  predictedRevenueUSD: number;
  settlementsCount: number;
  amountSettledUSD: number;
  lastSettlementAt: Date | null;
}

export interface EconomicsServiceRails {
  data: EconomicsServiceRail[];
  pagination: PaginationMetadata;
}
