import {
  DealRailState,
  PaginationMetadata,
  PaginationParameters,
  TokenAmount,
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

export type EconomicsServiceValue = EconomicsServiceSplitValue & {
  total: number | null;
};

export interface EconomicsServiceAmountByToken {
  total: TokenAmount[];
  fcss: TokenAmount[];
  fwss: TokenAmount[] | null;
}

export interface EconomicsServiceStatistics {
  totalRailsCount: EconomicsServiceValue;
  activeRailsCount: EconomicsServiceValue;
  stablecoinTotalRevenueUSD: EconomicsServiceValue;
  totalRevenueByToken: EconomicsServiceAmountByToken;
  stablecoinPredictedRevenueUSD: EconomicsServiceValue;
  predictedRevenueByToken: EconomicsServiceAmountByToken;
  stablecoinTotalSettledUSD: EconomicsServiceValue;
  totalSettledByToken: EconomicsServiceAmountByToken;
  stablecoinSettledUSD: EconomicsServiceValue;
  settledByToken: EconomicsServiceAmountByToken;
  lastSettlementAt: Date | null;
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
