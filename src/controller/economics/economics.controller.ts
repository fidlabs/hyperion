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
import { ControllerBase } from '../base/controller-base';
import {
  EconomicsFeeShareHistoryEntry,
  EconomicsHistoryRequest,
  EconomicsRails,
  EconomicsRailsRequest,
  EconomicsRevenueHistoryEntry,
  EconomicsToken,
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
    }: EconomicsHistoryRequest,
  ): Promise<EconomicsFeeShareHistoryEntry[]> {
    this.validateServiceImplemented(service);

    return this.economicsService.getFeeShareHistory(
      getAddress(token),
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
}
