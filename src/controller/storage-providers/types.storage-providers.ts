import {
  ApiProperty,
  ApiPropertyOptional,
  IntersectionType,
  OmitType,
  PickType,
} from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import {
  PaginationMetadata,
  PaginationParameters,
  PoRepHistoryParameters,
  TokenAmount,
} from 'src/service/po-rep/types.po-rep';
import {
  StatisticsPeriod,
  statisticsPeriods,
  ServiceType,
  serviceTypes,
  ServiceTypeSplitValue,
  ServiceTypeValue,
  GetStorageProvidersStatisticsRequest,
} from '../base/types.controller-base';

export class GetStorageProvidersHistoryRequest extends IntersectionType(
  GetStorageProvidersStatisticsRequest,
  PoRepHistoryParameters,
) {}

export class GetStorageProvidersHistoryResponse {
  @ApiProperty({
    description: 'Window start ISO date (UTC)',
  })
  date: string;

  @ApiProperty({
    description: 'Count of providers registered in SP Registry in the window',
  })
  newProvidersCount: ServiceTypeValue;

  @ApiProperty({
    description:
      'Count of providers registered in SP Registry up to the window end',
  })
  totalProvidersCount: ServiceTypeValue;

  @ApiProperty({
    description: `Count of providers with at least one deal active in the
      window. Deal is active from reaching ACTIVE state until reaching
      FINALIZED, EXPIRED or EARLY_TERMINATED state.`,
  })
  activeProvidersCount: ServiceTypeValue;
}

export class StorageProvidersEarningsAgainstSlaRequest extends PickType(
  GetStorageProvidersStatisticsRequest,
  ['service'],
) {}

export class StorageProviderEarningsAgainstSla {
  @ApiProperty({
    description: 'Provider ID',
  })
  providerId: string;

  @ApiProperty({
    description: 'Service the values are for',
    enum: ['fcss', 'fwss'],
  })
  service: Exclude<ServiceType, 'all'>;

  @ApiProperty({
    description:
      'Net amount settled to the provider in the period, in USD, summed over USD stablecoins only (USDFC, axlUSDC)',
  })
  stablecoinEarningsUSD: number;

  @ApiProperty({
    description: 'Net amount settled to the provider in the period, per token',
    type: [TokenAmount],
  })
  earningsByToken: TokenAmount[];

  @ApiProperty({
    description: `Average SLA of provider deals active in the period, eg.
      average share of URL Finder measurements in which all SLIs required by
      the deal were met. Null when none of the deals was measured in the
      period.`,
    type: Number,
    nullable: true,
  })
  averageSla: number | null;

  @ApiProperty({
    description: `Count of datasets onboarded by the provider since the start,
      eg. distinct client and manifest pairs of deals with an activated rail`,
  })
  onboardedDatasetsCount: number;
}

export class GetStorageProvidersEarningsAgainstSlaResponse {
  @ApiProperty({
    description: 'ISO Datetime of the period start',
  })
  periodStart: Date;

  @ApiProperty({
    description: 'ISO Datetime of the period end',
  })
  periodEnd: Date;

  @ApiProperty({
    description: `SLA target that providers SLA is compared against, separate
      for each service`,
  })
  slaTarget: ServiceTypeSplitValue;

  @ApiProperty({
    description: `Providers with earnings or deals active in the period, one
      entry per provider and service`,
    type: StorageProviderEarningsAgainstSla,
    isArray: true,
  })
  providers: StorageProviderEarningsAgainstSla[];
}

export const leaderboardSortFields = ['earnings', 'sla', 'datasets'] as const;

export type LeaderboardSortField = (typeof leaderboardSortFields)[number];

export class GetStorageProvidersLeaderboardRequest extends IntersectionType(
  StorageProvidersEarningsAgainstSlaRequest,
  PaginationParameters,
) {
  @ApiPropertyOptional({
    description: `Field providers are ranked by, in descending order,
      "earnings" by default. Ties are ranked by earnings.`,
    enum: leaderboardSortFields,
  })
  @IsOptional()
  @IsIn(leaderboardSortFields)
  sortBy?: LeaderboardSortField;
}

export class StorageProviderLeaderboardEntry extends StorageProviderEarningsAgainstSla {
  @ApiProperty({
    description: 'Position of the provider in the ranking, starts from 1',
  })
  rank: number;
}

export class GetStorageProvidersLeaderboardResponse extends OmitType(
  GetStorageProvidersEarningsAgainstSlaResponse,
  ['providers'],
) {
  @ApiProperty({
    description: 'Field providers are ranked by',
    enum: leaderboardSortFields,
  })
  sortBy: LeaderboardSortField;

  @ApiProperty({
    description: `Providers ranked by the sort field, one entry per provider
      and service. Providers without measured SLA are ranked last by SLA.`,
    type: StorageProviderLeaderboardEntry,
    isArray: true,
  })
  providers: StorageProviderLeaderboardEntry[];

  @ApiProperty({
    description: 'Pagination metadata',
    type: PaginationMetadata,
  })
  pagination: PaginationMetadata;
}

export class StorageProvidersSlaHistoryEntry {
  @ApiProperty({
    description: 'Window start ISO date (UTC)',
  })
  date: string;

  @ApiProperty({
    description: `Average SLA of deals active in the window, eg. average share
      of URL Finder measurements in which all SLIs required by the deal were
      met. Null when none of the deals was measured in the window.`,
  })
  averageSla: ServiceTypeValue;

  @ApiProperty({
    description: `Count of providers with SLA below the service SLA target in
      the window. Provider SLA is the average SLA of its deals active in the
      window. Providers without measurements in the window are not included.`,
  })
  providersBelowTargetCount: ServiceTypeSplitValue;

  @ApiProperty({
    description: `Percentage of providers measured in the window with SLA below
      the service SLA target. 0 when none of the providers was measured in the
      window.`,
  })
  providersBelowTargetPercentage: ServiceTypeSplitValue;
}

export class GetStorageProvidersSlaHistoryResponse {
  @ApiProperty({
    description: `SLA target that providers SLA is compared against, separate
      for each service`,
  })
  slaTarget: ServiceTypeSplitValue;

  @ApiProperty({
    description: 'SLA history entries, one per window',
    type: [StorageProvidersSlaHistoryEntry],
  })
  data: StorageProvidersSlaHistoryEntry[];
}

export class StorageProvidersEarningsByToken {
  @ApiProperty({
    description: 'Value for all requested services, per token',
    type: [TokenAmount],
  })
  total: TokenAmount[];

  @ApiProperty({
    description: 'Value for FCSS, per token',
    type: [TokenAmount],
  })
  fcss: TokenAmount[];

  @ApiProperty({
    description: 'Value for FWSS, null until FWSS is implemented',
    type: [TokenAmount],
    nullable: true,
  })
  fwss: TokenAmount[] | null;
}

export class StorageProvidersPeriodStatistics {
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
      'Count of providers registered in SP Registry up to period end',
  })
  totalProvidersCount: ServiceTypeValue;

  @ApiProperty({
    description: `Count of providers with at least one active deal at period
      end. Deal is active when it reached ACTIVE state and did not reach
      FINALIZED, EXPIRED or EARLY_TERMINATED state.`,
  })
  activeProvidersCount: ServiceTypeValue;

  @ApiProperty({
    description:
      'Net amount settled to providers in the period, in USD, summed over USD stablecoins only (USDFC, axlUSDC)',
  })
  stablecoinEarningsUSD: ServiceTypeValue;

  @ApiProperty({
    description:
      'Net amount settled to providers in the period, per service and token',
  })
  earningsByToken: StorageProvidersEarningsByToken;

  @ApiProperty({
    description: `Average SLA of deals active in the period, eg. average share
      of URL Finder measurements in which all SLIs required by the deal were
      met. Null when none of the deals was measured in the period.`,
  })
  averageSla: ServiceTypeValue;
}

export class GetStorageProvidersStatisticsResponse {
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
  current: StorageProvidersPeriodStatistics;

  @ApiProperty({
    description:
      'Statistics for the previous period of the same length, null for "all" period',
    type: StorageProvidersPeriodStatistics,
    nullable: true,
  })
  previous: StorageProvidersPeriodStatistics | null;
}
