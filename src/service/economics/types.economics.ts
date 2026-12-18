import {
  DealRailState,
  PaginationMetadata,
  PaginationParameters,
} from '../po-rep/types.po-rep';

export type EconomicsServiceType = 'fcss' | 'fwss';

export interface EconomicsServiceAmount {
  total: string | null;
  fcss: string | null;
  fwss: string | null;
}

export interface EconomicsServiceSplitValue {
  fcss: number | null;
  fwss: number | null;
}

export interface EconomicsServiceRevenueHistoryEntry {
  date: string;
  revenue: EconomicsServiceAmount;
  cumulativeRevenue: EconomicsServiceAmount;
}

export interface EconomicsServiceVolumeHistoryEntry {
  date: string;
  stablecoinVolumeUSD: EconomicsServiceSplitValue & { total: number | null };
}

export interface EconomicsServiceFeeShareHistoryEntry {
  date: string;
  feeShare: EconomicsServiceSplitValue;
}

export interface EconomicsServiceRailsParameters extends PaginationParameters {
  service?: EconomicsServiceType | 'all';
  tokenAddress?: string;
}

export interface EconomicsServiceRail {
  railId: string;
  service: EconomicsServiceType;
  clientAddress: string;
  manifestHash: string;
  railState: DealRailState | null;
  tokenAddress: string;
  predictedRevenue: string;
  settlementsCount: number;
  amountSettled: string;
  lastSettlementAt: Date | null;
}

export interface EconomicsServiceRails {
  data: EconomicsServiceRail[];
  pagination: PaginationMetadata;
}

export interface EconomicsServiceToken {
  address: string;
  symbol: string;
  decimals: number;
}
