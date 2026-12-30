import { Cache, CACHE_MANAGER, CacheTTL } from '@nestjs/cache-manager';
import { Controller, Get, Inject, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotImplementedResponse,
  ApiOkResponse,
  ApiOperation,
} from '@nestjs/swagger';
import { EconomicsService } from 'src/service/economics/economics.service';
import { getAddress } from 'viem';
import {
  ControllerBase,
  StatisticsPeriodBoundaries,
} from '../base/controller-base';
import { GetStorageProvidersStatisticsRequest } from '../base/types.controller-base';
import {
  EconomicsFeeShareHistoryEntry,
  EconomicsFeeShareHistoryRequest,
  EconomicsHistoryRequest,
  EconomicsPeriodStatistics,
  EconomicsRails,
  EconomicsRailsRequest,
  EconomicsRevenueHistoryEntry,
  EconomicsToken,
  GetEconomicsStatisticsResponse,
  GetVolumeHistoryRequest,
  GetVolumeHistoryResponse,
} from './types.economics';

@Controller('economics')
@CacheTTL(1000 * 60 * 30) // 30 minutes
export class EconomicsController extends ControllerBase {
  constructor(
    @Inject(CACHE_MANAGER) private _cacheManager: Cache,
    private readonly economicsService: EconomicsService,
  ) {
    super();
  }

  @Get('/statistics')
  @ApiOperation({
    summary:
      'Get economics statistics for a period, with values of the previous period for comparison',
  })
  @ApiOkResponse({
    type: GetEconomicsStatisticsResponse,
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
  ): Promise<GetEconomicsStatisticsResponse> {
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

  @Get('/revenue-history')
  @ApiOperation({
    summary:
      'Get history of revenue settled on Filecoin Pay rails, starting from the period start',
  })
  @ApiOkResponse({
    type: [EconomicsRevenueHistoryEntry],
  })
  @ApiBadRequestResponse({
    description: 'Query parameters validation error',
  })
  @ApiNotImplementedResponse({
    description: 'History for FWSS is not implemented yet',
  })
  public async getRevenueHistory(
    @Query()
    {
      period = '30d',
      service = 'all',
      windowSize = 'month',
      token,
    }: EconomicsHistoryRequest,
  ): Promise<EconomicsRevenueHistoryEntry[]> {
    this.validateServiceImplemented(service);

    return this.economicsService.getRevenueHistory(
      getAddress(token),
      service,
      this.getStatisticsPeriods(period).current.start,
      windowSize,
    );
  }

  @Get('/volume-history')
  @ApiOperation({
    summary:
      'Get history of USD stablecoin volume settled on Filecoin Pay rails, starting from the period start',
  })
  @ApiOkResponse({
    type: [GetVolumeHistoryResponse],
  })
  @ApiBadRequestResponse({
    description: 'Query parameters validation error',
  })
  @ApiNotImplementedResponse({
    description: 'History for FWSS is not implemented yet',
  })
  public async getVolumeHistory(
    @Query()
    {
      period = '30d',
      service = 'all',
      windowSize = 'month',
    }: GetVolumeHistoryRequest,
  ): Promise<GetVolumeHistoryResponse[]> {
    this.validateServiceImplemented(service);

    return this.economicsService.getVolumeHistory(
      service,
      this.getStatisticsPeriods(period).current.start,
      windowSize,
    );
  }

  @Get('/fee-share-history')
  @ApiOperation({
    summary:
      'Get history of fee share of settlements on Filecoin Pay rails, starting from the period start',
  })
  @ApiOkResponse({
    type: [EconomicsFeeShareHistoryEntry],
  })
  @ApiBadRequestResponse({
    description: 'Query parameters validation error',
  })
  @ApiNotImplementedResponse({
    description: 'History for FWSS is not implemented yet',
  })
  public async getFeeShareHistory(
    @Query()
    {
      period = '30d',
      service = 'all',
      windowSize = 'month',
      token,
    }: EconomicsFeeShareHistoryRequest,
  ): Promise<EconomicsFeeShareHistoryEntry[]> {
    this.validateServiceImplemented(service);

    return this.economicsService.getFeeShareHistory(
      token ? getAddress(token) : undefined,
      service,
      this.getStatisticsPeriods(period).current.start,
      windowSize,
    );
  }

  @Get('/rails')
  @ApiOperation({
    summary:
      'Get list of latest Filecoin Pay rails with predicted revenue and settlements',
  })
  @ApiOkResponse({
    type: EconomicsRails,
  })
  @ApiBadRequestResponse({
    description: 'Query parameters validation error',
  })
  @ApiNotImplementedResponse({
    description: 'List for FWSS is not implemented yet',
  })
  public async getRails(
    @Query() { service = 'all', token, limit, page }: EconomicsRailsRequest,
  ): Promise<EconomicsRails> {
    this.validateServiceImplemented(service);

    return this.economicsService.getRails({
      service: service,
      tokenAddress: token !== undefined ? getAddress(token) : undefined,
      limit: limit,
      page: page,
    });
  }

  @Get('/tokens')
  @ApiOperation({
    summary: 'Get list of tokens used by Filecoin Pay rails',
  })
  @ApiOkResponse({
    type: [EconomicsToken],
  })
  public async getTokens(): Promise<EconomicsToken[]> {
    return this.economicsService.getTokens();
  }

  private async getPeriodStatistics(
    period: StatisticsPeriodBoundaries,
  ): Promise<EconomicsPeriodStatistics> {
    const statistics = await this.economicsService.getStatistics(period);

    return {
      periodStart: period.start !== null ? period.start.toJSDate() : null,
      periodEnd: period.end.toJSDate(),
      ...statistics,
    };
  }
}
