import { Cache, CACHE_MANAGER, CacheTTL } from '@nestjs/cache-manager';
import { Controller, Get, Inject, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotImplementedResponse,
  ApiOkResponse,
  ApiOperation,
} from '@nestjs/swagger';
import { orderBy } from 'lodash';
import { PoRepService } from 'src/service/po-rep/po-rep.service';
import {
  ControllerBase,
  StatisticsPeriodBoundaries,
} from '../base/controller-base';
import { GetStorageProvidersStatisticsRequest } from '../base/types.controller-base';
import {
  GetStorageProvidersEarningsAgainstSlaResponse,
  StorageProvidersEarningsAgainstSlaRequest,
  GetStorageProvidersHistoryResponse,
  GetStorageProvidersHistoryRequest,
  StorageProviderEarningsAgainstSla,
  GetStorageProvidersLeaderboardResponse,
  GetStorageProvidersLeaderboardRequest,
  StorageProvidersPeriodStatistics,
  GetStorageProvidersSlaHistoryResponse,
  GetStorageProvidersStatisticsResponse,
} from './types.storage-providers';

@Controller('storage-providers')
@CacheTTL(1000 * 60 * 30) // 30 minutes
export class StorageProvidersController extends ControllerBase {
  constructor(
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    private readonly poRepService: PoRepService,
  ) {
    super();
  }

  @Get('/statistics')
  @ApiOperation({
    summary:
      'Get storage providers statistics for a period, with values of the previous period for comparison',
  })
  @ApiOkResponse({
    type: GetStorageProvidersStatisticsResponse,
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
  ): Promise<GetStorageProvidersStatisticsResponse> {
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
      'Get history of new, total and active storage providers, starting from the period start',
  })
  @ApiOkResponse({
    type: [GetStorageProvidersHistoryResponse],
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
    }: GetStorageProvidersHistoryRequest,
  ): Promise<GetStorageProvidersHistoryResponse[]> {
    this.validateServiceImplemented(service);

    const fcss = await this.poRepService.getProvidersHistory(
      this.getStatisticsPeriods(period).current.start,
      windowSize,
    );

    return fcss.map((entry) => {
      return {
        date: entry.date,
        newProvidersCount: this.fcssOnly(entry.newProvidersCount),
        totalProvidersCount: this.fcssOnly(entry.totalProvidersCount),
        activeProvidersCount: this.fcssOnly(entry.activeProvidersCount),
      };
    });
  }

  @Get('/sla-history')
  @ApiOperation({
    summary:
      'Get history of average SLA and share of providers below the SLA target, starting from the period start',
  })
  @ApiOkResponse({
    type: GetStorageProvidersSlaHistoryResponse,
  })
  @ApiBadRequestResponse({
    description: 'Query parameters validation error',
  })
  @ApiNotImplementedResponse({
    description: 'SLA history for FWSS is not implemented yet',
  })
  public async getSlaHistory(
    @Query()
    {
      period = '30d',
      service = 'all',
      windowSize = 'day',
    }: GetStorageProvidersHistoryRequest,
  ): Promise<GetStorageProvidersSlaHistoryResponse> {
    this.validateServiceImplemented(service);

    const fcss = await this.poRepService.getProvidersSlaHistory(
      this.getStatisticsPeriods(period).current.start,
      windowSize,
    );

    return {
      slaTarget: this.fcssOnlyWithoutTotal(fcss.slaTarget),
      data: fcss.data.map((entry) => {
        return {
          date: entry.date,
          averageSla: this.fcssOnly(entry.averageSla),
          providersBelowTargetCount: this.fcssOnlyWithoutTotal(
            entry.providersBelowTargetCount,
          ),
          providersBelowTargetPercentage: this.fcssOnlyWithoutTotal(
            entry.providersBelowTargetPercentage,
          ),
        };
      }),
    };
  }

  @Get('/earnings-against-sla')
  @ApiOperation({
    summary:
      'Get earnings and average SLA of each storage provider in the last 30 days',
  })
  @ApiOkResponse({
    type: GetStorageProvidersEarningsAgainstSlaResponse,
  })
  @ApiBadRequestResponse({
    description: 'Query parameters validation error',
  })
  @ApiNotImplementedResponse({
    description: 'Earnings against SLA for FWSS are not implemented yet',
  })
  public async getEarningsAgainstSla(
    @Query() { service = 'all' }: StorageProvidersEarningsAgainstSlaRequest,
  ): Promise<GetStorageProvidersEarningsAgainstSlaResponse> {
    this.validateServiceImplemented(service);

    const currentPeriod = this.getStatisticsPeriods('30d').current;
    const fcss =
      await this.poRepService.getProvidersEarningsAgainstSla(currentPeriod);

    return {
      periodStart: currentPeriod.start.toJSDate(),
      periodEnd: currentPeriod.end.toJSDate(),
      slaTarget: this.fcssOnlyWithoutTotal(fcss.slaTarget),
      providers: fcss.providers.map((provider) => {
        return {
          ...provider,
          service: 'fcss',
        };
      }),
    };
  }

  @Get('/leaderboard')
  @ApiOperation({
    summary:
      'Get storage providers ranked by earnings, average SLA or onboarded datasets in the last 30 days',
  })
  @ApiOkResponse({
    type: GetStorageProvidersLeaderboardResponse,
  })
  @ApiBadRequestResponse({
    description: 'Query parameters validation error',
  })
  @ApiNotImplementedResponse({
    description: 'Leaderboard for FWSS is not implemented yet',
  })
  public async getLeaderboard(
    @Query()
    {
      service = 'all',
      sortBy = 'earnings',
      limit,
    }: GetStorageProvidersLeaderboardRequest,
  ): Promise<GetStorageProvidersLeaderboardResponse> {
    const { providers, ...rest } = await this.getEarningsAgainstSla({
      service,
    });
    const sortValues: Record<
      GetStorageProvidersLeaderboardResponse['sortBy'],
      (provider: StorageProviderEarningsAgainstSla) => number
    > = {
      earnings: (provider) => provider.stablecoinEarningsUSD,
      sla: (provider) => provider.averageSla ?? -1,
      datasets: (provider) => provider.onboardedDatasetsCount,
    };
    const rankedProviders = orderBy(
      providers,
      [sortValues[sortBy], sortValues.earnings, 'providerId'],
      ['desc', 'desc', 'asc'],
    );

    return {
      ...rest,
      sortBy: sortBy,
      providers: rankedProviders
        .slice(0, limit)
        .map((provider, index) => ({ ...provider, rank: index + 1 })),
    };
  }

  private async getPeriodStatistics(
    period: StatisticsPeriodBoundaries,
  ): Promise<StorageProvidersPeriodStatistics> {
    const fcss = await this.poRepService.getProvidersStatistics(period);

    return {
      periodStart: period.start !== null ? period.start.toJSDate() : null,
      periodEnd: period.end.toJSDate(),
      totalProvidersCount: this.fcssOnly(fcss.totalProvidersCount),
      activeProvidersCount: this.fcssOnly(fcss.activeProvidersCount),
      stablecoinEarningsUSD: this.fcssOnly(fcss.stablecoinEarningsUSD),
      earningsByToken: {
        total: fcss.earningsByToken,
        fcss: fcss.earningsByToken,
        fwss: null,
      },
      averageSla: this.fcssOnly(fcss.averageSla),
    };
  }
}
