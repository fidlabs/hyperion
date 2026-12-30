import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { DateTime } from 'luxon';
import { StatisticsPeriodBoundaries } from 'src/controller/base/controller-base';
import { InjectQueryBuilder, QueryBuilder } from 'src/db';
import { createPoRepDealsQuery } from 'src/db/queries/po-rep-deals.query';
import { FilecoinPublicClient, RECENT_NODE_CLIENT } from 'src/filecoin-indexer';
import { filecoinBlockHeightToDate, stringToNumber } from 'src/utils/utils';
import { filecoinCalibration } from 'viem/chains';
import { ERC20TokenInfoService } from '../erc20-token-info/erc20-token-info.service';
import { PoRepService } from '../po-rep/po-rep.service';
import { DealRailState, PoRepHistoryParameters } from '../po-rep/types.po-rep';

import {
  EconomicsServiceFeeShareHistoryEntry,
  EconomicsServiceRails,
  EconomicsServiceRailsParameters,
  EconomicsServiceRevenueHistoryEntry,
  EconomicsServiceStatistics,
  EconomicsServiceToken,
  EconomicsServiceType,
  EconomicsServiceVolumeHistoryEntry,
} from './types.economics';

@Injectable()
export class EconomicsService {
  constructor(
    @InjectQueryBuilder() private readonly queryBuilder: QueryBuilder,
    @Inject(RECENT_NODE_CLIENT)
    private readonly recentNodeClient: FilecoinPublicClient,
    private readonly poRepService: PoRepService,
    private readonly tokenInfoService: ERC20TokenInfoService,
  ) {}

  public async getStatistics(
    period: StatisticsPeriodBoundaries,
  ): Promise<EconomicsServiceStatistics> {
    const fcss = await this.poRepService.getEconomicsStatistics(period);

    return {
      totalRailsCount: {
        total: fcss.totalRailsCount,
        fcss: fcss.totalRailsCount,
        fwss: null,
      },
      activeRailsCount: {
        total: fcss.activeRailsCount,
        fcss: fcss.activeRailsCount,
        fwss: null,
      },
      stablecoinTotalRevenueUSD: {
        total: fcss.stablecoinTotalRevenueUSD,
        fcss: fcss.stablecoinTotalRevenueUSD,
        fwss: null,
      },
      totalRevenueByToken: {
        total: fcss.totalRevenueByToken,
        fcss: fcss.totalRevenueByToken,
        fwss: null,
      },
      stablecoinPredictedRevenueUSD: {
        total: fcss.stablecoinPredictedRevenueUSD,
        fcss: fcss.stablecoinPredictedRevenueUSD,
        fwss: null,
      },
      predictedRevenueByToken: {
        total: fcss.predictedRevenueByToken,
        fcss: fcss.predictedRevenueByToken,
        fwss: null,
      },
      stablecoinTotalSettledUSD: {
        total: fcss.stablecoinTotalSettledUSD,
        fcss: fcss.stablecoinTotalSettledUSD,
        fwss: null,
      },
      totalSettledByToken: {
        total: fcss.totalSettledByToken,
        fcss: fcss.totalSettledByToken,
        fwss: null,
      },
      stablecoinSettledUSD: {
        total: fcss.stablecoinSettledUSD,
        fcss: fcss.stablecoinSettledUSD,
        fwss: null,
      },
      settledByToken: {
        total: fcss.settledByToken,
        fcss: fcss.settledByToken,
        fwss: null,
      },
      lastSettlementAt: fcss.lastSettlementAt,
    };
  }

  public async getRevenueHistory(
    tokenAddress: string,
    service: EconomicsServiceType | 'all',
    periodStart: DateTime | null,
    windowSize: PoRepHistoryParameters['windowSize'],
  ): Promise<EconomicsServiceRevenueHistoryEntry[]> {
    const fcss =
      service !== 'fwss'
        ? await this.poRepService.getRevenueHistory(
            tokenAddress,
            periodStart,
            windowSize,
          )
        : [];

    return fcss.map((entry) => {
      return {
        date: entry.date,
        revenue: {
          total: entry.revenue,
          fcss: entry.revenue,
          fwss: null,
        },
        cumulativeRevenue: {
          total: entry.cumulativeRevenue,
          fcss: entry.cumulativeRevenue,
          fwss: null,
        },
      };
    });
  }

  public async getVolumeHistory(
    service: EconomicsServiceType | 'all',
    periodStart: DateTime | null,
    windowSize: PoRepHistoryParameters['windowSize'],
  ): Promise<EconomicsServiceVolumeHistoryEntry[]> {
    const fcss =
      service !== 'fwss'
        ? await this.poRepService.getStablecoinVolumeHistory(
            periodStart,
            windowSize,
          )
        : [];

    return fcss.map((entry) => {
      return {
        date: entry.date,
        stablecoinVolumeUSD: {
          total: entry.stablecoinVolumeUSD,
          fcss: entry.stablecoinVolumeUSD,
          fwss: null,
        },
      };
    });
  }

  public async getFeeShareHistory(
    tokenAddress: string | undefined,
    service: EconomicsServiceType | 'all',
    periodStart: DateTime | null,
    windowSize: PoRepHistoryParameters['windowSize'],
  ): Promise<EconomicsServiceFeeShareHistoryEntry[]> {
    const fcss =
      service !== 'fwss'
        ? await this.poRepService.getFeeShareHistory(
            tokenAddress,
            periodStart,
            windowSize,
          )
        : [];

    return fcss.map((entry) => {
      return {
        date: entry.date,
        feeShare: {
          fcss: entry.feeShare,
          fwss: null,
        },
      };
    });
  }

  public async getRails({
    service = 'all',
    tokenAddress,
    limit = 0,
    page = 1,
  }: EconomicsServiceRailsParameters): Promise<EconomicsServiceRails> {
    const railsCTE = createPoRepDealsQuery(this.queryBuilder)
      .where('token_address', 'is not', null)
      .select([
        sql.lit<EconomicsServiceType>('fcss').as('service'),
        'rail_id',
        'client_address',
        'manifest_hash',
        'token_address',
        'rail_state',
        'predicted_deal_revenue',
        'total_settlements_count',
        'total_amount_settled',
        'last_settlement_epoch',
      ]);

    const baseQuery = this.queryBuilder
      .with('er', railsCTE)
      .selectFrom('er')
      .selectAll()
      .$if(service !== 'all', (query) =>
        query.where('er.service', '=', service as EconomicsServiceType),
      )
      .$if(tokenAddress !== undefined, (query) =>
        query.where('er.token_address', '=', tokenAddress as string),
      );

    let resultsQuery = baseQuery.orderBy('rail_id', 'desc');

    if (limit) {
      resultsQuery = resultsQuery.limit(limit).offset((page - 1) * limit);
    }

    const [results, countResult] = await Promise.all([
      resultsQuery.execute(),
      this.queryBuilder
        .selectFrom(baseQuery.as('r'))
        .select((eb) => [eb.fn.countAll().as('count')])
        .executeTakeFirstOrThrow(),
    ]);

    const totalCount = stringToNumber(countResult.count.toString()) ?? 0;

    return {
      data: results.map((result) => {
        return {
          railId: result.rail_id.toString(),
          service: result.service,
          clientAddress: result.client_address,
          manifestHash: result.manifest_hash,
          railState: result.rail_state as DealRailState | null,
          tokenAddress: result.token_address,
          predictedRevenue: (result.predicted_deal_revenue ?? 0).toString(),
          settlementsCount:
            stringToNumber((result.total_settlements_count ?? 0).toString()) ??
            0,
          amountSettled: (result.total_amount_settled ?? 0).toString(),
          lastSettlementAt:
            result.last_settlement_epoch !== null
              ? filecoinBlockHeightToDate(
                  stringToNumber(result.last_settlement_epoch.toString()),
                  { testnet: this.isTestnet() },
                )
              : null,
        };
      }),
      pagination: {
        page: page,
        pagesCount: limit ? Math.ceil(totalCount / limit) : 1,
        totalCount: totalCount,
      },
    };
  }

  public async getTokens(): Promise<EconomicsServiceToken[]> {
    const rails = await this.queryBuilder
      .selectFrom('filecoin_pay_rail')
      .select('token')
      .distinct()
      .orderBy('token')
      .execute();

    const tokensDetails = await this.tokenInfoService.getTokensDetails(
      rails.map((rail) => rail.token),
    );

    return [...tokensDetails.values()].map((tokenDetails) => {
      return {
        address: tokenDetails.tokenAddress,
        symbol: tokenDetails.tokenSymbol,
        decimals: tokenDetails.tokenDecimals,
      };
    });
  }

  private isTestnet(): boolean {
    return this.recentNodeClient.chain.id === filecoinCalibration.id;
  }
}
