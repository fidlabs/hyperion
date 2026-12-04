import { Cache, CACHE_MANAGER, CacheTTL } from '@nestjs/cache-manager';
import { Controller, Get, Inject, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotImplementedResponse,
  ApiOkResponse,
  ApiOperation,
} from '@nestjs/swagger';
import { EconomicsService } from 'src/service/economics/economics.service';
import { PoRepService } from 'src/service/po-rep/po-rep.service';
import { ControllerBase } from '../base/controller-base';
import {
  EconomicsFeeShareHistoryEntry,
  EconomicsHistoryRequest,
  EconomicsRails,
  EconomicsRailsRequest,
  EconomicsRevenueHistoryEntry,
} from './types.economics';

@Controller('economics')
@CacheTTL(1000 * 60 * 30) // 30 minutes
export class EconomicsController extends ControllerBase {
  constructor(
    @Inject(CACHE_MANAGER) private _cacheManager: Cache,
    private readonly economicsService: EconomicsService,
    private readonly poRepService: PoRepService,
  ) {
    super();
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
    }: EconomicsHistoryRequest,
  ): Promise<EconomicsRevenueHistoryEntry[]> {
    this.validateServiceImplemented(service);

    const fcss = await this.poRepService.getRevenueHistory(
      this.getStatisticsPeriods(period).current.periodStart,
      windowSize,
    );

    return fcss.map((entry) => {
      return {
        date: entry.date,
        revenueUSD: this.fcssOnly(entry.revenueUSD),
      };
    });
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
    }: EconomicsHistoryRequest,
  ): Promise<EconomicsFeeShareHistoryEntry[]> {
    this.validateServiceImplemented(service);

    const fcss = await this.poRepService.getFeeShareHistory(
      this.getStatisticsPeriods(period).current.periodStart,
      windowSize,
    );

    return fcss.map((entry) => {
      return {
        date: entry.date,
        feeShare: this.fcssOnlyWithoutTotal(entry.feeShare),
      };
    });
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
    @Query() { service = 'all', limit, page }: EconomicsRailsRequest,
  ): Promise<EconomicsRails> {
    this.validateServiceImplemented(service);

    return this.economicsService.getRails({
      service: service,
      limit: limit,
      page: page,
    });
  }
}
