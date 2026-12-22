import { sql } from 'kysely';
import { PoRepDealState, PoRepDealType } from '../auto-generated/enums';
import { QueryBuilder } from '../query-builder';
import { calcualtePredictedDealRevenue } from './helpers/calculate-predicted-deal-revenue.helper';
import { createPoRepDealsQuery } from './po-rep-deals.query';

export const PO_REP_DATASET_DEALS_STATUS = {
  ACTIVE: 'active',
  PENDING: 'pending',
  ENDED: 'ended',
} as const;

export type PoRepDatasetDealsStatus =
  (typeof PO_REP_DATASET_DEALS_STATUS)[keyof typeof PO_REP_DATASET_DEALS_STATUS];

const monthDays = 30;

export function createPoRepDatasetsQuery(qb: QueryBuilder) {
  return createPoRepDealsQuery(qb)
    .select((eb) => [
      'client_address',
      'manifest_hash',
      eb.fn.min('deal_created_at_epoch').as('first_deal_epoch'),
      eb.fn.agg<string[]>('array_agg', ['deal_id']).as('deals_ids'),
      eb.fn
        .coalesce(
          eb.fn
            .sum<string>('deal_size_bytes')
            .filterWhere('deal_state', '!=', PoRepDealState.REJECTED),
          eb.val('0'),
        )
        .as('size_bytes'),
      sql<PoRepDealType>`(array_agg(${eb.ref('deal_type')} order by ${eb.ref('deal_created_at_epoch')} desc))[1]`.as(
        'deal_type',
      ),
      eb
        .case()
        .when(eb.fn.agg<boolean>('bool_or', ['active']))
        .then(PO_REP_DATASET_DEALS_STATUS.ACTIVE)
        .when(
          eb.fn.agg<boolean>('bool_or', [
            eb('deal_state', 'in', [
              PoRepDealState.PROPOSED,
              PoRepDealState.ACCEPTED,
              PoRepDealState.ACTIVE,
            ]),
          ]),
        )
        .then(PO_REP_DATASET_DEALS_STATUS.PENDING)
        .else(PO_REP_DATASET_DEALS_STATUS.ENDED)
        .end()
        .$castTo<PoRepDatasetDealsStatus>()
        .as('deals_status'),
    ])
    .groupBy(['client_address', 'manifest_hash']);
}

export function createPoRepDatasetsMonthlyCostQuery(qb: QueryBuilder) {
  return createPoRepDealsQuery(qb, { activeOnly: true })
    .select((eb) => [
      'client_address',
      'manifest_hash',
      'token_address',
      eb.fn
        .sum<string>(
          calcualtePredictedDealRevenue({
            dealSizeBytes: eb.ref('deal_size_bytes'),
            dealDurationDays: eb.lit(monthDays),
            pricePerSectorPerMonth: eb.ref('price_per_sector_per_month'),
          }),
        )
        .as('monthly_cost'),
    ])
    .groupBy(['client_address', 'manifest_hash', 'token_address']);
}
