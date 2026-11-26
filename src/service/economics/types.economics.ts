import { CreateEconomicsRailsQueryParameters } from 'src/db/queries/economics-rails.query';
import {
  DealRailState,
  PaginationMetadata,
  PaginationParameters,
} from '../po-rep/types.po-rep';

export interface EconomicsServiceRailsParameters extends PaginationParameters {
  service?: CreateEconomicsRailsQueryParameters['service'];
}

export interface EconomicsServiceRail {
  railId: string;
  service: 'fcss' | 'fwss';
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
