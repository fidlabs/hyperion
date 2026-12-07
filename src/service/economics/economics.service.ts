import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { uniq } from 'lodash';
import { DateTime } from 'luxon';
import { Prisma as PrismaRuntime } from '../../generated/prisma/client';
import { InjectQueryBuilder, QueryBuilder } from 'src/db';
import { createPoRepDealsQuery } from 'src/db/queries/po-rep-deals.query';
import { PoRepPublicClient, RECENT_NODE_CLIENT } from 'src/po-rep-indexer';
import { filecoinBlockHeightToDate, stringToNumber } from 'src/utils/utils';
import { filecoinCalibration } from 'viem/chains';
import { ERC20TokenInfoService } from '../erc20-token-info/erc20-token-info.service';
import { PoRepPriceOracleService } from '../po-rep-price-oracle/po-rep-price-oracle.service';
import { PoRepService } from '../po-rep/po-rep.service';
import { DealRailState, PoRepHistoryParameters } from '../po-rep/types.po-rep';
import {
  EconomicsServiceFeeShareHistoryEntry,
  EconomicsServiceRails,
  EconomicsServiceRailsParameters,
  EconomicsServiceRevenueHistoryEntry,
  EconomicsServiceType,
} from './types.economics';

const Decimal = PrismaRuntime.Decimal;

@Injectable()
export class EconomicsService {
  constructor(
    @InjectQueryBuilder() private readonly queryBuilder: QueryBuilder,
    @Inject(RECENT_NODE_CLIENT)
    private readonly recentNodeClient: PoRepPublicClient,
    private readonly poRepService: PoRepService,
    private readonly tokenInfoService: ERC20TokenInfoService,
    private readonly priceOracle: PoRepPriceOracleService,
  ) {}

  public async getRevenueHistory(
    service: EconomicsServiceType | 'all',
    periodStart: DateTime | null,
    windowSize: PoRepHistoryParameters['windowSize'],
  ): Promise<EconomicsServiceRevenueHistoryEntry[]> {
    const fcss =
      service !== 'fwss'
        ? await this.poRepService.getRevenueHistory(periodStart, windowSize)
        : [];

    return fcss.map((entry) => {
      return {
        date: entry.date,
        revenueUSD: {
          total: entry.revenueUSD,
          fcss: entry.revenueUSD,
          fwss: null,
        },
      };
    });
  }

  public async getFeeShareHistory(
    service: EconomicsServiceType | 'all',
    periodStart: DateTime | null,
    windowSize: PoRepHistoryParameters['windowSize'],
  ): Promise<EconomicsServiceFeeShareHistoryEntry[]> {
    const fcss =
      service !== 'fwss'
        ? await this.poRepService.getFeeShareHistory(periodStart, windowSize)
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
    const uniqueTokens = uniq(results.map((result) => result.token_address));
    const [tokensDetails, tokensExchangeRatesUSD] = await Promise.all([
      this.tokenInfoService.getTokensDetails(uniqueTokens),
      this.priceOracle.getTokensExchangeRatesUSD(uniqueTokens),
    ]);

    return {
      data: results.map((result) => {
        const tokenDetails = tokensDetails.get(result.token_address);
        const tokenExchangeRateUSD = tokensExchangeRatesUSD.get(
          result.token_address,
        );

        if (!tokenDetails || !tokenExchangeRateUSD) {
          throw new Error(
            `Exchange rate or info not found for token "${result.token_address}"`,
          );
        }

        const tokenExponent = 10n ** BigInt(tokenDetails.tokenDecimals);
        const toUSD = (amount: string | number | bigint | null) =>
          Decimal((amount ?? 0).toString())
            .div(tokenExponent.toString())
            .mul(tokenExchangeRateUSD)
            .toDecimalPlaces(2)
            .toNumber();

        return {
          railId: result.rail_id.toString(),
          service: result.service,
          clientAddress: result.client_address,
          manifestHash: result.manifest_hash,
          railState: result.rail_state as DealRailState | null,
          predictedRevenueUSD: toUSD(result.predicted_deal_revenue),
          settlementsCount:
            stringToNumber((result.total_settlements_count ?? 0).toString()) ??
            0,
          amountSettledUSD: toUSD(result.total_amount_settled),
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

  private isTestnet(): boolean {
    return this.recentNodeClient.chain.id === filecoinCalibration.id;
  }
}
