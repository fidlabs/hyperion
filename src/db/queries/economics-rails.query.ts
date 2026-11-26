import { sql } from 'kysely';
import { QueryBuilder } from '../query-builder';
import { createPoRepDealsQuery } from './po-rep-deals.query';

export type RailService = 'fcss' | 'fwss';

export interface CreateEconomicsRailsQueryParameters {
  service: RailService | 'all';
}

export function createEconomicsRailsQuery(
  qb: QueryBuilder,
  { service }: CreateEconomicsRailsQueryParameters,
) {
  const railsCTE = createPoRepDealsQuery(qb)
    .where('token_address', 'is not', null)
    .select([
      sql.lit<RailService>('fcss').as('service'),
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

  return qb
    .with('er', railsCTE)
    .selectFrom('er')
    .selectAll()
    .$if(service !== 'all', (query) =>
      query.where('er.service', '=', service as RailService),
    );
}
