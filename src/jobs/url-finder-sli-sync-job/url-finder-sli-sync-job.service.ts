import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import {
  HealthCheckError,
  HealthIndicator,
  HealthIndicatorResult,
} from '@nestjs/terminus';
import { chunk, sortBy } from 'lodash';
import { DateTime } from 'luxon';
import { InjectQueryBuilder, QueryBuilder } from 'src/db';
import { createPoRepOnboardedDealsQuery } from 'src/db/queries/po-rep-onboarded-deals.query';
import { PoRepPublicClient, RECENT_NODE_CLIENT } from 'src/po-rep-indexer';
import { UrlFinderDealMeasurement } from 'src/service/url-finder/types.url-finder';
import { UrlFinderService } from 'src/service/url-finder/url-finder.service';
import { filecoinBlockHeightToDate, stringToNumber } from 'src/utils/utils';
import { filecoinCalibration } from 'viem/chains';

const endedDealSyncDays = 3;
const bmsJobsCreationDelayMinutes = 10;
const pendingBmsJobStatus = 'Pending';
const dealsBatchSize = 20;

interface DealToSync {
  dealId: string;
  from: DateTime;
}

@Injectable()
export class UrlFinderSliSyncJobService
  extends HealthIndicator
  implements OnApplicationBootstrap
{
  private readonly logger = new Logger(UrlFinderSliSyncJobService.name);
  private healthy = true;
  private jobInProgress = false;

  constructor(
    @InjectQueryBuilder() private readonly queryBuilder: QueryBuilder,
    @Inject(RECENT_NODE_CLIENT)
    private readonly recentNodeClient: PoRepPublicClient,
    private readonly urlFinderService: UrlFinderService,
  ) {
    super();
  }

  public async getHealth(): Promise<HealthIndicatorResult> {
    const result = this.getStatus(
      UrlFinderSliSyncJobService.name,
      this.healthy,
      {},
    );

    if (this.healthy) return result;
    throw new HealthCheckError('Healthcheck failed', result);
  }

  public onApplicationBootstrap() {
    void this.runUrlFinderSliSyncJob();
  }

  @Cron('0 21 * * *', { timeZone: 'UTC' })
  public async runUrlFinderSliSyncJob() {
    if (!this.jobInProgress) {
      this.jobInProgress = true;

      try {
        this.logger.log('Starting URL Finder SLI Sync job');

        const { syncedCount, failedCount } =
          await this._runUrlFinderSliSyncJob();

        this.healthy = syncedCount > 0 || failedCount === 0;

        this.logger.log(
          `Finished URL Finder SLI Sync job: ${syncedCount} deals synced, ${failedCount} deals failed`,
        );
      } catch (err) {
        this.healthy = false;
        this.logger.error(
          `Error while running URL Finder SLI Sync job: ${err.message}`,
          err.cause?.stack || err.stack,
        );
      } finally {
        this.jobInProgress = false;
      }
    } else {
      this.logger.warn(
        'URL Finder SLI Sync job is already in progress - skipping next execution',
      );
    }
  }

  private async _runUrlFinderSliSyncJob(): Promise<{
    syncedCount: number;
    failedCount: number;
  }> {
    const dealsToSync = await this.getDealsToSync();
    let syncedCount = 0;
    let failedCount = 0;

    for (const dealsBatch of chunk(dealsToSync, dealsBatchSize)) {
      const results = await Promise.allSettled(
        dealsBatch.map((deal) => this.syncDeal(deal)),
      );

      results.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          syncedCount++;
          return;
        }

        failedCount++;
        this.logger.warn(
          `Error while syncing URL Finder SLI measurements for deal ${dealsBatch[index].dealId}: ${result.reason?.message}`,
        );
      });
    }

    return {
      syncedCount: syncedCount,
      failedCount: failedCount,
    };
  }

  private async getDealsToSync(): Promise<DealToSync[]> {
    const [deals, syncs, lastMeasurements] = await Promise.all([
      createPoRepOnboardedDealsQuery(this.queryBuilder).execute(),
      this.queryBuilder
        .selectFrom('po_rep_deal_sli_sync')
        .select(['dealId', 'lastSyncedAt'])
        .execute(),
      this.queryBuilder
        .selectFrom('po_rep_deal_sli_measurement')
        .select((eb) => ['dealId', eb.fn.max('testedAt').as('lastTestedAt')])
        .groupBy('dealId')
        .execute(),
    ]);

    const lastSyncsAt = new Map(
      syncs.map((sync) => [
        sync.dealId,
        DateTime.fromJSDate(sync.lastSyncedAt, { zone: 'UTC' }),
      ]),
    );

    const lastTestsAt = new Map(
      lastMeasurements.map((measurement) => [
        measurement.dealId,
        DateTime.fromJSDate(measurement.lastTestedAt, { zone: 'UTC' }),
      ]),
    );

    return deals.flatMap((deal) => {
      const dealId = deal.deal_id.toString();
      const lastSyncedAt = lastSyncsAt.get(dealId) ?? null;
      const lastTestedAt = lastTestsAt.get(dealId) ?? null;
      const onboardedAt = this.epochToDateTime(deal.onboarded_at_epoch);
      const endedAt =
        deal.ended_at_epoch !== null
          ? this.epochToDateTime(deal.ended_at_epoch)
          : null;

      if (
        endedAt !== null &&
        lastSyncedAt !== null &&
        lastSyncedAt > endedAt.plus({ days: endedDealSyncDays })
      ) {
        return [];
      }

      return [
        {
          dealId: dealId,
          from:
            lastTestedAt !== null
              ? DateTime.max(onboardedAt, lastTestedAt)
              : onboardedAt,
        },
      ];
    });
  }

  private async syncDeal({ dealId, from }: DealToSync): Promise<void> {
    const syncedAt = DateTime.utc();
    const measurements = sortBy(
      await this.urlFinderService.getDealMeasurements(
        BigInt(dealId),
        from,
        syncedAt,
      ),
      (measurement) => DateTime.fromISO(measurement.tested_at).toMillis(),
    );

    const finishedMeasurements: UrlFinderDealMeasurement[] = [];

    for (const measurement of measurements) {
      if (!(await this.isMeasurementFinished(BigInt(dealId), measurement))) {
        break;
      }

      finishedMeasurements.push(measurement);
    }

    await this.queryBuilder.transaction().execute(async (tx) => {
      if (finishedMeasurements.length > 0) {
        await tx
          .insertInto('po_rep_deal_sli_measurement')
          .values(
            finishedMeasurements.map((measurement) => ({
              id: measurement.id,
              dealId: dealId,
              testedAt: measurement.tested_at,
              measurementState: measurement.measurement_state,
              retrievabilityBps: measurement.porep_slis.retrievability_bps,
              bandwidthMbps: measurement.porep_slis.bandwidth_mbps,
              latencyMs: measurement.porep_slis.latency_ms,
              bmsFailureAttribution:
                measurement.bms_outcome?.failure_attribution ?? null,
            })),
          )
          .onConflict((oc) => oc.column('id').doNothing())
          .execute();
      }

      await tx
        .insertInto('po_rep_deal_sli_sync')
        .values({
          dealId: dealId,
          lastSyncedAt: syncedAt.toISO(),
        })
        .onConflict((oc) =>
          oc.column('dealId').doUpdateSet((eb) => ({
            lastSyncedAt: eb.ref('excluded.lastSyncedAt'),
          })),
        )
        .execute();
    });
  }

  private async isMeasurementFinished(
    dealId: bigint,
    measurement: UrlFinderDealMeasurement,
  ): Promise<boolean> {
    if (
      measurement.bms_results.length === 0 &&
      (measurement.porep_slis.retrievability_bps ?? 0) > 0
    ) {
      return (
        DateTime.fromISO(measurement.tested_at) <
        DateTime.utc().minus({ minutes: bmsJobsCreationDelayMinutes })
      );
    }

    const bmsResults =
      measurement.bms_next_cursor !== null
        ? await this.urlFinderService.getDealRunBmsResults(
            dealId,
            measurement.id,
          )
        : measurement.bms_results;

    return bmsResults.every(
      (bmsResult) => bmsResult.status !== pendingBmsJobStatus,
    );
  }

  private epochToDateTime(epoch: string | number | bigint): DateTime {
    return DateTime.fromJSDate(
      filecoinBlockHeightToDate(stringToNumber(epoch.toString()), {
        testnet: this.isTestnet(),
      }),
      { zone: 'UTC' },
    );
  }

  private isTestnet(): boolean {
    return this.recentNodeClient.chain.id === filecoinCalibration.id;
  }
}
