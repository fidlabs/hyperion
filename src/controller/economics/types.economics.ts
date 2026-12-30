import { IsEthereumAddress, IsOptional } from 'class-validator';

import {
  ApiProperty,
  ApiPropertyOptional,
  IntersectionType,
  OmitType,
  PickType,
} from '@nestjs/swagger';

import {
  DealRailState,
  PaginationMetadata,
  PaginationParameters,
  PoRepHistoryParameters,
} from 'src/service/po-rep/types.po-rep';

import {
  GetStorageProvidersStatisticsRequest,
  ServiceType,
  ServiceTypeSplitValue,
  ServiceTypeValue,
  StatisticsPeriod,
  serviceTypes,
  statisticsPeriods,
} from '../base/types.controller-base';
import { StorageProvidersEarningsByToken } from '../storage-providers/types.storage-providers';

export class EconomicsHistoryRequest extends IntersectionType(
  GetStorageProvidersStatisticsRequest,
  PoRepHistoryParameters,
) {
  @ApiProperty({
    description:
      'Address of the token to return amounts in, one of GET /economics/tokens',
  })
  @IsEthereumAddress()
  token: string;
}

export class EconomicsServiceAmount {
  @ApiProperty({
    description: `Amount for all requested services, in base units of the
      token. Services that are not implemented yet are not included.`,
    type: String,
    nullable: true,
  })
  total: string | null;

  @ApiProperty({
    description: 'Amount for FCSS, null if not requested or unavailable',
    type: String,
    nullable: true,
  })
  fcss: string | null;

  @ApiProperty({
    description:
      'Amount for FWSS, null if not requested, unavailable or not implemented yet',
    type: String,
    nullable: true,
  })
  fwss: string | null;
}

export class EconomicsRevenueHistoryEntry {
  @ApiProperty({
    description: 'Window start ISO date (UTC)',
  })
  date: string;

  @ApiProperty({
    description: `Total amount settled in the requested token on Filecoin Pay
      rails of deals in the window, in base units of the token, before fees.
      One-time payments are included.`,
  })
  revenue: EconomicsServiceAmount;

  @ApiProperty({
    description: `Cumulative amount settled in the requested token on Filecoin
      Pay rails of deals up to the window end, in base units of the token,
      before fees. One-time payments are included.`,
  })
  cumulativeRevenue: EconomicsServiceAmount;
}

export class GetVolumeHistoryRequest extends OmitType(EconomicsHistoryRequest, [
  'token',
]) {}

export class EconomicsFeeShareHistoryRequest extends GetVolumeHistoryRequest {
  @ApiPropertyOptional({
    description: `Address of the token to calculate fee share for, one of GET
      /economics/tokens. When omitted, fee share is averaged over all payments
      in the window, regardless of token`,
  })
  @IsOptional()
  @IsEthereumAddress()
  token?: string;
}

export class GetVolumeHistoryResponse {
  @ApiProperty({
    description: 'Window start ISO date (UTC)',
  })
  date: string;

  @ApiProperty({
    description: `Total amount settled on Filecoin Pay rails of deals in the
      window, in USD, before fees, summed over USD stablecoins only (USDFC,
      axlUSDC). One-time payments are included.`,
  })
  stablecoinVolumeUSD: ServiceTypeValue;
}

export class EconomicsFeeShareHistoryEntry {
  @ApiProperty({
    description: 'Window start ISO date (UTC)',
  })
  date: string;

  @ApiProperty({
    description: `Share of the total amount settled on Filecoin Pay rails of
      deals in the window that is not paid out as net amount. With token given,
      calculated as (total - net) / total for that token. Without token,
      calculated as average of (total - net) / total over all payments. Null
      when nothing was settled in the window. One-time payments are included.`,
  })
  feeShare: ServiceTypeSplitValue;
}

export class EconomicsRailsRequest extends IntersectionType(
  PickType(GetStorageProvidersStatisticsRequest, ['service']),
  PaginationParameters,
) {
  @ApiPropertyOptional({
    description:
      'Address of the token to filter rails by, one of GET /economics/tokens',
  })
  @IsOptional()
  @IsEthereumAddress()
  token?: string;
}

export class EconomicsRail {
  @ApiProperty({
    description: 'Filecoin Pay rail ID',
  })
  railId: string;

  @ApiProperty({
    description: 'Service the rail is used by',
    enum: ['fcss', 'fwss'],
  })
  service: Exclude<ServiceType, 'all'>;

  @ApiProperty({
    description: `Client (payer wallet) EVM address. Together with manifest
      hash it identifies the dataset.`,
  })
  clientAddress: string;

  @ApiProperty({
    description: `Manifest hash of the deal. Together with client address it
      identifies the dataset.`,
  })
  manifestHash: string;

  @ApiProperty({
    description: 'State of the rail',
    enum: DealRailState,
    nullable: true,
  })
  railState: DealRailState | null;

  @ApiProperty({
    description: 'Address of the token used for payments on the rail',
  })
  tokenAddress: string;

  @ApiProperty({
    description: `Predicted revenue of the deal for its whole duration, in base
      units of the rail token`,
  })
  predictedRevenue: string;

  @ApiProperty({
    description:
      'Count of settlements on the rail, including one-time payments',
  })
  settlementsCount: number;

  @ApiProperty({
    description:
      'Total amount settled on the rail, including one-time payments, in base units of the token',
  })
  amountSettled: string;

  @ApiProperty({
    description: 'ISO Datetime of the last settlement, null when not settled',
    type: Date,
    nullable: true,
  })
  lastSettlementAt: Date | null;
}

export class EconomicsRails {
  @ApiProperty({
    description: 'Rails sorted by rail ID, descending',
    type: [EconomicsRail],
  })
  data: EconomicsRail[];

  @ApiProperty({
    description: 'Pagination metadata',
    type: PaginationMetadata,
  })
  pagination: PaginationMetadata;
}

export class EconomicsToken {
  @ApiProperty({
    description: 'ERC20 token address',
  })
  address: string;

  @ApiProperty({
    description: 'ERC20 token symbol',
  })
  symbol: string;

  @ApiProperty({
    description: 'ERC20 token decimal places',
  })
  decimals: number;
}

export class EconomicsPeriodStatistics {
  @ApiProperty({
    description: 'ISO Datetime of the period start, null for "all" period',
    type: Date,
    nullable: true,
  })
  periodStart: Date | null;

  @ApiProperty({
    description: 'ISO Datetime of the period end',
  })
  periodEnd: Date;

  @ApiProperty({
    description:
      'Count of Filecoin Pay rails of deals created up to period end',
  })
  totalRailsCount: ServiceTypeValue;

  @ApiProperty({
    description: `Count of Filecoin Pay rails of deals active at period end.
      Rail is active when it was activated and not terminated.`,
  })
  activeRailsCount: ServiceTypeValue;

  @ApiProperty({
    description: `Total revenue of deals with rails created up to period end,
      in USD, summed over USD stablecoins only (USDFC, axlUSDC). Equals
      stablecoinTotalSettledUSD + stablecoinPredictedRevenueUSD.`,
  })
  stablecoinTotalRevenueUSD: ServiceTypeValue;

  @ApiProperty({
    description: `Total revenue of deals with rails created up to period end,
      per service and token. Equals totalSettledByToken +
      predictedRevenueByToken.`,
  })
  totalRevenueByToken: StorageProvidersEarningsByToken;

  @ApiProperty({
    description: `Revenue still to be settled on Filecoin Pay rails of deals
      active at period end, for the rest of their duration, in USD, summed over
      USD stablecoins only (USDFC, axlUSDC). Terminated rails are not
      included. One-time payments do not reduce it.`,
  })
  stablecoinPredictedRevenueUSD: ServiceTypeValue;

  @ApiProperty({
    description: `Revenue still to be settled on Filecoin Pay rails of deals
      active at period end, for the rest of their duration, per service and
      token. Terminated rails are not included. One-time payments do not reduce
      it.`,
  })
  predictedRevenueByToken: StorageProvidersEarningsByToken;

  @ApiProperty({
    description: `Total amount settled on Filecoin Pay rails of deals up to
      period end, in USD, before fees, summed over USD stablecoins only (USDFC,
      axlUSDC). One-time payments are included.`,
  })
  stablecoinTotalSettledUSD: ServiceTypeValue;

  @ApiProperty({
    description: `Total amount settled on Filecoin Pay rails of deals up to
      period end, before fees, per service and token. One-time payments are
      included.`,
  })
  totalSettledByToken: StorageProvidersEarningsByToken;

  @ApiProperty({
    description: `Total amount settled on Filecoin Pay rails of deals in the
      period, in USD, before fees, summed over USD stablecoins only (USDFC,
      axlUSDC). One-time payments are included.`,
  })
  stablecoinSettledUSD: ServiceTypeValue;

  @ApiProperty({
    description: `Total amount settled on Filecoin Pay rails of deals in the
      period, before fees, per service and token. One-time payments are
      included.`,
  })
  settledByToken: StorageProvidersEarningsByToken;

  @ApiProperty({
    description: `ISO Datetime of the last settlement on Filecoin Pay rails of
      deals up to period end, null when nothing was settled`,
    type: Date,
    nullable: true,
  })
  lastSettlementAt: Date | null;
}

export class GetEconomicsStatisticsResponse {
  @ApiProperty({
    description: 'Period of the statistics',
    enum: statisticsPeriods,
    enumName: 'StatisticsPeriod',
  })
  period: StatisticsPeriod;

  @ApiProperty({
    description: 'Service of the statistics',
    enum: serviceTypes,
    enumName: 'ServiceType',
  })
  service: ServiceType;

  @ApiProperty({
    description: 'Statistics for the requested period',
  })
  current: EconomicsPeriodStatistics;

  @ApiProperty({
    description:
      'Statistics for the previous period of the same length, null for "all" period',
    type: EconomicsPeriodStatistics,
    nullable: true,
  })
  previous: EconomicsPeriodStatistics | null;
}
