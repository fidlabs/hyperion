import { QueryBuilder } from '../query-builder';
import { calcualtePredictedDealRevenue } from './helpers/calculate-predicted-deal-revenue.helper';
import { PoRepProvidersStatisticsQueryParameters } from './po-rep-providers-statistics.query';

export function createPoRepRailsStatisticsQuery(
  qb: QueryBuilder,
  {
    periodEndEpoch,
  }: Pick<PoRepProvidersStatisticsQueryParameters, 'periodEndEpoch'>,
) {
  const periodEnd = periodEndEpoch.toString();

  return qb
    .selectFrom('po_rep_deal as d')
    .innerJoin('filecoin_pay_rail as r', 'r.railId', 'd.railId')
    .innerJoin('po_rep_deal_terms as dt', 'dt.deal_id', 'd.dealId')
    .select((eb) => [
      'r.token as token_address',
      eb.fn.count('r.railId').as('total_rails_count'),
      eb.fn
        .count('r.railId')
        .filterWhere((feb) =>
          feb.and([
            feb('r.activatedAtBlock', '>', '0'),
            feb('r.activatedAtBlock', '<=', periodEnd),
            feb.or([
              feb('r.endEpoch', '=', '0'),
              feb('r.endEpoch', '>', periodEnd),
            ]),
          ]),
        )
        .as('active_rails_count'),
      eb.fn
        .coalesce(
          eb.fn.sum(
            calcualtePredictedDealRevenue({
              dealSizeBytes: eb.ref('d.totalDealSize'),
              dealDurationDays: eb.ref('dt.duration_days'),
              pricePerSectorPerMonth: eb.ref('dt.price_per_sector_per_month'),
            }),
          ),
          eb.val(0),
        )
        .as('predicted_revenue'),
    ])
    .where('r.createdAtBlock', '<=', periodEnd)
    .groupBy('r.token');
}

export function createPoRepSettlementsStatisticsQuery(
  qb: QueryBuilder,
  { periodStartEpoch, periodEndEpoch }: PoRepProvidersStatisticsQueryParameters,
) {
  return qb
    .selectFrom('filecoin_pay_payment as p')
    .innerJoin('filecoin_pay_rail as r', 'r.railId', 'p.railId')
    .innerJoin('po_rep_deal as d', 'd.railId', 'p.railId')
    .select((eb) => [
      'r.token as token_address',
      eb.fn
        .coalesce(
          eb.fn
            .sum('p.totalAmount')
            .filterWhere(
              'p.createdAtBlock',
              '>',
              (periodStartEpoch ?? 0).toString(),
            ),
          eb.val(0),
        )
        .as('total_amount'),
      eb.fn.max('p.createdAtBlock').as('last_settlement_epoch'),
    ])
    .where('p.oneTime', '=', false)
    .where('p.createdAtBlock', '<=', periodEndEpoch.toString())
    .groupBy('r.token');
}
