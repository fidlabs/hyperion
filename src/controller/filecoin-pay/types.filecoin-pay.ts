import {
  ApiProperty,
  ApiPropertyOptional,
  IntersectionType,
} from '@nestjs/swagger';
import { PoRepHistoryParameters } from 'src/service/po-rep/types.po-rep';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional } from 'class-validator';
import {
  PaginationInfoResponse,
  PaginationInfoRequest,
  GetStorageProvidersStatisticsRequest,
  ServiceType,
  serviceTypes,
  ServiceTypeValue,
  StatisticsPeriod,
  statisticsPeriods,
} from '../base/types.controller-base';

export const RAIL_SERVICES = ['fcss', 'fwss', 'other'] as const;

export type RailService = (typeof RAIL_SERVICES)[number];

export class GetFilecoinPayRailsRequest extends PaginationInfoRequest {
  @ApiPropertyOptional({
    description: `Services to filter rails by, comma separated or repeated,
      e.g. "fcss,fwss". All rails are returned by default. "fwss" matches no
      rails until FWSS data is available.`,
    enum: RAIL_SERVICES,
    enumName: 'RailService',
    isArray: true,
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.split(',') : value,
  )
  @IsIn(RAIL_SERVICES, { each: true })
  service?: RailService[];
}

class ERC20TokenInfo {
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

export class GetFilecoinPayRailResponse {
  @ApiProperty({
    description: 'ID of the payment rail',
  })
  railId: string;

  @ApiProperty({
    description: `Service the rail is used by: "fcss" for PoRep market deal
      rails, "other" for the rest. "fwss" is not implemented yet.`,
    enum: RAIL_SERVICES,
    enumName: 'RailService',
  })
  service: RailService;

  @ApiProperty({
    description: 'Info about token used for payments',
  })
  token: ERC20TokenInfo;

  @ApiProperty({
    description: 'Payer address',
  })
  from: string;

  @ApiProperty({
    description: 'Payee address',
  })
  to: string;

  @ApiProperty({
    description: 'Operator address',
  })
  operator: string;

  @ApiProperty({
    description: 'Validator address',
  })
  validator: string;

  @ApiProperty({
    description: 'Current payment rate per epoch',
  })
  paymentRate: string;

  @ApiProperty({
    description: 'Lockup period in epochs',
  })
  lockupPeriod: string;

  @ApiProperty({
    description: 'Fixed lockup amount',
  })
  lockupFixed: string;

  @ApiProperty({
    description: 'Epoch up to which the rail has been settled',
  })
  settledUpTo: string;

  @ApiProperty({
    description:
      'Epoch at which a terminated rail can no longer be settled, zero value means rail has not been terminated',
  })
  endEpoch: string;

  @ApiProperty({
    description:
      "Operator's commission rate in basis points (0 = 0%, 10000 = 100%)",
  })
  commissionRateBps: number;

  @ApiProperty({
    description: "Address that receives operator's commission",
  })
  serviceFeeRecipient: string;

  @ApiProperty({
    description: 'Whether or not the rail has been finalized',
  })
  finalized: boolean;

  @ApiProperty({
    description: 'Block height at which rail has been created',
  })
  createdAtBlock: string;
}

export class FilecoinPayPayment {
  @ApiProperty({
    description: 'Unique payment ID',
  })
  id: string;

  @ApiProperty({
    description: 'Payment rail id',
  })
  railId: string;

  @ApiProperty({
    description: 'Info about token used for payment',
  })
  token: ERC20TokenInfo;

  @ApiProperty({
    description: 'Total amount paid including fees',
  })
  totalAmount: string;

  @ApiProperty({
    description: 'Net amount credited to payee after fees',
  })
  netPayeeAmount: string;

  @ApiProperty({
    description: 'Commission credited to operator',
  })
  operatorCommission: string;

  @ApiProperty({
    description: 'Network fee',
  })
  networkFee: string;

  @ApiProperty({
    description:
      'Flag telling if payment was one time or due to rail settlement',
  })
  oneTime: boolean;

  @ApiProperty({
    description: 'Block at which payment was registered',
  })
  createdAtBlock: string;
}

export class GetFilecoinPayRailsResponse extends PaginationInfoResponse {
  @ApiProperty({
    description: 'List of FilecoinPay payment rails',
    type: GetFilecoinPayRailResponse,
    isArray: true,
  })
  data: GetFilecoinPayRailResponse[];
}

export class GetFilecoinPayRailPaymentsResponse extends PaginationInfoResponse {
  @ApiProperty({
    description: 'List of payments registered for given payment rail',
    type: FilecoinPayPayment,
    isArray: true,
  })
  data: FilecoinPayPayment[];
}

export class TransactionsCountStatistics extends ServiceTypeValue {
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
}

export class GetTransactionsCountResponse {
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
  current: TransactionsCountStatistics;

  @ApiProperty({
    description:
      'Statistics for the previous period of the same length, null for "all" period',
    type: TransactionsCountStatistics,
    nullable: true,
  })
  previous: TransactionsCountStatistics | null;
}

export class GetTransactionsHistoryRequest extends IntersectionType(
  GetStorageProvidersStatisticsRequest,
  PoRepHistoryParameters,
) {}

export class GetTransactionsHistoryResponse {
  @ApiProperty({
    description: 'Window start ISO date (UTC)',
  })
  date: string;

  @ApiProperty({
    description: `Number of Filecoin Pay payment events (settlements and
      one-time payments) in the window, for each service`,
  })
  transactionsCount: ServiceTypeValue;

  @ApiProperty({
    description: `Cumulative number of Filecoin Pay payment events (settlements
      and one-time payments) up to the window end, for each service`,
  })
  cumulativeTransactionsCount: ServiceTypeValue;
}
