import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, TransformFnParams } from 'class-transformer';
import { PoRepDealState, PoRepDealType } from 'src/generated/prisma/enums';
import { F0Id } from 'src/utils/utils';

import {
  IsBooleanString,
  IsEnum,
  IsEthereumAddress,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  Min,
} from 'class-validator';

import {
  F0IdInput,
  IsBigIntLike,
  IsCID,
  IsF0IdInput,
} from 'src/utils/validators';

export class TokenAmount {
  @ApiProperty({
    description: 'Token address',
  })
  address: string;

  @ApiProperty({
    description: 'Token symbol',
  })
  symbol: string;

  @ApiProperty({
    description: 'Token decimal places',
  })
  decimals: number;

  @ApiProperty({
    description: 'Amount in token base units',
  })
  value: string;
}

export const poRepHistoryWindowSize = ['day', 'week', 'month'] as const;

function transformOptionalInt({
  value,
}: TransformFnParams): number | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  // eslint-disable-next-line no-restricted-globals
  return parseInt(String(value), 10);
}

export class PaginationParameters {
  @ApiPropertyOptional({
    description: 'Number of items per page; default is no pagination',
    type: 'number',
    required: false,
    minimum: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Transform(transformOptionalInt)
  limit?: number;

  @ApiPropertyOptional({
    description: 'Page number, starts from 1; default is no pagination',
    type: 'number',
    required: false,
    minimum: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Transform(transformOptionalInt)
  page?: number;
}

export class PaginationMetadata {
  @ApiProperty({
    description: 'Current pagination page.',
    type: 'integer',
    minimum: 1,
  })
  page: number;

  @ApiProperty({
    description: 'Total number of pages.',
    type: 'integer',
    minimum: 0,
  })
  pagesCount: number;

  @ApiProperty({
    description: 'Total count of matching results.',
    type: 'integer',
    minimum: 0,
  })
  totalCount: number;
}

export class PoRepHistoryParameters {
  @ApiProperty({
    description: 'Window size of returned data, eg. "week"',
    enum: poRepHistoryWindowSize,
    enumName: 'PoRepHistoryWindowSize',
    required: false,
    default: 'day',
  })
  @IsOptional()
  @IsIn(poRepHistoryWindowSize)
  windowSize?: (typeof poRepHistoryWindowSize)[number];
}

// Deals list
export enum DealRailState {
  FINALIZED = 'finalized',
  TERMINATED = 'terminated',
  ACTIVE = 'active',
  IDLE = 'idle',
}

const dealsAvailableSortingKeys = [
  'deal_id',
  'deal_size_bytes',
  'predicted_deal_revenue',
  'total_amount_settled',
  'total_settlements_count',
  'last_settlement_epoch',
  'deal_created_at_epoch',
] as const;

export class GetPoRepDealsRequest extends PaginationParameters {
  @ApiPropertyOptional({
    description:
      'Optional filter by storage provider id, if provided then only deals of that provider will be returned',
    type: 'string',
    required: false,
  })
  @IsOptional()
  @IsF0IdInput()
  providerId?: F0IdInput;

  @ApiPropertyOptional({
    description:
      'Optional filter by client (payer wallet) EVM address, case insensitive',
    type: 'string',
    required: false,
  })
  @IsOptional()
  @IsEthereumAddress()
  clientAddress?: string;

  @ApiPropertyOptional({
    description:
      'Optional filter by deal rail state, if not provided all deals will be returned',
    enum: DealRailState,
    required: false,
  })
  @IsOptional()
  @IsEnum(DealRailState)
  railState?: DealRailState;

  @ApiPropertyOptional({
    description:
      'Optional filter by piece CID, if provided only deals including that piece will be returned.',
    required: false,
  })
  @IsOptional()
  @IsCID()
  pieceCid?: string;

  @ApiPropertyOptional({
    description: `Set to true to show active deals only. Deal is considered 
      active when it's in ${PoRepDealState.ACTIVE} state and it's payment
      rail is in ${DealRailState.ACTIVE} or ${DealRailState.TERMINATED} state.`,
    required: false,
  })
  @IsOptional()
  @IsBooleanString()
  activeOnly?: 'true' | 'false';

  @ApiPropertyOptional({
    description:
      'Optional sorting key, if not provided deals will be sorted by deal id ascending',
    enumName: 'DealsListSortingKey',
    enum: dealsAvailableSortingKeys,
    required: false,
  })
  @IsOptional()
  @IsIn(dealsAvailableSortingKeys)
  sort?: (typeof dealsAvailableSortingKeys)[number];

  @ApiPropertyOptional({
    description: 'Optional sorting direction, "asc" by default',
    enumName: 'DealsListSortingDirection',
    enum: ['asc', 'desc'],
    required: false,
    default: 'asc',
  })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  order?: 'asc' | 'desc';
}

export class PoRepDeal {
  @ApiProperty({
    description: 'Unique identifier of a deal, an incrementing integer',
    type: 'string',
  })
  dealId: bigint;

  @ApiProperty({
    description: `Unique identificator of a storage provider, with whom the
      deal was made, presented in form of a f0 address.`,
    type: 'string',
  })
  @Transform(({ value }) => (value as F0Id).toString())
  providerId: F0Id;

  @ApiProperty({
    description: 'EVM address of the client who made the deal',
  })
  clientAddress: string;

  @ApiProperty({
    description: `State of a deal, can be one of:\n
      - ${PoRepDealState.PROPOSED} - deal was proposed but no yet accepted by
      any storage provider\n
      - ${PoRepDealState.ACCEPTED} - deal was accepted but client needs to 
      prepare deal data\n
      - ${PoRepDealState.ACTIVE} - deal is active or storage provider is
      onboarding deal data\n
      - ${PoRepDealState.EARLY_TERMINATED} - deal was terminated\n
      - ${PoRepDealState.REJECTED} - deal was rejected
    `,
    enum: PoRepDealState,
    enumName: 'PoRepDealState',
  })
  dealState: PoRepDealState;

  @ApiProperty({
    description: `Type of a deal, can be one of:\n
      - ${PoRepDealType.NONE} - no type recorded for that deal. Contract
      rejects proposals without a type, so on-chain deals are never of that
      type\n
      - ${PoRepDealType.PUBLIC} - deal data is public\n
      - ${PoRepDealType.PRIVATE} - deal data is private
    `,
    enum: PoRepDealType,
    enumName: 'PoRepDealType',
  })
  dealType: PoRepDealType;

  @ApiProperty({
    description: `Unique identificator of a payment rail for a deal. Null
      value means that payment rail was not yet created for that deal.`,
    type: 'string',
    nullable: true,
  })
  railId: bigint | null;

  @ApiProperty({
    description: `State of the payment rail for a deal, can be one of:\n
      - ${DealRailState.IDLE}: rail was set up but is not yet active\n
      - ${DealRailState.ACTIVE}: payment rate was set up and rail is active\n
      - ${DealRailState.TERMINATED}: rail is being shut down\n
      - ${DealRailState.FINALIZED}: rail reached it's end and all settlements
      were made\n
      - null - rail was not yet created for that deal`,
    nullable: true,
  })
  railState: DealRailState | null;

  @ApiProperty({
    description: `Deal is considered active when it's in
      ${PoRepDealState.ACTIVE} state and it's payment rail is in
      ${DealRailState.ACTIVE} or ${DealRailState.TERMINATED} state.`,
  })
  active: boolean;

  @ApiProperty({
    description: `Address of ERC20 token used for deal payment rail. Zero
      address signify native token. Null value means no payment rail was set up 
      yet for that deal.`,
    nullable: true,
  })
  tokenAddress: string | null;

  @ApiProperty({
    description: `Symbol of ERC20 token used for deal payment rail. Null value 
      means no payment rail was set up yet for that deal.`,
    nullable: true,
  })
  tokenSymbol: string | null;

  @ApiProperty({
    description: `Number of decimal places of ERC20 token used for deal payment 
      rail. Null value means no payment rail was set up yet for that deal.`,
    nullable: true,
  })
  tokenDecimals: number | null;

  @ApiProperty({
    description: `Minimum retrievability percentage defined in deal requirements. 
      Represented as a floating point number between 0 and 1, eg. value of 0.1
      means that minumum retrievability required by deal is 10%. Null values 
      signify deals that do not have specific retrievability requirements.`,
    minimum: 0,
    maximum: 1,
    nullable: true,
  })
  minRequiredRetrievability: number | null;

  @ApiProperty({
    description: `Minimum bandwidth defined in deal requirements. Represented
      as an integer in units of Megabits per second. Null values signify deals 
      that do not have specific bandwidth requirements.`,
    minimum: 1,
    nullable: true,
  })
  minRequiredBandwidthMbps: number | null;

  @ApiProperty({
    description: `Maximum latency defined in deal requirements. Represented
      as an integer in units of milliseconds. Null values signify deals that do 
      not have specific latency requirements.`,
    minimum: 1,
    nullable: true,
  })
  maxRequiredLatencyMs: number | null;

  @ApiProperty({
    description: `Minimum percentage of positive IPNI advertisments defined 
      in deal requirements. Represented as a floating point number between 0 
      and 1, eg. value of 0.1 means that minumum indexing required by deal is 
      10%. Null values signify deals that do not have specific indexing 
      requirements.`,
    minimum: 0,
    maximum: 1,
    nullable: true,
  })
  minRequiredIndexing: number | null;

  @ApiProperty({
    description: 'Total deal size in bytes.',
    type: 'string',
  })
  dealSizeBytes: bigint;

  @ApiProperty({
    description: 'Flag telling if deal data was onboarded by storage provider.',
  })
  isDataOnboarded: boolean;

  @ApiProperty({
    description: `Price of deal, per sector (32GiB), per month in Wei 
      (smallest non-dividable unit of the underlying token).`,
    type: 'string',
  })
  pricePerSectorPerMonthWei: bigint;

  @ApiProperty({
    description: `Predicted revenue from a deal. Result of dividing total deal
      size by 32GiB (rounded up) and multiplying by deal lenght in full months.
      Presented in Wei (smallest non-dividable unit of the underlying token). 
      Includes network fees.`,
    type: 'string',
  })
  predictedDealRevenueWei: bigint;

  @ApiProperty({
    description: `Total settled amount on the payment rail for a deal. 
      Presented in Wei (smallest non-dividable unit of the underlying token). 
      Includes network fees. Null if no payment rail for deal exists.`,
    type: 'string',
    nullable: true,
  })
  totalSettledValueWei: bigint | null;

  @ApiProperty({
    description: `Total number of settlments done on the payment rail for a 
      deal. Usually one settlement is done per month. Null if no payment rail 
      for deal exists.`,
    nullable: true,
  })
  settlementsCount: number | null;

  @ApiProperty({
    description: `ISO Datetime of last settlement for a deal. Null if no 
      settlements were made.`,
    nullable: true,
  })
  @Transform(({ value }) => {
    if (value instanceof Date) {
      return value.toISOString();
    }

    return null;
  })
  lastSettlementAt: Date | null;

  @ApiProperty({
    description: `Filecoin epoch of deal proposal creation`,
    nullable: true,
  })
  dealCreatedAtEpoch: bigint;

  @ApiProperty({
    description: `ISO Datetime of deal proposal creation`,
    nullable: true,
  })
  @Transform(({ value }) => {
    return (value as Date).toISOString();
  })
  dealCreatedAt: Date;

  constructor(poRepDeal: PoRepDeal) {
    Object.assign(this, poRepDeal);
  }
}

export class GetPoRepDealsResponse {
  @ApiProperty({
    description:
      'Paginated and sorted list of deals matching provided parameters.',
    type: [PoRepDeal],
  })
  data: PoRepDeal[];

  @ApiProperty({
    description: 'Pagination metadata',
    type: PaginationMetadata,
  })
  pagination: PaginationMetadata;
}

// Providers list
export class GetProvidersListRequest extends PaginationParameters {
  @ApiPropertyOptional({
    description:
      'Optional filter by storage provider id, if provided then only that provider will be returned',
    type: 'string',
    required: false,
  })
  @IsOptional()
  @IsF0IdInput()
  providerId?: F0IdInput;

  @ApiPropertyOptional({
    description: `Set to true to show active providers only, or to false to show
      paused or blocked providers only. Both are returned by default.`,
    required: false,
  })
  @IsOptional()
  @IsBooleanString()
  active?: 'true' | 'false';
}

export enum PoRepProviderStatus {
  ACTIVE = 'active',
  DEGRADED = 'degraded',
  PAUSED = 'paused',
  BLOCKED = 'blocked',
}

export class PoRepProvidersListEntry {
  @ApiProperty({
    description: 'Storage provider ID',
  })
  providerId: string;

  @ApiProperty({
    description: `Provider status. ${PoRepProviderStatus.BLOCKED} and
      ${PoRepProviderStatus.PAUSED} take precedence, otherwise provider is
      ${PoRepProviderStatus.DEGRADED} when its average SLA over the last 30 days
      is below 75%, and ${PoRepProviderStatus.ACTIVE} in any other case.`,
    enum: PoRepProviderStatus,
  })
  status: PoRepProviderStatus;

  @ApiProperty({
    description: 'Flag telling if provider is paused',
  })
  paused: boolean;

  @ApiProperty({
    description: 'Flag telling if provider is blocked',
  })
  blocked: boolean;

  @ApiProperty({
    description: 'Total space available for the provider, in bytes',
  })
  availableBytes: string;

  @ApiProperty({
    description: 'Space committed to deals, in bytes',
  })
  committedBytes: string;

  @ApiProperty({
    description: 'Space allocated to not yet accepted deals, in bytes',
  })
  pendingBytes: string;

  @ApiProperty({
    description: `Count of provider deals in ${PoRepDealState.ACCEPTED} or
      ${PoRepDealState.ACTIVE} state`,
  })
  activeDealsCount: number;

  @ApiProperty({
    description: 'Block at which provider was registered',
  })
  registeredAtBlock: string;

  @ApiProperty({
    description:
      'Date of the most recently proposed provider deal. Null if provider has no deals.',
    nullable: true,
  })
  lastDealAt: Date | null;

  @ApiProperty({
    description: `Count of datasets onboarded by the provider, i.e. unique
      client and manifest hash pairs of deals with activated rail`,
  })
  onboardedDatasetsCount: number;

  @ApiProperty({
    description: `Average SLA of provider deals over the last 30 days (0-1).
      Null if there are no measurements in that period.`,
    type: Number,
    nullable: true,
  })
  averageSla: number | null;
}

export class GetProvidersListResponse {
  @ApiProperty({
    description: `Providers sorted by registration block, descending. When not
      filtered by activity, active providers are returned first.`,
    type: [PoRepProvidersListEntry],
  })
  data: PoRepProvidersListEntry[];

  @ApiProperty({
    description: 'Pagination metadata',
    type: PaginationMetadata,
  })
  pagination: PaginationMetadata;
}

// Onboarded data history
export class GetOnboardedDataHistoryResponse {
  @ApiProperty({
    description: 'Entry date',
  })
  date: string;

  @ApiProperty({
    description: 'Entry volume of onboarded data in bytes',
  })
  volume: string;

  @ApiProperty({
    description:
      'Cumulative amount of onboarded data in bytes, up to the entry date',
  })
  cumulativeTotal: string;
}

// Deals value history
export class GetDealsValueHistoryResponse {
  @ApiProperty({
    description: 'Window start ISO date (UTC)',
  })
  date: string;

  @ApiProperty({
    description:
      'Total value of deals accepted in entry window in USD, summed over USD stablecoins only (USDFC, axlUSDC)',
  })
  stablecoinVolumeUSD: number;

  @ApiProperty({
    description:
      'Cumulative total value of accepted deals in USD, summed over USD stablecoins only (USDFC, axlUSDC), up to entry date',
  })
  stablecoinCumulativeTotalUSD: number;

  @ApiProperty({
    description: 'Total value of deals accepted in entry window, per token',
    type: [TokenAmount],
  })
  volumeByToken: TokenAmount[];

  @ApiProperty({
    description:
      'Cumulative total value of accepted deals up to entry date, per token',
    type: [TokenAmount],
  })
  cumulativeTotalByToken: TokenAmount[];
}

// Deals payments history
export class GetPaymentsHistoryResponse {
  @ApiProperty({
    description: 'Window start ISO date (UTC)',
  })
  date: string;

  @ApiProperty({
    description:
      'Daily volume of payments in USD, summed over USD stablecoins only (USDFC, axlUSDC)',
  })
  stablecoinVolumeUSD: number;

  @ApiProperty({
    description:
      'Cumulative amount of payments in USD, summed over USD stablecoins only (USDFC, axlUSDC), up to the given window end date',
  })
  stablecoinCumulativeTotalUSD: number;

  @ApiProperty({
    description: 'Volume of payments in entry window, per token',
    type: [TokenAmount],
  })
  volumeByToken: TokenAmount[];

  @ApiProperty({
    description:
      'Cumulative amount of payments up to the given window end date, per token',
    type: [TokenAmount],
  })
  cumulativeTotalByToken: TokenAmount[];
}

export class GetOnboardedDataHistoryRequest extends PoRepHistoryParameters {
  @ApiPropertyOptional({
    description: `Optional filter by provider id`,
    required: false,
    type: 'string',
  })
  @IsF0IdInput()
  @IsOptional()
  providerId?: F0IdInput;
}

export class GetProviderStorageStatisticsResponse {
  @ApiProperty({
    description: 'Total count of deals made with provider',
  })
  totalDealsCount: number;

  @ApiProperty({
    description: `Number of deals that are in state
      "${PoRepDealState.ACTIVE}" and have active payment rail.`,
  })
  onboardedDealsCount: number;

  @ApiProperty({
    description: `Total space available in bytes, declared by storage provider.`,
  })
  totalAvailableBytes: bigint;

  @ApiProperty({
    description: `Space in bytes reserved for deals not yet accepted.`,
  })
  pendingBytes: bigint;

  @ApiProperty({
    description: `Space in bytes reserved for not yet commited `,
  })
  committedBytes: bigint;

  @ApiProperty({
    description: `Space in bytes in active deals (deals with
      "${PoRepDealState.ACTIVE}") state and with active payment rail)`,
  })
  onboardedBytes: bigint;
}

export interface PoRepProvidersStatistics {
  totalProvidersCount: number;
  activeProvidersCount: number;
  stablecoinEarningsUSD: number;
  earningsByToken: TokenAmount[];
  averageSla: number | null;
}

export interface PoRepEconomicsStatistics {
  totalRailsCount: number;
  activeRailsCount: number;
  stablecoinTotalRevenueUSD: number;
  totalRevenueByToken: TokenAmount[];
  stablecoinPredictedRevenueUSD: number;
  predictedRevenueByToken: TokenAmount[];
  stablecoinTotalSettledUSD: number;
  totalSettledByToken: TokenAmount[];
  stablecoinSettledUSD: number;
  settledByToken: TokenAmount[];
  lastSettlementAt: Date | null;
}

export interface PoRepProvidersHistoryEntry {
  date: string;
  newProvidersCount: number;
  totalProvidersCount: number;
  activeProvidersCount: number;
}

export interface PoRepClientDatasetsHistoryEntry {
  date: string;
  datasetsCount: number;
  cumulativeDatasetsCount: number;
}

export interface PoRepClientsHistoryEntry {
  date: string;
  newClientsCount: number;
  totalClientsCount: number;
  activeClientsCount: number;
  newDatasetsCount: number;
  totalDatasetsCount: number;
  averageDatasetsPerClient: number | null;
}

export interface PoRepReturningClientsHistoryEntry {
  date: string;
  returningClientsCount: number;
  onboardedNewDatasetsClientsCount: number;
  extendedDealsClientsCount: number;
}

export interface PoRepClientsStatistics {
  totalClientsCount: number;
  totalDatasetsCount: number;
  averageDatasetsPerClient: number | null;
  returningClientsCount: number;
  activeClientsCount: number;
  fundedWalletsCount: number;
  fundedWalletsPercentage: number | null;
}

export interface PoRepClientsRevenueConcentrationHistoryEntry {
  date: string;
  topClientsRevenueShare: number | null;
}

export interface PoRepRevenueHistoryEntry {
  date: string;
  revenue: string;
  cumulativeRevenue: string;
}

export interface PoRepStablecoinVolumeHistoryEntry {
  date: string;
  stablecoinVolumeUSD: number;
}

export interface PoRepFeeShareHistoryEntry {
  date: string;
  feeShare: number | null;
}

export enum PoRepDatasetStatus {
  ACTIVE = 'active',
  AT_RISK = 'at_risk',
  PENDING = 'pending',
  ENDED = 'ended',
}

export interface PoRepDataset {
  clientAddress: string;
  manifestHash: string;
  sizeBytes: bigint;
  predictedSla: number | null;
  stablecoinMonthlyCostUSD: number;
  monthlyCostByToken: TokenAmount[];
  dealType: PoRepDealType;
  status: PoRepDatasetStatus;
  onboardedAt: Date;
}

export interface PoRepDatasets {
  data: PoRepDataset[];
  pagination: PaginationMetadata;
}

export type PoRepClientWalletStatus =
  'funded' | 'low_balance' | 'empty' | 'not_set_up';

export interface PoRepProvidersEarningsAgainstSla {
  slaTarget: number;
  providers: {
    providerId: string;
    stablecoinEarningsUSD: number;
    earningsByToken: TokenAmount[];
    averageSla: number | null;
    onboardedDatasetsCount: number;
  }[];
}

export interface PoRepProvidersSlaHistoryEntry {
  date: string;
  averageSla: number | null;
  providersBelowTargetCount: number;
  providersBelowTargetPercentage: number;
}

export interface PoRepProvidersSlaHistory {
  slaTarget: number;
  data: PoRepProvidersSlaHistoryEntry[];
}

export class GetProviderEconomicsStatisticsResponse {
  @ApiProperty({
    description:
      'Total count of payment rails created for deals with provider.',
  })
  totalRailsCount: number;

  @ApiProperty({
    description: 'Total count of active payment rails.',
  })
  activeRailsCount: number;

  @ApiProperty({
    description:
      'Total revenue earned and predicted in USD, summed over USD stablecoins only (USDFC, axlUSDC).',
  })
  stablecoinTotalRevenueUSD: number;

  @ApiProperty({
    description:
      'Value locked in ongoing deals, in USD, summed over USD stablecoins only (USDFC, axlUSDC).',
  })
  stablecoinPredictedRevenueUSD: number;

  @ApiProperty({
    description: `Total amount settled for all deals in USD, summed over USD stablecoins only (USDFC, axlUSDC). Includes network
      fees and operator commission.`,
  })
  stablecoinTotalSettledUSD: number;

  @ApiProperty({
    description: 'Total revenue earned and predicted, per token',
    type: [TokenAmount],
  })
  totalRevenueByToken: TokenAmount[];

  @ApiProperty({
    description: 'Value locked in ongoing deals, per token',
    type: [TokenAmount],
  })
  predictedRevenueByToken: TokenAmount[];

  @ApiProperty({
    description: 'Total amount settled for all deals, per token',
    type: [TokenAmount],
  })
  totalSettledByToken: TokenAmount[];

  @ApiProperty({
    description:
      'Date of last settlement on any deal. Null if no settlements were made.',
    nullable: true,
  })
  lastSettlementAt: Date | null;
}

export class GetPaymentsHistoryRequest extends PoRepHistoryParameters {
  @ApiPropertyOptional({
    description: `Sum net amounts received by providers instead of total 
      settlement amounts including commision and network fees. Default is 
      "true".`,
    required: false,
    type: 'boolean',
  })
  @IsBooleanString()
  @IsOptional()
  netAmounts?: 'true' | 'false';

  @ApiPropertyOptional({
    description: `Optional filter by provider id`,
    required: false,
    type: 'string',
  })
  @IsF0IdInput()
  @IsOptional()
  providerId?: F0IdInput;
}

export class GetDealsValueHistoryRequest extends PoRepHistoryParameters {
  @ApiPropertyOptional({
    description: `Optional filter by provider id`,
    required: false,
    type: 'string',
  })
  @IsF0IdInput()
  @IsOptional()
  providerId?: F0IdInput;
}

// SLI compliance
export type PoRepComplianceState = 'compliant' | 'nonCompliant' | 'unknown';
export type PoRepSLIIndicator = 'retrievability' | 'latency' | 'bandwidth';

export class GetSLIComplianceHistoryRequest extends PoRepHistoryParameters {
  @ApiPropertyOptional({
    description: 'Provider ID to filter by, no filter by default',
    required: false,
    type: 'string',
  })
  @IsOptional()
  @IsF0IdInput()
  providerId?: F0IdInput;

  @ApiPropertyOptional({
    description: 'Deal ID to filter by, no filter by default',
    required: false,
    type: 'string',
  })
  @IsOptional()
  @IsNotEmpty()
  @IsBigIntLike()
  dealId?: string;
}

export class SLIComplianceHistoryResponseValue {
  @ApiProperty({
    description:
      'Number of providers having at least one deal matching given state',
  })
  providersCount: number;

  @ApiProperty({
    description:
      'Percentage of providers having at least one deal matching given state',
  })
  providersPercentage: number;

  @ApiProperty({
    description: 'Number of deals matching given state',
  })
  dealsCount: number;

  @ApiProperty({
    description: 'Percentage of deals matching given state',
  })
  dealsPercentage: number;

  @ApiProperty({
    description: 'Total size of deals matching given state in bytes',
  })
  totalDealsSize: string;

  @ApiProperty({
    description: 'Percentage of deals size matching given state',
  })
  totalDealsSizePercentage: number;
}

export class GetSLIComplianceHistoryResponse {
  @ApiProperty({
    description: 'Window start ISO date (UTC)',
  })
  date: string;

  @ApiProperty({
    description: `Average SLA of deals active in given window, eg. average
      share of URL Finder measurements in which all SLIs required by the deal
      were met. Null when none of the deals was measured in given window.`,
    type: Number,
    nullable: true,
  })
  averageSla: number | null;

  @ApiProperty({
    description: `Count of URL Finder measurements of deals active in given
      window, that average SLA is based on.`,
  })
  measurementsCount: number;

  @ApiProperty({
    description: `Expected count of measurements of deals active in given
      window, assuming one measurement per deal per day. Lower measurements
      count means that some measurements are missing.`,
  })
  expectedMeasurementsCount: number;

  @ApiProperty({
    description: `Values for compliant deals. Compliant deals are those that
      were measured in given window and all SLIs required by the deal were met
      in every measurement.`,
  })
  compliant: SLIComplianceHistoryResponseValue;

  @ApiProperty({
    description: `Values for non-compliant deals. Non-compliant deals are
      those for which any of the SLIs required by the deal was not met in any
      measurement in given window.`,
  })
  nonCompliant: SLIComplianceHistoryResponseValue;

  @ApiProperty({
    description: `Values for unknown state deals. Unknown deals are those for
      which none of the measurements in given window measured all SLIs
      required by the deal.`,
  })
  unknown: SLIComplianceHistoryResponseValue;
}

export class ProviderComplianceStatisticsIndicator {
  @ApiProperty({
    description: `Count of non-compliant deals for which required
      retrievability was not met in any measurement`,
  })
  retrievability: number;

  @ApiProperty({
    description: `Count of non-compliant deals for which required latency was
      not met in any measurement`,
  })
  latency: number;

  @ApiProperty({
    description: `Count of non-compliant deals for which required bandwidth was
      not met in any measurement`,
  })
  bandwidth: number;

  @ApiProperty({
    description: 'Always null, indexing is not measured by URL Finder yet',
    type: Number,
    nullable: true,
  })
  indexing: number | null;
}

export class GetProviderComplianceStatisticsResponse {
  @ApiProperty({
    description: 'Total count of deals made with provider',
  })
  totalDealsCount: number;

  @ApiProperty({
    description: `Count of deals with data onboarded, that did not reach
      ${PoRepDealState.FINALIZED}, ${PoRepDealState.EXPIRED} or
      ${PoRepDealState.EARLY_TERMINATED} state.`,
  })
  activeDealsCount: number;

  @ApiProperty({
    description: `Percentage of active provider deals that are compliant in
      the last 30 days. Null when provider has no active deals.`,
    type: Number,
    nullable: true,
  })
  compliantDealsPercentage: number | null;

  @ApiProperty({
    description: `Count of active provider deals that are compliant in the last
      30 days, see SLI compliance history for state definitions.`,
  })
  compliantDealsCount: number;

  @ApiProperty({
    description: `Count of active provider deals that are non-compliant in the
      last 30 days, see SLI compliance history for state definitions.`,
  })
  nonCompliantDealsCount: number;

  @ApiProperty({
    description: `Count of active provider deals with unknown compliance state
      in the last 30 days, see SLI compliance history for state definitions.`,
  })
  unknownDealsCount: number;

  @ApiProperty({
    description: `Count of active provider deals that are non-compliant in the
      last 30 days, by SLI that was not met. A deal can be counted for more
      than one SLI.`,
  })
  nonCompliantDealsCountByIndicator: ProviderComplianceStatisticsIndicator;

  @ApiProperty({
    description: `Average SLA of active provider deals in the last 30 days, eg.
      average share of URL Finder measurements in which all SLIs required by
      the deal were met. Null when none of the deals was measured.`,
    type: Number,
    nullable: true,
  })
  averageSla: number | null;

  @ApiProperty({
    description: `Count of URL Finder measurements of active provider deals in
      the last 30 days, that average SLA is based on.`,
  })
  measurementsCount: number;

  @ApiProperty({
    description: `Expected count of measurements of active provider deals in
      the last 30 days, assuming one measurement per deal per day. Lower
      measurements count means that some measurements are missing.`,
  })
  expectedMeasurementsCount: number;
}

// Clients
export class GetPoRepClientRequest {
  @ApiProperty({
    description: 'Client (payer wallet) EVM address, case insensitive',
    type: 'string',
  })
  @IsEthereumAddress()
  clientAddress: string;
}

export class GetClientDealsHistoryResponse {
  @ApiProperty({
    description: 'Window start ISO date (UTC)',
  })
  date: string;

  @ApiProperty({
    description: 'Count of deals created by the client in the window',
  })
  dealsCount: number;

  @ApiProperty({
    description:
      'Cumulative count of deals created by the client up to the window end',
  })
  cumulativeDealsCount: number;
}

export class PoRepClientServicesUsed {
  @ApiProperty({
    description: 'Flag telling if client uses FCSS',
  })
  fcss: boolean;

  @ApiProperty({
    description:
      'Flag telling if client uses FWSS. Null until FWSS data is available.',
    type: Boolean,
    nullable: true,
  })
  fwss: boolean | null;
}

export class GetPoRepClientResponse {
  @ApiProperty({
    description: `EVM address of the client. Client is a single payer wallet,
      in PoRep market payment rails are always created with deal client as
      the payer.`,
  })
  clientAddress: string;

  @ApiProperty({
    description: 'Services used by the client',
  })
  servicesUsed: PoRepClientServicesUsed;

  @ApiProperty({
    description: `ISO Datetime of the first client deal reaching
      ${PoRepDealState.ACTIVE} state, eg. payment rail activation. Null when
      none of the client deals was onboarded yet.`,
    type: Date,
    nullable: true,
  })
  @Transform(({ value }) =>
    value !== null ? (value as Date).toISOString() : null,
  )
  firstOnboardedAt: Date | null;

  @ApiProperty({
    description: `Average SLA of client deals active in the last 30 days, eg.
      average share of URL Finder measurements in which all SLIs required by
      the deal were met. Null when none of the deals was measured.`,
    type: Number,
    nullable: true,
  })
  averageSla: number | null;

  @ApiProperty({
    description: `Amount settled on client's PoRep market rails in the last 30
      days, in USD, summed over USD stablecoins only (USDFC, axlUSDC). Includes network fees and operator commission.`,
  })
  stablecoinSpendLast30DaysUSD: number;

  @ApiProperty({
    description:
      'Amount settled on client PoRep market rails in the last 30 days, per token',
    type: [TokenAmount],
  })
  spendLast30DaysByToken: TokenAmount[];

  constructor(client: GetPoRepClientResponse) {
    Object.assign(this, client);
  }
}

export class ClientSlaHistoryEntry {
  @ApiProperty({
    description: 'Window start ISO date (UTC)',
  })
  date: string;

  @ApiProperty({
    description: `Average SLA of client deals active in the window, eg. average
      share of URL Finder measurements in which all SLIs required by the deal
      were met. Null when none of the deals was measured in the window.`,
    type: Number,
    nullable: true,
  })
  averageSla: number | null;

  @ApiProperty({
    description: `Count of client deals with SLA below the target in the
      window. Deals without measurements in the window are not included.`,
  })
  dealsBelowTargetCount: number;

  @ApiProperty({
    description: `Percentage of client deals measured in the window with SLA
      below the target. Null when none of the deals was measured in the
      window.`,
    type: Number,
    nullable: true,
  })
  dealsBelowTargetPercentage: number | null;
}

export class GetClientSlaHistoryResponse {
  @ApiProperty({
    description: 'SLA target that client deals SLA is compared against',
  })
  slaTarget: number;

  @ApiProperty({
    description: 'SLA history entries, one per window',
    type: [ClientSlaHistoryEntry],
  })
  data: ClientSlaHistoryEntry[];
}

export class ClientDealsSlaDeal {
  @ApiProperty({
    description: 'Deal ID',
  })
  dealId: string;

  @ApiProperty({
    description: 'Provider ID',
  })
  providerId: string;

  @ApiProperty({
    description: 'Current deal state',
    enum: PoRepDealState,
    enumName: 'PoRepDealState',
  })
  state: PoRepDealState;

  @ApiProperty({
    description: `Average SLA of the deal in the last 30 days, eg. share of URL
      Finder measurements in which all SLIs required by the deal were met.
      Null when the deal was not active or not measured in the last 30 days.`,
    type: Number,
    nullable: true,
  })
  averageSla: number | null;
}

export class GetClientDealsSlaResponse {
  @ApiProperty({
    description: 'SLA target that client deals SLA is compared against',
  })
  slaTarget: number;

  @ApiProperty({
    description: 'All client deals, latest first',
    type: ClientDealsSlaDeal,
    isArray: true,
  })
  deals: ClientDealsSlaDeal[];
}
