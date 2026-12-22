import { Cache, CACHE_MANAGER, CacheTTL } from '@nestjs/cache-manager';
import { ClientsService } from 'src/service/clients/clients.service';
import { PoRepService } from 'src/service/po-rep/po-rep.service';
import { GetStorageProvidersStatisticsRequest } from '../base/types.controller-base';
import { GetPoRepClientRequest } from 'src/service/po-rep/types.po-rep';

import {
  ClassSerializerInterceptor,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Query,
  UseInterceptors,
} from '@nestjs/common';

import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiNotImplementedResponse,
  ApiOkResponse,
  ApiOperation,
} from '@nestjs/swagger';

import {
  ControllerBase,
  StatisticsPeriodBoundaries,
} from '../base/controller-base';

import {
  ClientDatasetsHistoryEntry,
  ClientDetails,
  ClientsHistoryEntry,
  ClientsHistoryRequest,
  ClientsList,
  ClientsListRequest,
  ClientsPeriodStatistics,
  ClientsReturningHistoryEntry,
  ClientsRevenueConcentrationHistoryEntry,
  ClientsStatistics,
} from './types.clients';

@Controller('clients')
@CacheTTL(1000 * 60 * 30) // 30 minutes
export class ClientsController extends ControllerBase {
  constructor(
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    private readonly clientsService: ClientsService,
    private readonly poRepService: PoRepService,
  ) {
    super();
  }

  @Get()
  @ApiOperation({
    summary:
      'Get list of clients (payer wallets) with datasets count and Filecoin Pay wallet status',
  })
  @ApiOkResponse({
    type: ClientsList,
  })
  @ApiBadRequestResponse({
    description: 'Query parameters validation error',
  })
  @ApiNotImplementedResponse({
    description: 'List for FWSS is not implemented yet',
  })
  public async getClients(
    @Query() { service = 'all', limit, page }: ClientsListRequest,
  ): Promise<ClientsList> {
    this.validateServiceImplemented(service);

    return this.clientsService.getClients({
      service: service,
      limit: limit,
      page: page,
    });
  }

  @Get('/statistics')
  @ApiOperation({
    summary:
      'Get clients statistics for a period, with values of the previous period for comparison',
  })
  @ApiOkResponse({
    type: ClientsStatistics,
  })
  @ApiBadRequestResponse({
    description: 'Query parameters validation error',
  })
  @ApiNotImplementedResponse({
    description: 'Statistics for FWSS are not implemented yet',
  })
  public async getStatistics(
    @Query()
    { period = '30d', service = 'all' }: GetStorageProvidersStatisticsRequest,
  ): Promise<ClientsStatistics> {
    this.validateServiceImplemented(service);

    const periods = this.getStatisticsPeriods(period);
    const [current, previous] = await Promise.all([
      this.getPeriodStatistics(periods.current),
      periods.previous !== null
        ? this.getPeriodStatistics(periods.previous)
        : null,
    ]);

    return {
      period: period,
      service: service,
      current: current,
      previous: previous,
    };
  }

  @Get('/history')
  @ApiOperation({
    summary:
      'Get history of new, total and active clients and datasets, starting from the period start',
  })
  @ApiOkResponse({
    type: [ClientsHistoryEntry],
  })
  @ApiBadRequestResponse({
    description: 'Query parameters validation error',
  })
  @ApiNotImplementedResponse({
    description: 'History for FWSS is not implemented yet',
  })
  public async getHistory(
    @Query()
    {
      period = '30d',
      service = 'all',
      windowSize = 'day',
    }: ClientsHistoryRequest,
  ): Promise<ClientsHistoryEntry[]> {
    this.validateServiceImplemented(service);

    const fcss = await this.poRepService.getClientsHistory(
      this.getStatisticsPeriods(period).current.start,
      windowSize,
    );

    return fcss.map((entry) => {
      return {
        date: entry.date,
        newClientsCount: this.fcssOnly(entry.newClientsCount),
        totalClientsCount: this.fcssOnly(entry.totalClientsCount),
        activeClientsCount: this.fcssOnly(entry.activeClientsCount),
        newDatasetsCount: this.fcssOnly(entry.newDatasetsCount),
        totalDatasetsCount: this.fcssOnly(entry.totalDatasetsCount),
        averageDatasetsPerClient: this.fcssOnly(entry.averageDatasetsPerClient),
      };
    });
  }

  @Get('/returning-history')
  @ApiOperation({
    summary:
      'Get monthly history of returning clients by action (onboarded new datasets or extended deals), starting from the period start',
  })
  @ApiOkResponse({
    type: [ClientsReturningHistoryEntry],
  })
  @ApiBadRequestResponse({
    description: 'Query parameters validation error',
  })
  @ApiNotImplementedResponse({
    description: 'History for FWSS is not implemented yet',
  })
  public async getReturningHistory(
    @Query()
    { period = '30d', service = 'all' }: GetStorageProvidersStatisticsRequest,
  ): Promise<ClientsReturningHistoryEntry[]> {
    this.validateServiceImplemented(service);

    const fcss = await this.poRepService.getReturningClientsHistory(
      this.getStatisticsPeriods(period).current.start,
      'month',
    );

    return fcss.map((entry) => {
      return {
        date: entry.date,
        returningClientsCount: this.fcssOnly(entry.returningClientsCount),
        onboardedNewDatasetsClientsCount: this.fcssOnly(
          entry.onboardedNewDatasetsClientsCount,
        ),
        extendedDealsClientsCount: this.fcssOnly(
          entry.extendedDealsClientsCount,
        ),
      };
    });
  }

  @Get('/revenue-concentration-history')
  @ApiOperation({
    summary:
      'Get history of share of revenue paid by the 10 largest clients, starting from the period start',
  })
  @ApiOkResponse({
    type: [ClientsRevenueConcentrationHistoryEntry],
  })
  @ApiBadRequestResponse({
    description: 'Query parameters validation error',
  })
  @ApiNotImplementedResponse({
    description: 'History for FWSS is not implemented yet',
  })
  public async getRevenueConcentrationHistory(
    @Query()
    {
      period = '30d',
      service = 'all',
      windowSize = 'month',
    }: ClientsHistoryRequest,
  ): Promise<ClientsRevenueConcentrationHistoryEntry[]> {
    this.validateServiceImplemented(service);

    const fcss = await this.poRepService.getClientsRevenueConcentrationHistory(
      this.getStatisticsPeriods(period).current.start,
      windowSize,
    );

    return fcss.map((entry) => {
      return {
        date: entry.date,
        topClientsRevenueShare: this.fcssOnly(entry.topClientsRevenueShare),
      };
    });
  }

  @Get('/:clientAddress')
  @UseInterceptors(ClassSerializerInterceptor)
  @ApiOperation({
    summary:
      'Get aggregates of a single client (payer wallet) and services used by it',
  })
  @ApiOkResponse({
    type: ClientDetails,
  })
  @ApiBadRequestResponse({
    description: 'Invalid client address',
  })
  @ApiNotFoundResponse({
    description: 'Client does not exist',
  })
  public async getClient(
    @Param() query: GetPoRepClientRequest,
  ): Promise<ClientDetails> {
    const [client, clientEntry] = await Promise.all([
      this.poRepService.getClient(query.clientAddress),
      this.clientsService.getClient(query.clientAddress),
    ]);

    if (!client || !clientEntry) {
      throw new NotFoundException(
        `Client with address "${query.clientAddress}" does not exist`,
      );
    }

    return new ClientDetails({
      ...client,
      datasetsCount: clientEntry.datasetsCount,
      walletStatus: clientEntry.walletStatus,
    });
  }

  @Get('/:clientAddress/datasets-history')
  @ApiOperation({
    summary:
      'Get the history of datasets onboarded by a single client (payer wallet), starting from the period start',
  })
  @ApiOkResponse({
    type: [ClientDatasetsHistoryEntry],
  })
  @ApiBadRequestResponse({
    description: 'Invalid client address or query parameters',
  })
  @ApiNotFoundResponse({
    description: 'Client does not exist',
  })
  @ApiNotImplementedResponse({
    description: 'History for FWSS is not implemented yet',
  })
  public async getClientDatasetsHistory(
    @Param() query: GetPoRepClientRequest,
    @Query()
    {
      period = '30d',
      service = 'all',
      windowSize = 'day',
    }: ClientsHistoryRequest,
  ): Promise<ClientDatasetsHistoryEntry[]> {
    this.validateServiceImplemented(service);

    const fcss = await this.poRepService.getClientDatasetsHistory(
      query.clientAddress,
      this.getStatisticsPeriods(period).current.start,
      windowSize,
    );

    if (!fcss) {
      throw new NotFoundException(
        `Client with address "${query.clientAddress}" does not exist`,
      );
    }

    return fcss.map((entry) => {
      return {
        date: entry.date,
        datasetsCount: this.fcssOnly(entry.datasetsCount),
        cumulativeDatasetsCount: this.fcssOnly(entry.cumulativeDatasetsCount),
      };
    });
  }

  private async getPeriodStatistics(
    period: StatisticsPeriodBoundaries,
  ): Promise<ClientsPeriodStatistics> {
    const fcss = await this.poRepService.getClientsStatistics(period);

    return {
      periodStart: period.start !== null ? period.start.toJSDate() : null,
      periodEnd: period.end.toJSDate(),
      totalClientsCount: this.fcssOnly(fcss.totalClientsCount),
      totalDatasetsCount: this.fcssOnly(fcss.totalDatasetsCount),
      averageDatasetsPerClient: this.fcssOnly(fcss.averageDatasetsPerClient),
      returningClientsCount: this.fcssOnly(fcss.returningClientsCount),
      activeClientsCount: this.fcssOnly(fcss.activeClientsCount),
      fundedWalletsCount: this.fcssOnly(fcss.fundedWalletsCount),
      fundedWalletsPercentage: this.fcssOnly(fcss.fundedWalletsPercentage),
    };
  }
}
