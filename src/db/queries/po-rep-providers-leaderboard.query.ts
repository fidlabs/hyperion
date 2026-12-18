import { AliasableExpression, sql } from 'kysely';
import { QueryBuilder } from '../query-builder';
import { filecoinBlockNumberToTimestamp } from './helpers/filecoin-block-number-to-timestamp.helper';
import { createPoRepOnboardedDealsQuery } from './po-rep-onboarded-deals.query';
import { createPoRepProvidersQuery } from './po-rep-providers.query';
import { createPoRepProvidersEarningsQuery } from './po-rep-providers-statistics.query';

export type PoRepProvidersLeaderboardSortField =
  'earnings' | 'sla' | 'datasets';

export interface PoRepProvidersLeaderboardQueryParameters {
  periodStart: Date;
  periodEnd: Date;
  periodStartEpoch: number;
  periodEndEpoch: number;
  genesisTimestamp: number | bigint;
  stablecoins: { address: string; decimals: number }[];
  sortBy: PoRepProvidersLeaderboardSortField;
  limit?: number;
}

const sortColumns = {
  earnings: 'earnings_usd',
  sla: 'average_sla',
  datasets: 'onboarded_datasets_count',
} as const;

export function createPoRepProvidersLeaderboardQuery(
  qb: QueryBuilder,
  {
    periodStart,
    periodEnd,
    periodStartEpoch,
    periodEndEpoch,
    genesisTimestamp,
    stablecoins,
    sortBy,
    limit,
  }: PoRepProvidersLeaderboardQueryParameters,
) {
  return qb
    .with('provider_token_earnings', () =>
      createPoRepProvidersEarningsQuery(qb, {
        periodStartEpoch,
        periodEndEpoch,
      }),
    )
    .with('provider_earnings', (db) =>
      db
        .selectFrom('provider_token_earnings as pte')
        .select((eb) => {
          const numeric = (value: string) =>
            eb.cast<string>(eb.val(value), 'numeric');
          const tokenUnit = (decimals: number) =>
            numeric((10n ** BigInt(decimals)).toString());
          const [first, ...rest] = stablecoins;
          let earningsUSD: AliasableExpression<string> = numeric('0');

          if (first !== undefined) {
            let unit = eb
              .case()
              .when('pte.token_address', '=', first.address)
              .then(tokenUnit(first.decimals));
            for (const stablecoin of rest) {
              unit = unit
                .when('pte.token_address', '=', stablecoin.address)
                .then(tokenUnit(stablecoin.decimals));
            }
            earningsUSD = eb.fn.coalesce(
              eb.fn<string>('round', [
                eb.fn.sum(eb('pte.net_amount', '/', unit.end())),
                eb.lit(2),
              ]),
              eb.val('0'),
            );
          }

          return [
            'pte.provider_id',
            earningsUSD.as('earnings_usd'),
            sql<
              { token_address: string; net_amount: string }[]
            >`json_agg(json_build_object('token_address', ${eb.ref('pte.token_address')}, 'net_amount', ${eb.ref('pte.net_amount')}::text))`.as(
              'earnings_by_token',
            ),
          ];
        })
        .groupBy('pte.provider_id'),
    )
    .with('onboarded_deal', () => createPoRepOnboardedDealsQuery(qb))
    .with('period_deal', (db) =>
      db.selectFrom('onboarded_deal as od').select((eb) => {
        const onboardedAt = filecoinBlockNumberToTimestamp({
          blockNumber: eb.ref('od.onboarded_at_epoch'),
          genesisTimestamp: genesisTimestamp,
        });
        const endedAt = filecoinBlockNumberToTimestamp({
          blockNumber: eb.ref('od.ended_at_epoch'),
          genesisTimestamp: genesisTimestamp,
        });

        return [
          'od.deal_id',
          'od.provider_id',
          'od.required_retrievability_bps',
          'od.required_bandwidth_bytes_per_second',
          'od.required_latency_ms',
          onboardedAt.as('onboarded_at'),
          endedAt.as('ended_at'),
          sql<Date>`greatest(${periodStart}::timestamptz, ${onboardedAt})`.as(
            'from',
          ),
          sql<Date>`least(${periodEnd}::timestamptz, ${endedAt})`.as('to'),
        ];
      }),
    )
    .with('deal_sla', (db) =>
      db
        .selectFrom('period_deal as pd')
        .leftJoin('po_rep_deal_sli_measurement as m', (join) =>
          join
            .onRef('m.dealId', '=', 'pd.deal_id')
            .onRef('m.testedAt', '>=', 'pd.from')
            .onRef('m.testedAt', '<=', 'pd.to'),
        )
        .select((eb) => {
          const missingBmsSliResult = sql<
            boolean | null
          >`case ${eb.ref('m.bmsFailureAttribution')} when 'provider' then false when 'infrastructure' then true end`;
          const requiredBandwidthMbps = sql<string>`${eb.ref('pd.required_bandwidth_bytes_per_second')}::numeric / 125000`;
          const retrievabilityMet = sql<
            boolean | null
          >`${eb.ref('pd.required_retrievability_bps')} <= 0 or ${eb.ref('m.retrievabilityBps')} >= ${eb.ref('pd.required_retrievability_bps')}`;
          const bandwidthMet = sql<
            boolean | null
          >`${requiredBandwidthMbps} <= 0 or (case when ${eb.ref('m.bandwidthMbps')} is null then ${missingBmsSliResult} else ${eb.ref('m.bandwidthMbps')} >= ${requiredBandwidthMbps} end)`;
          const latencyMet = sql<
            boolean | null
          >`${eb.ref('pd.required_latency_ms')} <= 0 or (case when ${eb.ref('m.latencyMs')} is null then ${missingBmsSliResult} else ${eb.ref('m.latencyMs')} <= ${eb.ref('pd.required_latency_ms')} end)`;
          const measurementResult = sql<
            boolean | null
          >`case when ${eb.ref('m.id')} is null then null when ${eb.ref('m.measurementState')} = 'failed' then false else (${retrievabilityMet}) and (${bandwidthMet}) and (${latencyMet}) end`;

          return [
            'pd.deal_id',
            'pd.provider_id',
            sql<string | null>`avg((${measurementResult})::int)`.as('sla'),
          ];
        })
        .where('pd.onboarded_at', '<', periodEnd)
        .where((eb) =>
          eb.or([
            eb('pd.ended_at', 'is', null),
            eb('pd.ended_at', '>=', periodStart),
          ]),
        )
        .groupBy(['pd.deal_id', 'pd.provider_id']),
    )
    .with('provider_sla', (db) =>
      db
        .selectFrom('deal_sla')
        .select((eb) => [
          'provider_id',
          eb.fn.avg<string | null>('sla').as('average_sla'),
        ])
        .groupBy('provider_id'),
    )
    .with('provider', () => createPoRepProvidersQuery(qb))
    .with('leaderboard', (db) =>
      db
        .selectFrom('provider_earnings as pe')
        .fullJoin('provider_sla as ps', 'ps.provider_id', 'pe.provider_id')
        .select((eb) => [
          eb.fn
            .coalesce('pe.provider_id', 'ps.provider_id')
            .$notNull()
            .as('provider_id'),
          eb.fn.coalesce('pe.earnings_usd', sql<string>`0`).as('earnings_usd'),
          eb.fn
            .coalesce(
              'pe.earnings_by_token',
              sql<{ token_address: string; net_amount: string }[]>`'[]'::json`,
            )
            .as('earnings_by_token'),
          'ps.average_sla',
        ]),
    )
    .selectFrom('leaderboard as l')
    .leftJoin('provider as p', 'p.provider_id', 'l.provider_id')
    .select((eb) => [
      'l.provider_id',
      'l.earnings_usd',
      'l.earnings_by_token',
      'l.average_sla',
      eb.fn
        .coalesce('p.onboarded_datasets_count', sql<string>`0`)
        .as('onboarded_datasets_count'),
    ])
    .orderBy(sortColumns[sortBy], (ob) => ob.desc().nullsLast())
    .orderBy('earnings_usd', 'desc')
    .orderBy('provider_id', 'asc')
    .$if(limit !== undefined, (query) => query.limit(limit!));
}
