import { Injectable } from '@nestjs/common';
import { uniq } from 'lodash';
import { Prisma } from '../../generated/prisma/client';
import { InjectQueryBuilder, QueryBuilder } from 'src/db';
import { createEconomicsRailsQuery } from 'src/db/queries/economics-rails.query';
import { stringToNumber } from 'src/utils/utils';
import { PoRepService } from '../po-rep/po-rep.service';
import { DealRailState } from '../po-rep/types.po-rep';
import {
  EconomicsServiceRails,
  EconomicsServiceRailsParameters,
} from './types.economics';

const Decimal = Prisma.Decimal;

@Injectable()
export class EconomicsService {
  constructor(
    @InjectQueryBuilder() private readonly queryBuilder: QueryBuilder,
    private readonly poRepService: PoRepService,
  ) {}

  public async getRails({
    service = 'all',
    limit = 0,
    page = 1,
  }: EconomicsServiceRailsParameters): Promise<EconomicsServiceRails> {
    const baseQuery = createEconomicsRailsQuery(this.queryBuilder, {
      service: service,
    });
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
      this.poRepService.getTokensDetails(uniqueTokens),
      this.poRepService.getTokensExchangeRatesUSD(uniqueTokens),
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
              ? this.poRepService.epochToDate(
                  BigInt(result.last_settlement_epoch),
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
}
