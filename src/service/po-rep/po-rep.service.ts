import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { groupBy, sumBy, uniq } from 'lodash';
import { DateTime } from 'luxon';
import { Prisma as PrismaRuntime } from '../../generated/prisma/client';
import { InjectQueryBuilder, QueryBuilder } from 'src/db';
import { PrismaService } from 'src/db/prisma.service';
import {
  createPoRepDealsPaymentsFeeShareHistoryQuery,
  createPoRepDealsPaymentsHistoryQuery,
} from 'src/db/queries/po-rep-deals-payments-history.query';
import { createPoRepDealsValueHistoryQuery } from 'src/db/queries/po-rep-deals-value-history.query';
import { createPoRepDealsQuery } from 'src/db/queries/po-rep-deals.query';
import { createPoRepProvidersQuery } from 'src/db/queries/po-rep-providers.query';
import {
  createPoRepProvidersLeaderboardQuery,
  PoRepProvidersLeaderboardSortField,
} from 'src/db/queries/po-rep-providers-leaderboard.query';
import { createPoRepOnboardedDataHistoryQuery } from 'src/db/queries/po-rep-onboarded-data-history.query';
import { createPoRepOnboardedDealsQuery } from 'src/db/queries/po-rep-onboarded-deals.query';
import {
  createPoRepRailsStatisticsQuery,
  createPoRepSettlementsStatisticsQuery,
} from 'src/db/queries/po-rep-economics-statistics.query';
import { createPoRepProviderEconomicsStatisticsQuery } from 'src/db/queries/po-rep-provider-economics-statistics.query';
import { createPoRepProviderStorageStatisticsQuery } from 'src/db/queries/po-rep-provider-storage-statistics.query';
import { F0IdInput } from 'src/utils/validators';
import { getAddress } from 'viem';
import { filecoinCalibration } from 'viem/chains';
import { PoRepPriceOracleService } from '../po-rep-price-oracle/po-rep-price-oracle.service';
import { StatisticsPeriodBoundaries } from 'src/controller/base/controller-base';

import {
  createPoRepClientDatasetsHistoryQuery,
  createPoRepClientDealsHistoryQuery,
  createPoRepClientsHistoryQuery,
  createPoRepClientSpendQuery,
  createPoRepClientsStatisticsQuery,
  createPoRepClientStatisticsQuery,
  createPoRepReturningClientsHistoryQuery,
} from 'src/db/queries/po-rep-clients.query';

import {
  createPoRepDatasetsMonthlyCostQuery,
  createPoRepDatasetsQuery,
  PoRepDatasetDealsStatus,
} from 'src/db/queries/po-rep-datasets.query';

import {
  createPoRepActiveProvidersCountQuery,
  createPoRepProvidersEarningsQuery,
  createPoRepProvidersHistoryQuery,
} from 'src/db/queries/po-rep-providers-statistics.query';

import {
  FilecoinIndexerConfig,
  FilecoinPublicClient,
  RECENT_NODE_CLIENT,
} from 'src/filecoin-indexer';

import {
  arrayAverage,
  dateToFilecoinBlockHeight,
  F0Id,
  filecoinBlockHeightToDate,
  getFilecoinGenesisTimestamp,
  safeDiv,
  stringToBool,
  stringToNumber,
} from 'src/utils/utils';

import {
  DealRailState,
  PoRepClientDatasetsHistoryEntry,
  PoRepClientsHistoryEntry,
  PoRepClientsRevenueConcentrationHistoryEntry,
  PoRepClientsStatistics,
  GetPoRepClientResponse,
  GetClientDealsHistoryResponse,
  GetClientDealsSlaResponse,
  GetClientSlaHistoryResponse,
  PoRepComplianceState,
  PoRepDeal,
  GetPoRepDealsResponse,
  GetPoRepDealsRequest,
  GetDealsValueHistoryResponse,
  GetDealsValueHistoryRequest,
  PoRepHistoryParameters,
  GetOnboardedDataHistoryResponse,
  GetOnboardedDataHistoryRequest,
  GetProviderComplianceStatisticsResponse,
  GetProviderEconomicsStatisticsResponse,
  PoRepProvidersEarningsAgainstSla,
  PoRepStablecoinVolumeHistoryEntry,
  PaginationMetadata,
  PaginationParameters,
  PoRepProvidersHistoryEntry,
  PoRepProvidersStatistics,
  PoRepEconomicsStatistics,
  PoRepProviderStatus,
  PoRepReturningClientsHistoryEntry,
  PoRepFeeShareHistoryEntry,
  PoRepRevenueHistoryEntry,
  GetProviderStorageStatisticsResponse,
  GetSLIComplianceHistoryResponse,
  GetSLIComplianceHistoryRequest,
  SLIComplianceHistoryResponseValue,
  PoRepSLIIndicator,
  TokenAmount,
  GetProvidersListRequest,
  GetProvidersListResponse,
  GetPaymentsHistoryRequest,
  GetPaymentsHistoryResponse,
  PoRepProvidersSlaHistory,
  PoRepDatasets,
  PoRepDatasetStatus,
} from './types.po-rep';

import {
  ERC20TokenInfoService,
  TokenDetails,
} from '../erc20-token-info/erc20-token-info.service';

interface OnboardedDeal {
  dealId: bigint;
  providerId: string;
  dealSizeBytes: bigint;
  requiredRetrievabilityBps: number;
  requiredBandwidthMbps: number;
  requiredLatencyMs: number;
  onboardedAt: DateTime;
  endedAt: DateTime | null;
}

interface DealPeriod {
  dealId: bigint;
  from: DateTime;
  to: DateTime;
}

interface DealMeasurement {
  testedAt: DateTime;
  measurementState: string;
  retrievabilityBps: number | null;
  bandwidthMbps: number | null;
  latencyMs: number | null;
  bmsFailureAttribution: string | null;
}

interface DealCompliance {
  deal: OnboardedDeal;
  state: PoRepComplianceState;
  sla: number | null;
  measurementsCount: number;
  expectedMeasurementsCount: number;
  notMetIndicators: PoRepSLIIndicator[];
}

interface DealsComplianceWindow {
  date: string;
  dealsCompliance: DealCompliance[];
}

const Decimal = PrismaRuntime.Decimal;
const topClientsCount = 10;
const degradedProviderSlaThreshold = 0.75;

@Injectable()
export class PoRepService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly tokenInfoService: ERC20TokenInfoService,
    private readonly priceOracle: PoRepPriceOracleService,
    @Inject(RECENT_NODE_CLIENT)
    private readonly recentNodeClient: FilecoinPublicClient,
    @InjectQueryBuilder() private readonly queryBuilder: QueryBuilder,
    private readonly configService: ConfigService<FilecoinIndexerConfig, true>,
  ) {}

  public async getDeals({
    providerId = null,
    clientAddress = null,
    railState = null,
    pieceCid = null,
    activeOnly,
    sort = 'deal_id',
    order = 'asc',
    limit = 0,
    page = 1,
  }: GetPoRepDealsRequest): Promise<GetPoRepDealsResponse> {
    let baseQuery = createPoRepDealsQuery(this.queryBuilder, {
      providersIds: providerId,
      clientsAddresses:
        clientAddress !== null ? getAddress(clientAddress) : null,
      railStates: railState,
      activeOnly: Boolean(stringToBool(activeOnly)),
    });

    if (pieceCid !== null) {
      const matchedDeals = await this.prismaService.po_rep_deal_pieces.findMany(
        {
          select: {
            deal_id: true,
          },
          where: {
            piece_cid: pieceCid,
          },
        },
      );

      if (matchedDeals.length === 0) {
        return {
          data: [],
          pagination: {
            page: 1,
            pagesCount: 1,
            totalCount: 0,
          },
        };
      }

      const dealsIds = matchedDeals.map((i) => i.deal_id.toString());
      baseQuery = baseQuery.where('deal_id', 'in', dealsIds);
    }

    let resultsQuery = baseQuery.selectAll();

    if (sort !== null) {
      resultsQuery = resultsQuery.orderBy(sort, (ob) =>
        order === 'asc' ? ob.asc().nullsLast() : ob.desc().nullsLast(),
      );
    }

    if (limit) {
      resultsQuery = resultsQuery.limit(limit).offset((page - 1) * limit);
    }

    const countQuery = baseQuery.select((eb) => [
      eb.fn.count('deal_data.deal_id').as('count'),
    ]);

    const [results, countResult] = await Promise.all([
      resultsQuery.execute(),
      countQuery.executeTakeFirstOrThrow(),
    ]);

    const totalCount = stringToNumber(countResult.count.toString()) ?? 0;
    const pagesCount = limit ? Math.ceil(totalCount / limit) : 1;

    const uniqueTokens = uniq(
      results.map((result) => result.token_address),
    ).filter((tokenAddress) => tokenAddress !== null);
    const tokenDetailsMap =
      await this.tokenInfoService.getTokensDetails(uniqueTokens);

    const deals = results.map((result) => {
      const tokenDetails = result.token_address
        ? tokenDetailsMap.get(result.token_address)
        : null;

      return new PoRepDeal({
        dealId: BigInt(result.deal_id),
        providerId: F0Id.from(result.provider_id),
        clientAddress: result.client_address,
        dealState: result.deal_state,
        dealType: result.deal_type,
        railId: result.rail_id ? BigInt(result.rail_id) : null,
        railState: result.rail_state as DealRailState | null,
        active: Boolean(result.active),
        tokenAddress: result.token_address,
        tokenSymbol: tokenDetails?.tokenSymbol ?? null,
        tokenDecimals: tokenDetails?.tokenDecimals ?? null,
        minRequiredRetrievability: this.safeNumericToNumber(
          result.min_required_retrievability,
        ),
        minRequiredBandwidthMbps: this.safeNumericToNumber(
          result.min_required_bandwidth_mbps,
        ),
        maxRequiredLatencyMs: this.safeNumericToNumber(
          result.max_required_latency_ms,
        ),
        minRequiredIndexing: this.safeNumericToNumber(
          result.min_required_indexing,
        ),
        dealSizeBytes: BigInt(result.deal_size_bytes),
        isDataOnboarded: result.rail_activated_at_epoch !== null,
        pricePerSectorPerMonthWei: BigInt(result.price_per_sector_per_month),
        predictedDealRevenueWei: BigInt(result.predicted_deal_revenue),
        totalSettledValueWei: result.total_amount_settled
          ? BigInt(result.total_amount_settled)
          : null,
        settlementsCount: result.total_settlements_count
          ? stringToNumber(result.total_settlements_count.toString())
          : null,
        lastSettlementAt:
          result.last_settlement_epoch !== null
            ? this.epochToDate(BigInt(result.last_settlement_epoch))
            : null,
        dealCreatedAtEpoch: BigInt(result.deal_created_at_epoch),
        dealCreatedAt: this.epochToDate(BigInt(result.deal_created_at_epoch)),
      });
    });

    return {
      data: deals,
      pagination: {
        page: page ?? 1,
        pagesCount: pagesCount,
        totalCount: totalCount,
      },
    };
  }

  public async getProviders(): Promise<F0Id[]> {
    const results = await this.prismaService.po_rep_deal.findMany({
      select: {
        providerId: true,
      },
      distinct: ['providerId'],
    });

    return results.map((result) => F0Id.from(result.providerId));
  }

  public async getProvidersList({
    providerId = null,
    active,
    limit = 0,
    page = 1,
  }: GetProvidersListRequest): Promise<GetProvidersListResponse> {
    const activeFilter = stringToBool(active);
    const baseQuery = createPoRepProvidersQuery(this.queryBuilder, {
      providersIds: providerId,
      active: activeFilter,
    });
    let resultsQuery =
      activeFilter === null
        ? baseQuery
            .orderBy('p.paused', 'asc')
            .orderBy('p.blocked', 'asc')
            .orderBy('p.registeredAtBlock', 'desc')
        : baseQuery.orderBy('p.registeredAtBlock', 'desc');

    if (limit) {
      resultsQuery = resultsQuery.limit(limit).offset((page - 1) * limit);
    }

    const periodEnd = DateTime.utc();
    const [results, countResult, dealsCompliance] = await Promise.all([
      resultsQuery.execute(),
      this.queryBuilder
        .selectFrom(baseQuery.as('p'))
        .select((eb) => [eb.fn.countAll().as('count')])
        .executeTakeFirstOrThrow(),
      this.getPeriodDealsCompliance({
        start: periodEnd.minus({ days: 30 }),
        end: periodEnd,
      }),
    ]);

    const totalCount = stringToNumber(countResult.count.toString()) ?? 0;
    const providersDealsCompliance = groupBy(
      dealsCompliance,
      (item) => item.deal.providerId,
    );

    return {
      data: results.map((result) => {
        const providerDealsCompliance =
          providersDealsCompliance[result.provider_id] ?? [];
        const averageSla = this.getAverageSla(providerDealsCompliance);

        return {
          providerId: F0Id.from(result.provider_id).toString(),
          status: this.getProviderStatus(
            result.paused,
            result.blocked,
            averageSla,
          ),
          paused: result.paused,
          blocked: result.blocked,
          availableBytes: result.available_bytes,
          committedBytes: result.committed_bytes,
          pendingBytes: result.pending_bytes,
          activeDealsCount:
            stringToNumber(result.active_deals_count.toString()) ?? 0,
          registeredAtBlock: result.registered_at_block,
          lastDealAt:
            result.last_deal_epoch !== null
              ? this.epochToDate(BigInt(result.last_deal_epoch))
              : null,
          onboardedDatasetsCount:
            stringToNumber(result.onboarded_datasets_count) ?? 0,
          averageSla: averageSla,
        };
      }),
      pagination: {
        page: page,
        pagesCount: limit ? Math.ceil(totalCount / limit) : 1,
        totalCount: totalCount,
      },
    };
  }

  public async getProviderStorageStatistics(
    providerId: F0Id | F0IdInput,
  ): Promise<GetProviderStorageStatisticsResponse | null> {
    const result = await createPoRepProviderStorageStatisticsQuery(
      this.queryBuilder,
      { providerId: providerId },
    ).executeTakeFirst();

    if (!result) {
      return null;
    }

    return {
      totalDealsCount: stringToNumber(result.totalDealsCount.toString()),
      onboardedDealsCount: stringToNumber(result.onbardedDealsCount.toString()),
      totalAvailableBytes: BigInt(result.availableBytes),
      pendingBytes: BigInt(result.pendingBytes),
      committedBytes: BigInt(result.committedBytes),
      onboardedBytes: BigInt(result.onboardedBytes),
    };
  }

  public async getProviderEconomicsStatistics(
    providerId: F0Id | F0IdInput,
  ): Promise<GetProviderEconomicsStatisticsResponse> {
    const perTokenResults = await createPoRepProviderEconomicsStatisticsQuery(
      this.queryBuilder,
      { providerId: providerId },
    ).execute();

    const uniqueTokens = uniq(
      perTokenResults.map((i) => i.token_address).filter((i) => i !== null),
    );
    const tokensDetails =
      await this.tokenInfoService.getTokensDetails(uniqueTokens);

    return perTokenResults.reduce<GetProviderEconomicsStatisticsResponse>(
      (stats, result) => {
        const resultRailsCount = stringToNumber(
          result.total_rails_count.toString(),
        );

        if (result.token_address === null) {
          return {
            ...stats,
            totalRailsCount: stats.totalRailsCount + resultRailsCount,
          };
        }

        const tokenDetails = tokensDetails.get(result.token_address);

        const lastSettlementAt = (() => {
          const candidateLastSettlement = result.last_settlement_epoch
            ? this.epochToDate(BigInt(result.last_settlement_epoch))
            : null;

          if (candidateLastSettlement === null) {
            return stats.lastSettlementAt;
          }

          if (stats.lastSettlementAt === null) {
            return candidateLastSettlement;
          }

          return candidateLastSettlement.valueOf() >
            stats.lastSettlementAt.valueOf()
            ? candidateLastSettlement
            : stats.lastSettlementAt;
        })();

        return {
          totalRailsCount: stats.totalRailsCount + resultRailsCount,
          activeRailsCount:
            stats.activeRailsCount +
            stringToNumber(result.active_rails_count.toString()),
          stablecoinTotalRevenueUSD:
            stats.stablecoinTotalRevenueUSD +
            this.toStablecoinUSD(tokenDetails, result.total_revenue)
              .toDecimalPlaces(2)
              .toNumber(),
          stablecoinPredictedRevenueUSD:
            stats.stablecoinPredictedRevenueUSD +
            this.toStablecoinUSD(tokenDetails, result.predicted_revenue)
              .toDecimalPlaces(2)
              .toNumber(),
          stablecoinTotalSettledUSD:
            stats.stablecoinTotalSettledUSD +
            this.toStablecoinUSD(tokenDetails, result.total_amount_settled)
              .toDecimalPlaces(2)
              .toNumber(),
          totalRevenueByToken: this.sumTokenAmounts(stats.totalRevenueByToken, [
            this.toTokenAmount(tokenDetails, result.total_revenue),
          ]),
          predictedRevenueByToken: this.sumTokenAmounts(
            stats.predictedRevenueByToken,
            [this.toTokenAmount(tokenDetails, result.predicted_revenue)],
          ),
          totalSettledByToken: this.sumTokenAmounts(stats.totalSettledByToken, [
            this.toTokenAmount(tokenDetails, result.total_amount_settled),
          ]),
          lastSettlementAt: lastSettlementAt,
        };
      },
      {
        totalRailsCount: 0,
        activeRailsCount: 0,
        stablecoinTotalRevenueUSD: 0,
        stablecoinPredictedRevenueUSD: 0,
        stablecoinTotalSettledUSD: 0,
        totalRevenueByToken: [],
        predictedRevenueByToken: [],
        totalSettledByToken: [],
        lastSettlementAt: null,
      },
    );
  }

  public async getClientsStatistics(
    period: StatisticsPeriodBoundaries,
  ): Promise<PoRepClientsStatistics> {
    const periodEndEpoch = dateToFilecoinBlockHeight(period.end.toJSDate(), {
      testnet: this.isTestnet(),
    });

    const statistics = await createPoRepClientsStatisticsQuery(
      this.queryBuilder,
      {
        periodStartEpoch:
          period.start !== null
            ? dateToFilecoinBlockHeight(period.start.toJSDate(), {
                testnet: this.isTestnet(),
              })
            : null,
        periodEndEpoch: periodEndEpoch,
      },
    ).executeTakeFirstOrThrow();

    const totalClientsCount = stringToNumber(
      statistics.clients_count.toString(),
    );
    const totalDatasetsCount = stringToNumber(
      statistics.datasets_count.toString(),
    );
    const fundedWalletsCount = stringToNumber(
      statistics.funded_clients_count.toString(),
    );

    return {
      totalClientsCount: totalClientsCount,
      totalDatasetsCount: totalDatasetsCount,
      averageDatasetsPerClient: safeDiv(
        totalDatasetsCount,
        totalClientsCount,
        null,
      ),
      returningClientsCount: stringToNumber(
        statistics.returning_clients_count.toString(),
      ),
      activeClientsCount: stringToNumber(
        (statistics.active_clients_count ?? 0).toString(),
      ),
      fundedWalletsCount: fundedWalletsCount,
      fundedWalletsPercentage: safeDiv(
        fundedWalletsCount,
        totalClientsCount,
        null,
      ),
    };
  }

  public async getProvidersStatistics(
    period: StatisticsPeriodBoundaries,
  ): Promise<PoRepProvidersStatistics> {
    const periodEndEpoch = dateToFilecoinBlockHeight(period.end.toJSDate(), {
      testnet: this.isTestnet(),
    });

    const [
      totalProvidersCount,
      activeProviders,
      providersEarnings,
      dealsCompliance,
    ] = await Promise.all([
      this.prismaService.po_rep_storage_provider.count({
        where: {
          registeredAtBlock: {
            lte: periodEndEpoch,
          },
        },
      }),
      createPoRepActiveProvidersCountQuery(this.queryBuilder, {
        periodEndEpoch: periodEndEpoch,
      }).executeTakeFirstOrThrow(),
      this.getProvidersEarnings(period),
      this.getPeriodDealsCompliance(period),
    ]);

    const stablecoinEarningsUSD = [...providersEarnings.values()].reduce(
      (totalUSD, providerEarnings) =>
        totalUSD.add(providerEarnings.stablecoinUSD),
      Decimal(0),
    );
    const earningsByToken = [...providersEarnings.values()].reduce<
      TokenAmount[]
    >(
      (result, providerEarnings) =>
        this.sumTokenAmounts(result, providerEarnings.byToken),
      [],
    );

    return {
      totalProvidersCount: totalProvidersCount,
      activeProvidersCount: stringToNumber(
        activeProviders.active_providers_count.toString(),
      ),
      stablecoinEarningsUSD: stablecoinEarningsUSD
        .toDecimalPlaces(2)
        .toNumber(),
      earningsByToken: earningsByToken,
      averageSla: this.getAverageSla(dealsCompliance),
    };
  }

  public async getEconomicsStatistics(
    period: StatisticsPeriodBoundaries,
  ): Promise<PoRepEconomicsStatistics> {
    const periodEndEpoch = dateToFilecoinBlockHeight(period.end.toJSDate(), {
      testnet: this.isTestnet(),
    });
    const periodStartEpoch =
      period.start !== null
        ? dateToFilecoinBlockHeight(period.start.toJSDate(), {
            testnet: this.isTestnet(),
          })
        : null;

    const [rails, settlements] = await Promise.all([
      createPoRepRailsStatisticsQuery(this.queryBuilder, {
        periodEndEpoch: periodEndEpoch,
      }).execute(),
      createPoRepSettlementsStatisticsQuery(this.queryBuilder, {
        periodStartEpoch: periodStartEpoch,
        periodEndEpoch: periodEndEpoch,
      }).execute(),
    ]);

    const uniqueTokens = uniq([
      ...rails.map((item) => item.token_address),
      ...settlements.map((item) => item.token_address),
    ]);
    const tokensDetails =
      await this.tokenInfoService.getTokensDetails(uniqueTokens);
    const getTokenDetails = (tokenAddress: string) => {
      const tokenDetails = tokensDetails.get(tokenAddress);

      if (!tokenDetails) {
        throw new Error(`Info not found for token "${tokenAddress}"`);
      }

      return tokenDetails;
    };

    const lastSettlementEpoch = settlements.reduce<bigint | null>(
      (lastEpoch, item) => {
        const epoch = BigInt(item.last_settlement_epoch);

        return lastEpoch === null || epoch > lastEpoch ? epoch : lastEpoch;
      },
      null,
    );

    const sumStablecoinUSD = <T extends { token_address: string }>(
      items: T[],
      getAmount: (item: T) => string | number | bigint,
    ) =>
      items
        .reduce(
          (totalUSD, item) =>
            totalUSD.add(
              this.toStablecoinUSD(
                getTokenDetails(item.token_address),
                getAmount(item),
              ),
            ),
          Decimal(0),
        )
        .toDecimalPlaces(2)
        .toNumber();
    const sumByToken = <T extends { token_address: string }>(
      items: T[],
      getAmount: (item: T) => string | number | bigint,
    ) =>
      items.reduce<TokenAmount[]>(
        (result, item) =>
          this.sumTokenAmounts(result, [
            this.toTokenAmount(
              getTokenDetails(item.token_address),
              getAmount(item),
            ),
          ]),
        [],
      );
    const totalRevenue = [
      ...rails.map((item) => ({
        token_address: item.token_address,
        amount: item.predicted_revenue,
      })),
      ...settlements.map((item) => ({
        token_address: item.token_address,
        amount: item.total_amount_settled,
      })),
    ];

    return {
      totalRailsCount: sumBy(rails, (item) =>
        stringToNumber(item.total_rails_count.toString()),
      ),
      activeRailsCount: sumBy(rails, (item) =>
        stringToNumber(item.active_rails_count.toString()),
      ),
      stablecoinTotalRevenueUSD: sumStablecoinUSD(
        totalRevenue,
        (item) => item.amount,
      ),
      totalRevenueByToken: sumByToken(totalRevenue, (item) => item.amount),
      stablecoinPredictedRevenueUSD: sumStablecoinUSD(
        rails,
        (item) => item.predicted_revenue,
      ),
      predictedRevenueByToken: sumByToken(
        rails,
        (item) => item.predicted_revenue,
      ),
      stablecoinTotalSettledUSD: sumStablecoinUSD(
        settlements,
        (item) => item.total_amount_settled,
      ),
      totalSettledByToken: sumByToken(
        settlements,
        (item) => item.total_amount_settled,
      ),
      stablecoinSettledUSD: sumStablecoinUSD(
        settlements,
        (item) => item.total_amount,
      ),
      settledByToken: sumByToken(settlements, (item) => item.total_amount),
      lastSettlementAt:
        lastSettlementEpoch !== null
          ? this.epochToDate(lastSettlementEpoch)
          : null,
    };
  }

  public async getProvidersEarningsAgainstSla(
    period: StatisticsPeriodBoundaries,
  ): Promise<PoRepProvidersEarningsAgainstSla> {
    const [providersEarnings, dealsCompliance, providers] = await Promise.all([
      this.getProvidersEarnings(period),
      this.getPeriodDealsCompliance(period),
      createPoRepProvidersQuery(this.queryBuilder).execute(),
    ]);

    const providersDatasetsCounts = new Map(
      providers.map((provider) => [
        provider.provider_id,
        stringToNumber(provider.onboarded_datasets_count) ?? 0,
      ]),
    );
    const providersDealsCompliance = groupBy(
      dealsCompliance,
      (item) => item.deal.providerId,
    );
    const providersIds = uniq([
      ...providersEarnings.keys(),
      ...Object.keys(providersDealsCompliance),
    ]);

    return {
      slaTarget: this.getSlaTarget(),
      providers: providersIds.map((providerId) => {
        return {
          providerId: F0Id.from(providerId).toString(),
          stablecoinEarningsUSD: (
            providersEarnings.get(providerId)?.stablecoinUSD ?? Decimal(0)
          )
            .toDecimalPlaces(2)
            .toNumber(),
          earningsByToken: providersEarnings.get(providerId)?.byToken ?? [],
          averageSla: this.getAverageSla(
            providersDealsCompliance[providerId] ?? [],
          ),
          onboardedDatasetsCount: providersDatasetsCounts.get(providerId) ?? 0,
        };
      }),
    };
  }

  public async getProvidersLeaderboard(
    period: { start: DateTime; end: DateTime },
    sortBy: PoRepProvidersLeaderboardSortField,
    { limit, page = 1 }: PaginationParameters,
  ): Promise<
    PoRepProvidersEarningsAgainstSla & { pagination: PaginationMetadata }
  > {
    const tokensResults = await this.queryBuilder
      .selectFrom('filecoin_pay_rail as r')
      .innerJoin('po_rep_deal as d', 'd.railId', 'r.railId')
      .select('r.token')
      .distinct()
      .execute();
    const uniqueTokens = tokensResults.map((result) => result.token);
    const tokensDetails =
      await this.tokenInfoService.getTokensDetails(uniqueTokens);

    const leaderboardQuery = createPoRepProvidersLeaderboardQuery(
      this.queryBuilder,
      {
        periodStart: period.start.toJSDate(),
        periodEnd: period.end.toJSDate(),
        periodStartEpoch: dateToFilecoinBlockHeight(period.start.toJSDate(), {
          testnet: this.isTestnet(),
        }),
        periodEndEpoch: dateToFilecoinBlockHeight(period.end.toJSDate(), {
          testnet: this.isTestnet(),
        }),
        genesisTimestamp: getFilecoinGenesisTimestamp({
          testnet: this.isTestnet(),
        }),
        stablecoins: uniqueTokens
          .filter((token) => this.priceOracle.isUsdStablecoin(token))
          .map((token) => ({
            address: token,
            decimals: tokensDetails.get(token).tokenDecimals,
          })),
        sortBy: sortBy,
      },
    );
    const [results, countResult] = await Promise.all([
      leaderboardQuery
        .$if(limit !== undefined, (query) =>
          query.limit(limit!).offset((page - 1) * limit!),
        )
        .execute(),
      this.queryBuilder
        .selectFrom(leaderboardQuery.as('leaderboard'))
        .select((eb) => eb.fn.countAll<string>().as('count'))
        .executeTakeFirstOrThrow(),
    ]);
    const totalCount = stringToNumber(countResult.count) ?? 0;

    return {
      slaTarget: this.getSlaTarget(),
      providers: results.map((result) => ({
        providerId: F0Id.from(result.provider_id).toString(),
        stablecoinEarningsUSD: stringToNumber(result.earnings_usd) ?? 0,
        earningsByToken: result.earnings_by_token.map((item) =>
          this.toTokenAmount(
            tokensDetails.get(item.token_address),
            item.net_amount,
          ),
        ),
        averageSla: stringToNumber(result.average_sla),
        onboardedDatasetsCount:
          stringToNumber(result.onboarded_datasets_count) ?? 0,
      })),
      pagination: {
        page: page,
        pagesCount: limit ? Math.ceil(totalCount / limit) : 1,
        totalCount: totalCount,
      },
    };
  }

  public async getProvidersHistory(
    periodStart: DateTime | null,
    windowSize: PoRepHistoryParameters['windowSize'],
  ): Promise<PoRepProvidersHistoryEntry[]> {
    const results = await createPoRepProvidersHistoryQuery(this.queryBuilder, {
      genesisTimestamp: getFilecoinGenesisTimestamp({
        testnet: this.isTestnet(),
      }),
      windowSize: windowSize,
      periodStart: periodStart !== null ? periodStart.toJSDate() : null,
    }).execute();

    const history = results.map((result) => {
      return {
        date: DateTime.fromJSDate(result.window_start, {
          zone: 'UTC',
        }).toISODate(),
        newProvidersCount: stringToNumber(
          result.new_providers_count.toString(),
        ),
        totalProvidersCount: stringToNumber(
          result.total_providers_count.toString(),
        ),
        activeProvidersCount: stringToNumber(
          result.active_providers_count.toString(),
        ),
      };
    });

    return this.filterHistoryFromPeriodStart(history, periodStart, windowSize);
  }

  public async getClientsHistory(
    periodStart: DateTime | null,
    windowSize: PoRepHistoryParameters['windowSize'],
  ): Promise<PoRepClientsHistoryEntry[]> {
    const results = await createPoRepClientsHistoryQuery(this.queryBuilder, {
      genesisTimestamp: getFilecoinGenesisTimestamp({
        testnet: this.isTestnet(),
      }),
      windowSize: windowSize,
      periodStart: periodStart !== null ? periodStart.toJSDate() : null,
    }).execute();

    const history = results.map((result) => {
      const totalClientsCount = stringToNumber(
        result.total_clients_count.toString(),
      );

      return {
        date: DateTime.fromJSDate(result.window_start, {
          zone: 'UTC',
        }).toISODate(),
        newClientsCount: stringToNumber(result.new_clients_count.toString()),
        totalClientsCount: totalClientsCount,
        activeClientsCount: stringToNumber(
          result.active_clients_count.toString(),
        ),
        newDatasetsCount: stringToNumber(result.new_datasets_count.toString()),
        totalDatasetsCount: stringToNumber(
          result.total_datasets_count.toString(),
        ),
        averageDatasetsPerClient: safeDiv(
          stringToNumber(result.total_datasets_count.toString()),
          totalClientsCount,
          null,
        ),
      };
    });

    return this.filterHistoryFromPeriodStart(history, periodStart, windowSize);
  }

  public async getReturningClientsHistory(
    periodStart: DateTime | null,
    windowSize: PoRepHistoryParameters['windowSize'],
  ): Promise<PoRepReturningClientsHistoryEntry[]> {
    const results = await createPoRepReturningClientsHistoryQuery(
      this.queryBuilder,
      {
        genesisTimestamp: getFilecoinGenesisTimestamp({
          testnet: this.isTestnet(),
        }),
        windowSize: windowSize,
        periodStart: periodStart !== null ? periodStart.toJSDate() : null,
      },
    ).execute();

    const history = results.map((result) => {
      return {
        date: DateTime.fromJSDate(result.window_start, {
          zone: 'UTC',
        }).toISODate(),
        returningClientsCount: stringToNumber(
          result.returning_clients_count.toString(),
        ),
        onboardedNewDatasetsClientsCount: stringToNumber(
          result.onboarded_new_datasets_clients_count.toString(),
        ),
        extendedDealsClientsCount: stringToNumber(
          result.extended_deals_clients_count.toString(),
        ),
      };
    });

    return this.filterHistoryFromPeriodStart(history, periodStart, windowSize);
  }

  public async getClientsRevenueConcentrationHistory(
    periodStart: DateTime | null,
    windowSize: PoRepHistoryParameters['windowSize'],
  ): Promise<PoRepClientsRevenueConcentrationHistoryEntry[]> {
    const [earliestDeal, data] = await Promise.all([
      this.prismaService.po_rep_deal.findFirst({
        orderBy: {
          proposedAtBlock: 'asc',
        },
      }),
      createPoRepDealsPaymentsHistoryQuery(this.queryBuilder, {
        genesisTimestamp: getFilecoinGenesisTimestamp({
          testnet: this.isTestnet(),
        }),
        netAmount: false,
        windowSize: windowSize,
      }).execute(),
    ]);

    if (!earliestDeal) {
      return [];
    }

    const startDate = DateTime.fromJSDate(
      // eslint-disable-next-line no-restricted-syntax
      filecoinBlockHeightToDate(Number(earliestDeal.proposedAtBlock), {
        testnet: this.isTestnet(),
      }),
    )
      .toUTC()
      .startOf(windowSize);

    const endDate = DateTime.utc().startOf(windowSize);
    const entriesCount =
      endDate.diff(startDate, windowSize)[`${windowSize}s`] + 1;

    const uniqueTokens = uniq(data.map((item) => item.token_address));
    const tokensDetails =
      await this.tokenInfoService.getTokensDetails(uniqueTokens);

    const dataByWindow = groupBy(
      data.filter((item) => item.window_start !== null),
      (item) => DateTime.fromJSDate(item.window_start).toISODate(),
    );

    const clientsRevenueUSD = new Map<string, PrismaRuntime.Decimal>();

    const history = [...new Array(entriesCount)].map((_, index) => {
      const entryISODate = startDate.plus({ [windowSize]: index }).toISODate();

      (dataByWindow[entryISODate] ?? []).forEach((item) => {
        const tokenDetails = tokensDetails.get(item.token_address);

        if (!tokenDetails) {
          throw new Error(`Info not found for token "${item.token_address}"`);
        }

        clientsRevenueUSD.set(
          item.client_address,
          (clientsRevenueUSD.get(item.client_address) ?? Decimal(0)).add(
            this.toStablecoinUSD(tokenDetails, item.window_total),
          ),
        );
      });

      const revenuesUSD = [...clientsRevenueUSD.values()].sort((a, b) =>
        b.comparedTo(a),
      );

      const stablecoinTotalRevenueUSD = revenuesUSD.reduce(
        (totalUSD, revenueUSD) => totalUSD.add(revenueUSD),
        Decimal(0),
      );

      const topClientsRevenueUSD = revenuesUSD
        .slice(0, topClientsCount)
        .reduce((totalUSD, revenueUSD) => totalUSD.add(revenueUSD), Decimal(0));

      return {
        date: entryISODate,
        topClientsRevenueShare: stablecoinTotalRevenueUSD.isZero()
          ? null
          : topClientsRevenueUSD.div(stablecoinTotalRevenueUSD).toNumber(),
      };
    });

    return this.filterHistoryFromPeriodStart(history, periodStart, windowSize);
  }

  public async getRevenueHistory(
    tokenAddress: string,
    periodStart: DateTime | null,
    windowSize: PoRepHistoryParameters['windowSize'],
  ): Promise<PoRepRevenueHistoryEntry[]> {
    const volumeHistory = await this.getDealsPaymentsVolumeHistory({
      netAmounts: 'false',
      windowSize: windowSize,
    });

    let cumulativeRevenue = 0n;
    const history = volumeHistory.map((entry) => {
      const revenue = this.getTokenAmountValue(
        entry.volumeByToken,
        tokenAddress,
      );
      cumulativeRevenue += BigInt(revenue);

      return {
        date: entry.date,
        revenue: revenue,
        cumulativeRevenue: cumulativeRevenue.toString(),
      };
    });

    return this.filterHistoryFromPeriodStart(history, periodStart, windowSize);
  }

  public async getStablecoinVolumeHistory(
    periodStart: DateTime | null,
    windowSize: PoRepHistoryParameters['windowSize'],
  ): Promise<PoRepStablecoinVolumeHistoryEntry[]> {
    const volumeHistory = await this.getDealsPaymentsVolumeHistory({
      netAmounts: 'false',
      windowSize: windowSize,
    });

    const history = volumeHistory.map((entry) => {
      return {
        date: entry.date,
        stablecoinVolumeUSD: entry.stablecoinVolumeUSD
          .toDecimalPlaces(2)
          .toNumber(),
      };
    });

    return this.filterHistoryFromPeriodStart(history, periodStart, windowSize);
  }

  public async getFeeShareHistory(
    tokenAddress: string | undefined,
    periodStart: DateTime | null,
    windowSize: PoRepHistoryParameters['windowSize'],
  ): Promise<PoRepFeeShareHistoryEntry[]> {
    if (!tokenAddress) {
      return this.getAverageFeeShareHistory(periodStart, windowSize);
    }

    const [totalHistory, netHistory] = await Promise.all([
      this.getDealsPaymentsVolumeHistory({
        netAmounts: 'false',
        windowSize: windowSize,
      }),
      this.getDealsPaymentsVolumeHistory({
        netAmounts: 'true',
        windowSize: windowSize,
      }),
    ]);
    const history = totalHistory.map((totalEntry, index) => {
      const total = BigInt(
        this.getTokenAmountValue(totalEntry.volumeByToken, tokenAddress),
      );
      const net = BigInt(
        this.getTokenAmountValue(netHistory[index].volumeByToken, tokenAddress),
      );

      return {
        date: totalEntry.date,
        feeShare:
          total > 0n
            ? Decimal((total - net).toString())
                .div(total.toString())
                .toNumber()
            : null,
      };
    });

    return this.filterHistoryFromPeriodStart(history, periodStart, windowSize);
  }

  private async getAverageFeeShareHistory(
    periodStart: DateTime | null,
    windowSize: PoRepHistoryParameters['windowSize'],
  ): Promise<PoRepFeeShareHistoryEntry[]> {
    const [volumeHistory, data] = await Promise.all([
      this.getDealsPaymentsVolumeHistory({
        netAmounts: 'false',
        windowSize: windowSize,
      }),
      createPoRepDealsPaymentsFeeShareHistoryQuery(this.queryBuilder, {
        genesisTimestamp: getFilecoinGenesisTimestamp({
          testnet: this.isTestnet(),
        }),
        windowSize: windowSize,
      }).execute(),
    ]);

    const feeShareByWindow = new Map(
      data
        .filter((item) => item.window_start !== null)
        .map((item) => [
          DateTime.fromJSDate(item.window_start).toISODate(),
          Decimal(item.fee_share).toNumber(),
        ]),
    );

    const history = volumeHistory.map((entry) => ({
      date: entry.date,
      feeShare: feeShareByWindow.get(entry.date) ?? null,
    }));

    return this.filterHistoryFromPeriodStart(history, periodStart, windowSize);
  }

  public async getDealsPaymentsSummaryHistory(
    request: GetPaymentsHistoryRequest,
  ): Promise<GetPaymentsHistoryResponse[]> {
    const volumeHistory = await this.getDealsPaymentsVolumeHistory(request);

    return volumeHistory.reduce<GetPaymentsHistoryResponse[]>(
      (result, { date, stablecoinVolumeUSD, volumeByToken }, index) => {
        const previousEntry = index === 0 ? undefined : result.at(index - 1);
        const previousTotalUSD = previousEntry
          ? Decimal(previousEntry.stablecoinCumulativeTotalUSD)
          : Decimal(0);

        const nextEntry: GetPaymentsHistoryResponse = {
          date: date,
          stablecoinVolumeUSD: stablecoinVolumeUSD
            .toDecimalPlaces(2)
            .toNumber(),
          stablecoinCumulativeTotalUSD: previousTotalUSD
            .add(stablecoinVolumeUSD)
            .toDecimalPlaces(2)
            .toNumber(),
          volumeByToken: volumeByToken,
          cumulativeTotalByToken: this.sumTokenAmounts(
            previousEntry?.cumulativeTotalByToken ?? [],
            volumeByToken,
          ),
        };

        return [...result, nextEntry];
      },
      [],
    );
  }

  private async getDealsPaymentsVolumeHistory({
    netAmounts = 'true',
    providerId = null,
    windowSize = 'day',
  }: GetPaymentsHistoryRequest): Promise<
    {
      date: string;
      stablecoinVolumeUSD: PrismaRuntime.Decimal;
      volumeByToken: TokenAmount[];
    }[]
  > {
    const earliestDeal = await this.prismaService.po_rep_deal.findFirst({
      orderBy: {
        proposedAtBlock: 'asc',
      },
      where:
        providerId !== null
          ? {
              providerId: F0Id.from(providerId).toBigInt(),
            }
          : undefined,
    });

    if (!earliestDeal) {
      return [];
    }

    const startDate = DateTime.fromJSDate(
      // eslint-disable-next-line no-restricted-syntax
      filecoinBlockHeightToDate(Number(earliestDeal.proposedAtBlock), {
        testnet: this.isTestnet(),
      }),
    )
      .toUTC()
      .startOf(windowSize);

    const endDate = DateTime.utc().startOf(windowSize);
    const entriesCount =
      endDate.diff(startDate, windowSize)[`${windowSize}s`] + 1;

    const data = await createPoRepDealsPaymentsHistoryQuery(this.queryBuilder, {
      genesisTimestamp: getFilecoinGenesisTimestamp({
        testnet: this.isTestnet(),
      }),
      netAmount: stringToBool(netAmounts),
      providersIds: providerId,
      windowSize: windowSize,
    }).execute();

    const uniqueTokens = uniq(data.map((item) => item.token_address));
    const tokensInfo =
      await this.tokenInfoService.getTokensDetails(uniqueTokens);

    const dataByWindow = groupBy(
      data.filter((item) => item.window_start !== null),
      (item) => DateTime.fromJSDate(item.window_start).toISODate(),
    );

    return [...new Array(entriesCount)].map((_, index) => {
      const entryDate = startDate.plus({ [windowSize]: index });
      const entryISODate = entryDate.toISODate();
      const dataForWindow = dataByWindow[entryISODate] ?? [];

      const windowVolumeUSD = dataForWindow.reduce(
        (currentWindowVolumeUSD, result) => {
          const tokenInfo = tokensInfo.get(result.token_address);

          // Should not happen but type safety
          if (!tokenInfo) {
            throw new Error(
              `Info not found for token "${result.token_address}"`,
            );
          }

          return currentWindowVolumeUSD.add(
            this.toStablecoinUSD(tokenInfo, result.window_total),
          );
        },
        Decimal(0),
      );

      const volumeByToken = dataForWindow.reduce<TokenAmount[]>(
        (result, item) =>
          this.sumTokenAmounts(result, [
            this.toTokenAmount(
              tokensInfo.get(item.token_address),
              item.window_total,
            ),
          ]),
        [],
      );

      return {
        date: entryISODate,
        stablecoinVolumeUSD: windowVolumeUSD,
        volumeByToken: volumeByToken,
      };
    });
  }

  public async getProviderComplianceStatistics(
    providerId: F0IdInput,
  ): Promise<GetProviderComplianceStatisticsResponse | null> {
    const provider =
      await this.prismaService.po_rep_storage_provider.findUnique({
        where: {
          providerId: F0Id.from(providerId).toBigInt(),
        },
      });

    if (!provider) {
      return null;
    }

    const to = DateTime.utc();
    const from = to.minus({ days: 30 });
    const [totalDealsCount, deals] = await Promise.all([
      this.prismaService.po_rep_deal.count({
        where: {
          providerId: provider.providerId,
        },
      }),
      this.getOnboardedDeals(providerId, null),
    ]);

    const activeDeals = deals.filter((deal) => deal.endedAt === null);
    const dealsMeasurements = await this.getDealsMeasurements(
      activeDeals.map((deal) => ({
        dealId: deal.dealId,
        from: from,
        to: to,
      })),
    );
    const dealsCompliance = activeDeals.map((deal, index) =>
      this.getDealCompliance(deal, dealsMeasurements[index], from, to),
    );

    const countDeals = (state: PoRepComplianceState) =>
      dealsCompliance.filter((item) => item.state === state).length;
    const countNonCompliantDeals = (indicator: PoRepSLIIndicator) =>
      dealsCompliance.filter(
        (item) =>
          item.state === 'nonCompliant' &&
          item.notMetIndicators.includes(indicator),
      ).length;

    return {
      totalDealsCount: totalDealsCount,
      activeDealsCount: activeDeals.length,
      compliantDealsPercentage: safeDiv(
        countDeals('compliant'),
        activeDeals.length,
        null,
      ),
      compliantDealsCount: countDeals('compliant'),
      nonCompliantDealsCount: countDeals('nonCompliant'),
      unknownDealsCount: countDeals('unknown'),
      nonCompliantDealsCountByIndicator: {
        retrievability: countNonCompliantDeals('retrievability'),
        latency: countNonCompliantDeals('latency'),
        bandwidth: countNonCompliantDeals('bandwidth'),
        indexing: null,
      },
      averageSla: this.getAverageSla(dealsCompliance),
      measurementsCount: sumBy(dealsCompliance, 'measurementsCount'),
      expectedMeasurementsCount: sumBy(
        dealsCompliance,
        'expectedMeasurementsCount',
      ),
    };
  }

  public async getSLIComplianceHistory({
    windowSize = 'day',
    providerId = null,
    dealId = null,
  }: GetSLIComplianceHistoryRequest): Promise<
    GetSLIComplianceHistoryResponse[]
  > {
    const deals = await this.getOnboardedDeals(providerId, dealId);
    const history = await this.getDealsComplianceHistory(deals, windowSize);

    return history.map(({ date, dealsCompliance }) => {
      return {
        date: date,
        averageSla: this.getAverageSla(dealsCompliance),
        measurementsCount: sumBy(dealsCompliance, 'measurementsCount'),
        expectedMeasurementsCount: sumBy(
          dealsCompliance,
          'expectedMeasurementsCount',
        ),
        compliant: this.getComplianceStateValues(dealsCompliance, 'compliant'),
        nonCompliant: this.getComplianceStateValues(
          dealsCompliance,
          'nonCompliant',
        ),
        unknown: this.getComplianceStateValues(dealsCompliance, 'unknown'),
      };
    });
  }

  public async getProvidersSlaHistory(
    periodStart: DateTime | null,
    windowSize: PoRepHistoryParameters['windowSize'],
  ): Promise<PoRepProvidersSlaHistory> {
    const slaTarget = this.getSlaTarget();
    const deals = await this.getOnboardedDeals(null, null);
    const history = await this.getDealsComplianceHistory(
      deals,
      windowSize,
      periodStart,
    );

    const data = history.map(({ date, dealsCompliance }) => {
      const providersSla = Object.values(
        groupBy(dealsCompliance, (item) => item.deal.providerId),
      )
        .map((providerDealsCompliance) =>
          this.getAverageSla(providerDealsCompliance),
        )
        .filter((sla) => sla !== null);

      const providersBelowTargetCount = providersSla.filter(
        (sla) => sla < slaTarget,
      ).length;

      return {
        date: date,
        averageSla: this.getAverageSla(dealsCompliance),
        providersBelowTargetCount: providersBelowTargetCount,
        providersBelowTargetPercentage: safeDiv(
          providersBelowTargetCount,
          providersSla.length,
          0,
        ),
      };
    });

    return {
      slaTarget: slaTarget,
      data: data,
    };
  }

  public async getClient(
    clientAddress: string,
  ): Promise<GetPoRepClientResponse | null> {
    const address = getAddress(clientAddress);
    const to = DateTime.utc();
    const from = to.minus({ days: 30 });
    const fromEpoch = dateToFilecoinBlockHeight(from.toJSDate(), {
      testnet: this.isTestnet(),
    });

    const statistics = await createPoRepClientStatisticsQuery(
      this.queryBuilder,
      {
        clientAddress: address,
      },
    ).executeTakeFirst();

    if (!statistics) {
      return null;
    }

    const [spend, dealsCompliance] = await Promise.all([
      createPoRepClientSpendQuery(this.queryBuilder, {
        clientAddress: address,
        fromEpoch: fromEpoch,
      }).execute(),
      this.getPeriodDealsCompliance({ start: from, end: to }, address),
    ]);

    const uniqueTokens = uniq(spend.map((item) => item.token_address));
    const tokensDetails =
      await this.tokenInfoService.getTokensDetails(uniqueTokens);

    const stablecoinSpendLast30DaysUSD = spend
      .reduce((totalUSD, item) => {
        const tokenDetails = tokensDetails.get(item.token_address);

        if (!tokenDetails) {
          throw new Error(`Info not found for token "${item.token_address}"`);
        }

        return totalUSD.add(
          this.toStablecoinUSD(tokenDetails, item.total_amount_settled),
        );
      }, Decimal(0))
      .toDecimalPlaces(2)
      .toNumber();

    return new GetPoRepClientResponse({
      clientAddress: statistics.client_address,
      servicesUsed: {
        fcss: true,
        fwss: null,
      },
      firstOnboardedAt:
        statistics.first_onboarded_epoch !== null
          ? this.epochToDate(BigInt(statistics.first_onboarded_epoch))
          : null,
      averageSla: this.getAverageSla(dealsCompliance),
      stablecoinSpendLast30DaysUSD: stablecoinSpendLast30DaysUSD,
      spendLast30DaysByToken: spend.reduce<TokenAmount[]>(
        (result, item) =>
          this.sumTokenAmounts(result, [
            this.toTokenAmount(
              tokensDetails.get(item.token_address),
              item.total_amount_settled,
            ),
          ]),
        [],
      ),
    });
  }

  public async getClientDealsHistory(
    clientAddress: string,
    periodStart: DateTime | null,
    windowSize: PoRepHistoryParameters['windowSize'],
  ): Promise<GetClientDealsHistoryResponse[] | null> {
    const address = getAddress(clientAddress);

    if (!(await this.clientExists(address))) {
      return null;
    }

    const results = await createPoRepClientDealsHistoryQuery(
      this.queryBuilder,
      {
        clientAddress: address,
        genesisTimestamp: getFilecoinGenesisTimestamp({
          testnet: this.isTestnet(),
        }),
        windowSize: windowSize,
        periodStart: periodStart !== null ? periodStart.toJSDate() : null,
      },
    ).execute();

    const history = results.map((result) => {
      return {
        date: DateTime.fromJSDate(result.window_start, {
          zone: 'UTC',
        }).toISODate(),
        dealsCount: stringToNumber(result.window_total.toString()),
        cumulativeDealsCount: stringToNumber(
          result.cumulative_total.toString(),
        ),
      };
    });

    return this.filterHistoryFromPeriodStart(history, periodStart, windowSize);
  }

  public async getClientDatasetsHistory(
    clientAddress: string,
    periodStart: DateTime | null,
    windowSize: PoRepHistoryParameters['windowSize'],
  ): Promise<PoRepClientDatasetsHistoryEntry[] | null> {
    const address = getAddress(clientAddress);

    if (!(await this.clientExists(address))) {
      return null;
    }

    const results = await createPoRepClientDatasetsHistoryQuery(
      this.queryBuilder,
      {
        clientAddress: address,
        genesisTimestamp: getFilecoinGenesisTimestamp({
          testnet: this.isTestnet(),
        }),
        windowSize: windowSize,
        periodStart: periodStart !== null ? periodStart.toJSDate() : null,
      },
    ).execute();

    const history = results.map((result) => {
      return {
        date: DateTime.fromJSDate(result.window_start, {
          zone: 'UTC',
        }).toISODate(),
        datasetsCount: stringToNumber(result.new_datasets_count.toString()),
        cumulativeDatasetsCount: stringToNumber(
          result.total_datasets_count.toString(),
        ),
      };
    });

    return this.filterHistoryFromPeriodStart(history, periodStart, windowSize);
  }

  public async getClientSlaHistory(
    clientAddress: string,
    periodStart: DateTime | null,
    windowSize: PoRepHistoryParameters['windowSize'],
  ): Promise<GetClientSlaHistoryResponse | null> {
    const address = getAddress(clientAddress);

    if (!(await this.clientExists(address))) {
      return null;
    }

    const slaTarget = this.getSlaTarget();
    const deals = await this.getOnboardedDeals(null, null, address);
    const history = await this.getDealsComplianceHistory(
      deals,
      windowSize,
      periodStart,
    );

    const data = history.map(({ date, dealsCompliance }) => {
      const dealsSla = dealsCompliance
        .map((item) => item.sla)
        .filter((sla) => sla !== null);
      const dealsBelowTargetCount = dealsSla.filter(
        (sla) => sla < slaTarget,
      ).length;

      return {
        date: date,
        averageSla: this.getAverageSla(dealsCompliance),
        dealsBelowTargetCount: dealsBelowTargetCount,
        dealsBelowTargetPercentage: safeDiv(
          dealsBelowTargetCount,
          dealsSla.length,
          null,
        ),
      };
    });

    return {
      slaTarget: slaTarget,
      data: data,
    };
  }

  public async getClientDealsSla(
    clientAddress: string,
  ): Promise<GetClientDealsSlaResponse | null> {
    const address = getAddress(clientAddress);
    const to = DateTime.utc();
    const from = to.minus({ days: 30 });

    const [deals, dealsCompliance] = await Promise.all([
      this.prismaService.po_rep_deal.findMany({
        where: {
          client: address,
        },
        orderBy: {
          dealId: 'desc',
        },
      }),
      this.getPeriodDealsCompliance({ start: from, end: to }, address),
    ]);

    if (deals.length === 0) {
      return null;
    }

    const dealsSla = new Map(
      dealsCompliance.map((item) => [item.deal.dealId, item.sla]),
    );

    return {
      slaTarget: this.getSlaTarget(),
      deals: deals.map((deal) => {
        return {
          dealId: deal.dealId.toString(),
          providerId: F0Id.from(deal.providerId).toString(),
          state: deal.state,
          averageSla: dealsSla.get(deal.dealId) ?? null,
        };
      }),
    };
  }

  public async getDatasets({
    limit = 0,
    page = 1,
  }: PaginationParameters): Promise<PoRepDatasets> {
    const to = DateTime.utc();
    const from = to.minus({ days: 30 });
    const baseQuery = createPoRepDatasetsQuery(this.queryBuilder);
    let resultsQuery = baseQuery
      .orderBy('first_deal_epoch', 'desc')
      .orderBy('client_address', 'asc')
      .orderBy('manifest_hash', 'asc');

    if (limit) {
      resultsQuery = resultsQuery.limit(limit).offset((page - 1) * limit);
    }

    const [datasets, countResult, costs, dealsCompliance] = await Promise.all([
      resultsQuery.execute(),
      this.queryBuilder
        .selectFrom(baseQuery.as('d'))
        .select((eb) => [eb.fn.countAll().as('count')])
        .executeTakeFirstOrThrow(),
      createPoRepDatasetsMonthlyCostQuery(this.queryBuilder).execute(),
      this.getPeriodDealsCompliance({ start: from, end: to }),
    ]);

    const totalCount = stringToNumber(countResult.count.toString()) ?? 0;

    const tokensDetails = await this.tokenInfoService.getTokensDetails(
      uniq(costs.map((item) => item.token_address)),
    );
    const dealsComplianceById = new Map(
      dealsCompliance.map((item) => [item.deal.dealId.toString(), item]),
    );
    const datasetsCosts = groupBy(
      costs,
      (item) => `${item.client_address}:${item.manifest_hash}`,
    );
    const slaTarget = this.getSlaTarget();

    const data = datasets.map((dataset) => {
      const predictedSla = this.getAverageSla(
        dataset.deals_ids.flatMap(
          (dealId) => dealsComplianceById.get(dealId.toString()) ?? [],
        ),
      );
      const datasetCosts =
        datasetsCosts[`${dataset.client_address}:${dataset.manifest_hash}`] ??
        [];

      return {
        clientAddress: dataset.client_address,
        manifestHash: dataset.manifest_hash,
        sizeBytes: BigInt(dataset.size_bytes),
        predictedSla: predictedSla,
        stablecoinMonthlyCostUSD: datasetCosts
          .reduce(
            (totalUSD, item) =>
              totalUSD.add(
                this.toStablecoinUSD(
                  tokensDetails.get(item.token_address),
                  item.monthly_cost,
                ),
              ),
            Decimal(0),
          )
          .toDecimalPlaces(2)
          .toNumber(),
        monthlyCostByToken: datasetCosts.map((item) =>
          this.toTokenAmount(
            tokensDetails.get(item.token_address),
            item.monthly_cost,
          ),
        ),
        dealType: dataset.deal_type,
        status: this.getDatasetStatus(
          dataset.deals_status,
          predictedSla,
          slaTarget,
        ),
        onboardedAt: this.epochToDate(BigInt(dataset.first_deal_epoch)),
      };
    });

    return {
      data: data,
      pagination: {
        page: page,
        pagesCount: limit ? Math.ceil(totalCount / limit) : 1,
        totalCount: totalCount,
      },
    };
  }

  private getDatasetStatus(
    dealsStatus: PoRepDatasetDealsStatus,
    predictedSla: number | null,
    slaTarget: number,
  ): PoRepDatasetStatus {
    const status = dealsStatus as PoRepDatasetStatus;

    if (
      status === PoRepDatasetStatus.ACTIVE &&
      predictedSla !== null &&
      predictedSla < slaTarget
    ) {
      return PoRepDatasetStatus.AT_RISK;
    }

    return status;
  }

  private async clientExists(clientAddress: string): Promise<boolean> {
    const deal = await this.prismaService.po_rep_deal.findFirst({
      where: {
        client: clientAddress,
      },
    });

    return deal !== null;
  }

  public async getDealsDoneCountUpToDate(upToDate?: Date): Promise<number> {
    const cutoffBlock = dateToFilecoinBlockHeight(
      upToDate ?? DateTime.utc().toJSDate(),
      { testnet: this.isTestnet() },
    );

    return this.prismaService.po_rep_deal.count({
      where: {
        proposedAtBlock: {
          lt: cutoffBlock,
        },
      },
    });
  }

  public async getOnboardedDataHistory({
    providerId,
    windowSize = 'day',
  }: GetOnboardedDataHistoryRequest): Promise<
    GetOnboardedDataHistoryResponse[]
  > {
    const results = await createPoRepOnboardedDataHistoryQuery(
      this.queryBuilder,
      {
        genesisTimestamp: getFilecoinGenesisTimestamp({
          testnet: this.isTestnet(),
        }),
        windowSize: windowSize,
        providersIds: providerId,
      },
    ).execute();

    return results.map((result) => {
      return {
        date: DateTime.fromJSDate(result.window_start, {
          zone: 'UTC',
        }).toISODate(),
        volume: result.window_total.toString(),
        cumulativeTotal: result.cumulative_total.toString(),
      };
    });
  }

  public async getDealsValueHistory({
    providerId = null,
    windowSize = 'day',
  }: GetDealsValueHistoryRequest): Promise<GetDealsValueHistoryResponse[]> {
    const data = await createPoRepDealsValueHistoryQuery(this.queryBuilder, {
      genesisTimestamp: getFilecoinGenesisTimestamp({
        testnet: this.isTestnet(),
      }),
      providersIds: providerId,
      windowSize: windowSize,
    }).execute();

    const firstWindow = data.at(0);

    if (!firstWindow) {
      return [];
    }

    const startDate = DateTime.fromJSDate(firstWindow.window_start);
    const endDate = DateTime.utc().startOf(windowSize);
    const entriesCount =
      Math.ceil(endDate.diff(startDate, windowSize)[`${windowSize}s`]) + 1;
    const uniqueTokens = uniq(data.map((item) => item.token_address));
    const tokensInfo =
      await this.tokenInfoService.getTokensDetails(uniqueTokens);

    const dataByWindow = groupBy(
      data.filter((item) => item.window_start !== null),
      (item) => DateTime.fromJSDate(item.window_start).toISODate(),
    );

    return [...new Array(entriesCount)].reduce<GetDealsValueHistoryResponse[]>(
      (result, _, index) => {
        const entryDate = startDate.plus({ [windowSize]: index });
        const entryISODate = entryDate.toISODate();
        const dataForWindow = dataByWindow[entryISODate] ?? [];

        const windowVolumeUSD = dataForWindow.reduce(
          (currentWindowVolumeUSD, result) => {
            const tokenInfo = tokensInfo.get(result.token_address);

            // Should not happen but type safety
            if (!tokenInfo) {
              throw new Error(
                `Info not found for token "${result.token_address}"`,
              );
            }

            return currentWindowVolumeUSD.add(
              this.toStablecoinUSD(tokenInfo, result.window_total),
            );
          },
          Decimal(0),
        );

        const volumeByToken = dataForWindow.reduce<TokenAmount[]>(
          (result, item) =>
            this.sumTokenAmounts(result, [
              this.toTokenAmount(
                tokensInfo.get(item.token_address),
                item.window_total,
              ),
            ]),
          [],
        );

        const previousEntry = index === 0 ? undefined : result.at(index - 1);
        const previousTotalUSD = previousEntry
          ? Decimal(previousEntry.stablecoinCumulativeTotalUSD)
          : Decimal(0);

        const nextEntry: GetDealsValueHistoryResponse = {
          date: entryISODate,
          stablecoinVolumeUSD: windowVolumeUSD.toDecimalPlaces(2).toNumber(),
          stablecoinCumulativeTotalUSD: previousTotalUSD
            .add(windowVolumeUSD)
            .toDecimalPlaces(2)
            .toNumber(),
          volumeByToken: volumeByToken,
          cumulativeTotalByToken: this.sumTokenAmounts(
            previousEntry?.cumulativeTotalByToken ?? [],
            volumeByToken,
          ),
        };

        return [...result, nextEntry];
      },
      [],
    );
  }

  public isTestnet(): boolean {
    return this.recentNodeClient.chain.id === filecoinCalibration.id;
  }

  private async getOnboardedDeals(
    providerId: F0IdInput | null,
    dealId: string | null,
    clientAddress: string | null = null,
  ): Promise<OnboardedDeal[]> {
    const results = await createPoRepOnboardedDealsQuery(this.queryBuilder, {
      providersIds: providerId,
      dealsIds: dealId,
      clientsAddresses: clientAddress,
    }).execute();

    return results.map((result) => ({
      dealId: BigInt(result.deal_id),
      providerId: result.provider_id.toString(),
      dealSizeBytes: BigInt(result.deal_size_bytes),
      requiredRetrievabilityBps: result.required_retrievability_bps,
      requiredBandwidthMbps:
        stringToNumber(result.required_bandwidth_bytes_per_second.toString()) /
        125000,
      requiredLatencyMs: result.required_latency_ms,
      onboardedAt: DateTime.fromJSDate(
        this.epochToDate(BigInt(result.onboarded_at_epoch)),
        { zone: 'UTC' },
      ),
      endedAt:
        result.ended_at_epoch !== null
          ? DateTime.fromJSDate(
              this.epochToDate(BigInt(result.ended_at_epoch)),
              { zone: 'UTC' },
            )
          : null,
    }));
  }

  private getDealCompliance(
    deal: OnboardedDeal,
    measurements: DealMeasurement[],
    from: DateTime,
    to: DateTime,
  ): DealCompliance {
    const results = measurements
      .map((measurement) => this.getMeasurementResult(deal, measurement))
      .filter((result) => result !== null);
    const notMetIndicators = uniq(
      measurements.flatMap((measurement) =>
        this.getMeasurementSliResults(deal, measurement)
          .filter(([, met]) => met === false)
          .map(([indicator]) => indicator),
      ),
    );
    const periodStart = DateTime.max(from, deal.onboardedAt);
    const periodEnd =
      deal.endedAt !== null ? DateTime.min(to, deal.endedAt) : to;
    const expectedMeasurementsCount = Math.max(
      Math.ceil(periodEnd.diff(periodStart, 'days').days),
      0,
    );

    if (results.length === 0) {
      return {
        deal: deal,
        state: 'unknown',
        sla: null,
        measurementsCount: 0,
        expectedMeasurementsCount: expectedMeasurementsCount,
        notMetIndicators: notMetIndicators,
      };
    }

    const passedCount = results.filter((result) => result).length;

    return {
      deal: deal,
      state: passedCount === results.length ? 'compliant' : 'nonCompliant',
      sla: passedCount / results.length,
      measurementsCount: results.length,
      expectedMeasurementsCount: expectedMeasurementsCount,
      notMetIndicators: notMetIndicators,
    };
  }

  private getMeasurementResult(
    deal: OnboardedDeal,
    measurement: DealMeasurement,
  ): boolean | null {
    if (measurement.measurementState === 'failed') {
      return false;
    }

    const sliResults = this.getMeasurementSliResults(deal, measurement);

    if (sliResults.some(([, met]) => met === false)) {
      return false;
    }

    return sliResults.every(([, met]) => met === true) ? true : null;
  }

  private getMeasurementSliResults(
    deal: OnboardedDeal,
    measurement: DealMeasurement,
  ): [indicator: PoRepSLIIndicator, met: boolean | null][] {
    if (measurement.measurementState === 'failed') {
      return [['retrievability', false]];
    }

    const sliPairs: [
      indicator: PoRepSLIIndicator,
      requiredValue: number,
      measuredValue: number | null,
      reverseCheck: boolean,
    ][] = [
      [
        'retrievability',
        deal.requiredRetrievabilityBps,
        measurement.retrievabilityBps,
        false,
      ],
      [
        'bandwidth',
        deal.requiredBandwidthMbps,
        measurement.bandwidthMbps,
        false,
      ],
      ['latency', deal.requiredLatencyMs, measurement.latencyMs, true],
    ];

    return sliPairs
      .filter(([, requiredValue]) => requiredValue > 0)
      .map(([indicator, requiredValue, measuredValue, reverseCheck]) => [
        indicator,
        measuredValue === null
          ? this.getMissingBmsSliResult(indicator, measurement)
          : reverseCheck
            ? measuredValue <= requiredValue
            : measuredValue >= requiredValue,
      ]);
  }

  private getMissingBmsSliResult(
    indicator: PoRepSLIIndicator,
    measurement: DealMeasurement,
  ): boolean | null {
    if (indicator === 'retrievability') {
      return null;
    }

    switch (measurement.bmsFailureAttribution) {
      case 'provider':
        return false;
      case 'infrastructure':
        return true;
      default:
        return null;
    }
  }

  private async getDealsComplianceHistory(
    deals: OnboardedDeal[],
    windowSize: PoRepHistoryParameters['windowSize'],
    periodStart: DateTime | null = null,
  ): Promise<DealsComplianceWindow[]> {
    if (deals.length === 0) {
      return [];
    }

    const now = DateTime.utc();
    const firstOnboardedAt = DateTime.min(
      ...deals.map((deal) => deal.onboardedAt),
    );
    const firstWindowStart = (
      periodStart !== null
        ? DateTime.max(firstOnboardedAt, periodStart)
        : firstOnboardedAt
    ).startOf(windowSize);
    const historyDeals = deals.filter(
      (deal) => deal.endedAt === null || deal.endedAt >= firstWindowStart,
    );
    const dealsMeasurements = await this.getDealsMeasurements(
      historyDeals.map((deal) => ({
        dealId: deal.dealId,
        from: DateTime.max(deal.onboardedAt, firstWindowStart),
        to: deal.endedAt ?? now,
      })),
    );

    const history: DealsComplianceWindow[] = [];

    for (
      let windowStart = firstWindowStart;
      windowStart <= now;
      windowStart = windowStart.plus({ [windowSize]: 1 })
    ) {
      const windowEnd = windowStart.plus({ [windowSize]: 1 });
      const windowDealsCompliance = historyDeals.flatMap((deal, index) => {
        if (
          deal.onboardedAt >= windowEnd ||
          (deal.endedAt !== null && deal.endedAt < windowStart)
        ) {
          return [];
        }

        const windowMeasurements = dealsMeasurements[index].filter(
          (measurement) =>
            measurement.testedAt >= windowStart &&
            measurement.testedAt < windowEnd,
        );

        return [
          this.getDealCompliance(
            deal,
            windowMeasurements,
            windowStart,
            DateTime.min(windowEnd, now),
          ),
        ];
      });

      history.push({
        date: windowStart.toISODate(),
        dealsCompliance: windowDealsCompliance,
      });
    }

    return history;
  }

  private async getProvidersEarnings(
    period: StatisticsPeriodBoundaries,
  ): Promise<
    Map<
      string,
      { stablecoinUSD: PrismaRuntime.Decimal; byToken: TokenAmount[] }
    >
  > {
    const earnings = await createPoRepProvidersEarningsQuery(
      this.queryBuilder,
      {
        periodStartEpoch:
          period.start !== null
            ? dateToFilecoinBlockHeight(period.start.toJSDate(), {
                testnet: this.isTestnet(),
              })
            : null,
        periodEndEpoch: dateToFilecoinBlockHeight(period.end.toJSDate(), {
          testnet: this.isTestnet(),
        }),
      },
    ).execute();

    const uniqueTokens = uniq(earnings.map((item) => item.token_address));
    const tokensDetails =
      await this.tokenInfoService.getTokensDetails(uniqueTokens);

    return earnings.reduce((providersEarnings, item) => {
      const providerId = item.provider_id.toString();
      const tokenDetails = tokensDetails.get(item.token_address);

      if (!tokenDetails) {
        throw new Error(`Info not found for token "${item.token_address}"`);
      }

      const providerEarnings = providersEarnings.get(providerId) ?? {
        stablecoinUSD: Decimal(0),
        byToken: [],
      };

      return providersEarnings.set(providerId, {
        stablecoinUSD: providerEarnings.stablecoinUSD.add(
          this.toStablecoinUSD(tokenDetails, item.net_amount),
        ),
        byToken: this.sumTokenAmounts(providerEarnings.byToken, [
          this.toTokenAmount(tokenDetails, item.net_amount),
        ]),
      });
    }, new Map<string, { stablecoinUSD: PrismaRuntime.Decimal; byToken: TokenAmount[] }>());
  }

  private toStablecoinUSD(
    tokenDetails: TokenDetails,
    value: { toString(): string },
  ): PrismaRuntime.Decimal {
    if (!this.priceOracle.isUsdStablecoin(tokenDetails.tokenAddress)) {
      return Decimal(0);
    }

    return Decimal(value.toString()).div(
      (10n ** BigInt(tokenDetails.tokenDecimals)).toString(),
    );
  }

  private toTokenAmount(
    tokenDetails: TokenDetails,
    value: { toString(): string },
  ): TokenAmount {
    return {
      address: tokenDetails.tokenAddress,
      symbol: tokenDetails.tokenSymbol,
      decimals: tokenDetails.tokenDecimals,
      value: BigInt(value.toString()).toString(),
    };
  }

  private sumTokenAmounts(a: TokenAmount[], b: TokenAmount[]): TokenAmount[] {
    return b.reduce((result, amount) => {
      const hasToken = result.some((item) => item.address === amount.address);

      if (!hasToken) {
        return [...result, amount];
      }

      return result.map((item) =>
        item.address === amount.address
          ? {
              ...item,
              value: (BigInt(item.value) + BigInt(amount.value)).toString(),
            }
          : item,
      );
    }, a);
  }

  private getTokenAmountValue(
    tokenAmounts: TokenAmount[],
    tokenAddress: string,
  ): string {
    return (
      tokenAmounts.find((item) => item.address === tokenAddress)?.value ?? '0'
    );
  }

  private async getPeriodDealsCompliance(
    period: StatisticsPeriodBoundaries,
    clientAddress: string | null = null,
  ): Promise<DealCompliance[]> {
    const deals = await this.getOnboardedDeals(null, null, clientAddress);
    const periodDeals = deals.filter(
      (deal) =>
        deal.onboardedAt < period.end &&
        (period.start === null ||
          deal.endedAt === null ||
          deal.endedAt >= period.start),
    );

    const dealsPeriods = periodDeals.map((deal) => ({
      dealId: deal.dealId,
      from:
        period.start !== null
          ? DateTime.max(period.start, deal.onboardedAt)
          : deal.onboardedAt,
      to:
        deal.endedAt !== null
          ? DateTime.min(period.end, deal.endedAt)
          : period.end,
    }));

    const dealsMeasurements = await this.getDealsMeasurements(dealsPeriods);

    return periodDeals.map((deal, index) =>
      this.getDealCompliance(
        deal,
        dealsMeasurements[index],
        dealsPeriods[index].from,
        dealsPeriods[index].to,
      ),
    );
  }

  private async getDealsMeasurements(
    dealsPeriods: DealPeriod[],
  ): Promise<DealMeasurement[][]> {
    if (dealsPeriods.length === 0) {
      return [];
    }

    const results = await this.queryBuilder
      .selectFrom('po_rep_deal_sli_measurement')
      .select([
        'dealId',
        'testedAt',
        'measurementState',
        'retrievabilityBps',
        'bandwidthMbps',
        'latencyMs',
        'bmsFailureAttribution',
      ])
      .where(
        'dealId',
        'in',
        uniq(dealsPeriods.map((dealPeriod) => dealPeriod.dealId.toString())),
      )
      .where(
        'testedAt',
        '>=',
        DateTime.min(
          ...dealsPeriods.map((dealPeriod) => dealPeriod.from),
        ).toJSDate(),
      )
      .where(
        'testedAt',
        '<=',
        DateTime.max(
          ...dealsPeriods.map((dealPeriod) => dealPeriod.to),
        ).toJSDate(),
      )
      .execute();

    const dealsMeasurements = groupBy(
      results.map((result) => ({
        dealId: result.dealId,
        testedAt: DateTime.fromJSDate(result.testedAt, { zone: 'UTC' }),
        measurementState: result.measurementState,
        retrievabilityBps: result.retrievabilityBps,
        bandwidthMbps: result.bandwidthMbps,
        latencyMs: result.latencyMs,
        bmsFailureAttribution: result.bmsFailureAttribution,
      })),
      (measurement) => measurement.dealId,
    );

    return dealsPeriods.map(({ dealId, from, to }) =>
      (dealsMeasurements[dealId.toString()] ?? []).filter(
        (measurement) =>
          measurement.testedAt >= from && measurement.testedAt <= to,
      ),
    );
  }

  private filterHistoryFromPeriodStart<Entry extends { date: string }>(
    history: Entry[],
    periodStart: DateTime | null,
    windowSize: PoRepHistoryParameters['windowSize'],
  ): Entry[] {
    if (periodStart === null) {
      return history;
    }

    const firstWindowDate = periodStart.startOf(windowSize).toISODate();

    return history.filter((entry) => entry.date >= firstWindowDate);
  }

  private getSlaTarget(): number {
    return this.configService.get('PO_REP_SLA_TARGET', { infer: true });
  }

  private getProviderStatus(
    paused: boolean,
    blocked: boolean,
    averageSla: number | null,
  ): PoRepProviderStatus {
    if (blocked) {
      return PoRepProviderStatus.BLOCKED;
    }

    if (paused) {
      return PoRepProviderStatus.PAUSED;
    }

    if (averageSla !== null && averageSla < degradedProviderSlaThreshold) {
      return PoRepProviderStatus.DEGRADED;
    }

    return PoRepProviderStatus.ACTIVE;
  }

  private getAverageSla(dealsCompliance: DealCompliance[]): number | null {
    return arrayAverage(
      dealsCompliance.map((item) => item.sla).filter((sla) => sla !== null),
    );
  }

  private getComplianceStateValues(
    dealsCompliance: DealCompliance[],
    state: PoRepComplianceState,
  ): SLIComplianceHistoryResponseValue {
    const stateDealsCompliance = dealsCompliance.filter(
      (item) => item.state === state,
    );
    const providersCount = uniq(
      stateDealsCompliance.map((item) => item.deal.providerId),
    ).length;
    const totalProvidersCount = uniq(
      dealsCompliance.map((item) => item.deal.providerId),
    ).length;
    const dealsSize = stateDealsCompliance.reduce(
      (total, item) => total + item.deal.dealSizeBytes,
      0n,
    );
    const totalDealsSize = dealsCompliance.reduce(
      (total, item) => total + item.deal.dealSizeBytes,
      0n,
    );

    return {
      providersCount: providersCount,
      providersPercentage: safeDiv(providersCount, totalProvidersCount, 0),
      dealsCount: stateDealsCompliance.length,
      dealsPercentage: safeDiv(
        stateDealsCompliance.length,
        dealsCompliance.length,
        0,
      ),
      totalDealsSize: dealsSize.toString(),
      totalDealsSizePercentage:
        totalDealsSize === 0n
          ? 0
          : Decimal(dealsSize.toString())
              .div(totalDealsSize.toString())
              .toNumber(),
    };
  }

  private epochToDate(epoch: bigint | number): Date {
    const genesisTimestamp = getFilecoinGenesisTimestamp({
      testnet: this.isTestnet(),
    });
    const epochTimestamp = BigInt(epoch) * 30n + BigInt(genesisTimestamp);

    // eslint-disable-next-line no-restricted-syntax
    return DateTime.fromSeconds(Number(epochTimestamp), {
      zone: 'UTC',
    }).toJSDate();
  }

  private safeNumericToNumber(input: null): null;
  private safeNumericToNumber(input: string | number | bigint): number;
  private safeNumericToNumber(
    input: string | number | bigint | null,
  ): number | null {
    if (input === null) {
      return null;
    }

    return stringToNumber(input.toString());
  }
}
