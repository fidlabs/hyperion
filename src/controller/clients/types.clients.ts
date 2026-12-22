import { ApiProperty, IntersectionType, PickType } from '@nestjs/swagger';
import {
  GetPoRepClientResponse,
  PaginationMetadata,
  PaginationParameters,
  PoRepClientWalletStatus,
  PoRepHistoryParameters,
} from 'src/service/po-rep/types.po-rep';
import {
  StatisticsPeriod,
  statisticsPeriods,
  ServiceType,
  serviceTypes,
  ServiceTypeValue,
  GetStorageProvidersStatisticsRequest,
} from '../base/types.controller-base';

export class ClientsReturningHistoryEntry {
  @ApiProperty({
    description: 'Month start ISO date (UTC)',
  })
  date: string;

  @ApiProperty({
    description: `Count of clients that had a deal before the month and created
      a new deal in the month`,
  })
  returningClientsCount: ServiceTypeValue;

  @ApiProperty({
    description: `Count of returning clients that onboarded a new dataset in the
      month. Dataset is a unique pair of client and deal manifest hash.`,
  })
  onboardedNewDatasetsClientsCount: ServiceTypeValue;

  @ApiProperty({
    description: `Count of returning clients that only extended deals in the
      month, i.e. created deals for datasets they already had`,
  })
  extendedDealsClientsCount: ServiceTypeValue;
}

export class ClientsHistoryRequest extends IntersectionType(
  GetStorageProvidersStatisticsRequest,
  PoRepHistoryParameters,
) {}

export class ClientsHistoryEntry {
  @ApiProperty({
    description: 'Window start ISO date (UTC)',
  })
  date: string;

  @ApiProperty({
    description: `Count of clients that made their first deal in the window.
      Client is a single payer wallet.`,
  })
  newClientsCount: ServiceTypeValue;

  @ApiProperty({
    description: 'Count of clients with at least one deal up to the window end',
  })
  totalClientsCount: ServiceTypeValue;

  @ApiProperty({
    description: `Count of clients with at least one deal active in the
      window. Deal is active from reaching ACTIVE state until reaching
      FINALIZED, EXPIRED or EARLY_TERMINATED state.`,
  })
  activeClientsCount: ServiceTypeValue;

  @ApiProperty({
    description: `Count of datasets first proposed in the window. Dataset is a
      unique pair of client and deal manifest hash, deals in any state are
      counted.`,
  })
  newDatasetsCount: ServiceTypeValue;

  @ApiProperty({
    description: 'Count of datasets proposed up to the window end',
  })
  totalDatasetsCount: ServiceTypeValue;

  @ApiProperty({
    description: `Average count of datasets per client up to the window end.
      Dataset is a unique pair of client and deal manifest hash, deals in any
      state are counted. Null when there are no clients yet.`,
  })
  averageDatasetsPerClient: ServiceTypeValue;
}

export class ClientDatasetsHistoryEntry {
  @ApiProperty({
    description: 'Window start ISO date (UTC)',
  })
  date: string;

  @ApiProperty({
    description: `Count of datasets onboarded by the client in the window, eg.
      datasets with their first deal created in the window. Dataset is a
      unique pair of client and deal manifest hash.`,
  })
  datasetsCount: ServiceTypeValue;

  @ApiProperty({
    description: `Cumulative count of client datasets up to the window end,
      deals in any state are counted`,
  })
  cumulativeDatasetsCount: ServiceTypeValue;
}

export class ClientsRevenueConcentrationHistoryEntry {
  @ApiProperty({
    description: 'Window start ISO date (UTC)',
  })
  date: string;

  @ApiProperty({
    description: `Share of revenue paid by the 10 largest clients, out of all
      revenue paid up to the window end. Revenue is the amount settled on
      Filecoin Pay rails of client deals. Null when there is no revenue yet.`,
  })
  topClientsRevenueShare: ServiceTypeValue;
}

export class ClientsListRequest extends IntersectionType(
  PickType(GetStorageProvidersStatisticsRequest, ['service']),
  PaginationParameters,
) {}

export class ClientsListEntry {
  @ApiProperty({
    description: 'Client (payer wallet) EVM address',
  })
  clientAddress: string;

  @ApiProperty({
    description: `Count of client datasets. Dataset is a unique pair of client
      and deal manifest hash, deals in any state are counted.`,
  })
  datasetsCount: ServiceTypeValue;

  @ApiProperty({
    description: `Status of client Filecoin Pay account. Not set up when it has
      no funds and no lockup rate, empty when it has no available funds, low
      balance when available funds cover lockups for less than 30 days.`,
    enum: ['funded', 'low_balance', 'empty', 'not_set_up'],
  })
  walletStatus: PoRepClientWalletStatus;
}

export class ClientsList {
  @ApiProperty({
    description: 'Clients sorted by datasets count, descending',
    type: [ClientsListEntry],
  })
  data: ClientsListEntry[];

  @ApiProperty({
    description: 'Pagination metadata',
    type: PaginationMetadata,
  })
  pagination: PaginationMetadata;
}

export class ClientsPeriodStatistics {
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
    description: `Count of clients with at least one deal up to period end.
      Client is a single payer wallet.`,
  })
  totalClientsCount: ServiceTypeValue;

  @ApiProperty({
    description: `Count of datasets up to period end. Dataset is a unique pair
      of client and deal manifest hash, deals in any state are counted.`,
  })
  totalDatasetsCount: ServiceTypeValue;

  @ApiProperty({
    description: `Average count of datasets per client up to period end. Dataset
      is a unique pair of client and deal manifest hash. Null when there are no
      clients yet.`,
  })
  averageDatasetsPerClient: ServiceTypeValue;

  @ApiProperty({
    description: `Count of clients that had a deal before the period and created
      a new deal in the period, either for a new dataset or extending a dataset
      they already had. For "all" period, count of clients that created more
      than one deal.`,
  })
  returningClientsCount: ServiceTypeValue;

  @ApiProperty({
    description: `Count of clients with at least one deal active in the
      period. Deal is active from reaching ACTIVE state until reaching
      FINALIZED, EXPIRED or EARLY_TERMINATED state.`,
  })
  activeClientsCount: ServiceTypeValue;

  @ApiProperty({
    description: `Count of clients with a positive Filecoin Pay account balance
      at period end`,
  })
  fundedWalletsCount: ServiceTypeValue;

  @ApiProperty({
    description: `Share of clients with a positive Filecoin Pay account balance
      at period end. Null when there are no clients yet.`,
  })
  fundedWalletsPercentage: ServiceTypeValue;
}

export class ClientsStatistics {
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
  current: ClientsPeriodStatistics;

  @ApiProperty({
    description:
      'Statistics for the previous period of the same length, null for "all" period',
    type: ClientsPeriodStatistics,
    nullable: true,
  })
  previous: ClientsPeriodStatistics | null;
}

export class ClientDetails extends GetPoRepClientResponse {
  @ApiProperty({
    description: `Count of client datasets. Dataset is a unique pair of client
      and deal manifest hash, deals in any state are counted.`,
  })
  datasetsCount: ServiceTypeValue;

  @ApiProperty({
    description: `Status of client Filecoin Pay account. Not set up when it has
      no funds and no lockup rate, empty when it has no available funds, low
      balance when available funds cover lockups for less than 30 days.`,
    enum: ['funded', 'low_balance', 'empty', 'not_set_up'],
  })
  walletStatus: PoRepClientWalletStatus;

  constructor(client: ClientDetails) {
    super(client);
    this.datasetsCount = client.datasetsCount;
    this.walletStatus = client.walletStatus;
  }
}
