import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression, SchedulerRegistry } from '@nestjs/schedule';
import { DateTime } from 'luxon';
import {
  InjectQueryBuilder,
  type QueryBuilder,
  type TransactionContext,
} from 'src/db';
import { compareNullableNumber, maxBigInt } from 'src/utils/utils';
import { AbiEvent, Address, GetLogsReturnType, Log, TimeoutError } from 'viem';
import {
  ARCHIVE_NODE_CLIENT,
  RECENT_NODE_CLIENT,
} from './filecoin-indexer.constants';
import {
  IndexerBatchMetrics,
  IndexerBatchResultContext,
  FilecoinIndexerConfig,
  FilecoinPublicClient,
} from './filecoin-indexer.types';
import { RpcMetricsContext } from './rpc-metrics-context.service';

export type LogsForEvents<EventType extends AbiEvent> = GetLogsReturnType<
  undefined,
  EventType[],
  undefined,
  bigint,
  bigint
>;

@Injectable()
export abstract class AbstractFilecoinIndexerRunner<
  EventType extends AbiEvent = AbiEvent,
  Changes = LogsForEvents<EventType>,
> implements OnApplicationBootstrap {
  protected logger: Logger;
  private isRunning: boolean = false;

  constructor(
    protected readonly configService: ConfigService<
      FilecoinIndexerConfig,
      true
    >,
    protected readonly schedulerRegistry: SchedulerRegistry,
    @InjectQueryBuilder() protected readonly queryBuilder: QueryBuilder,
    @Inject(RECENT_NODE_CLIENT)
    protected readonly recentNodeClient: FilecoinPublicClient,
    @Inject(ARCHIVE_NODE_CLIENT)
    protected readonly archiveNodeClient: FilecoinPublicClient,
    protected readonly rpcMetricsContext: RpcMetricsContext,
  ) {
    this.logger = new Logger(this.getName());
  }

  // Returns runner name used for storing information about indexing
  public abstract getName(): string;

  public onApplicationBootstrap() {
    // Start indexing right after application is up instead of waiting for the
    // first cron tick.
    void this.index();
  }

  @Cron(CronExpression.EVERY_HOUR)
  public async index() {
    if (this.isRunning) {
      this.logger.log('Indexing already in progress, skipping execution');
      return;
    }

    const retryTimeoutName = this.getName() + '_retry_timeout';

    if (this.schedulerRegistry.doesExist('timeout', retryTimeoutName)) {
      this.logger.log('Clearing retry timeout.');
      this.schedulerRegistry.deleteTimeout(retryTimeoutName);
    }

    this.logger.log('Starting indexing');

    try {
      this.isRunning = true;
      await this.execute();
    } catch (error) {
      const retryTimeoutMs = this.getRetryTimeoutMs();
      const retryTimeoutString =
        retryTimeoutMs % 1000 === 0
          ? retryTimeoutMs / 1000 + ' seconds'
          : retryTimeoutMs + 'ms';

      this.logger.error(error);
      this.logger.log(
        `Error occured during indexing. Retrying in ${retryTimeoutString}.`,
      );

      const timeout = setTimeout(this.index.bind(this), retryTimeoutMs);

      this.schedulerRegistry.addTimeout(retryTimeoutName, timeout);
    } finally {
      this.isRunning = false;
    }
  }

  public async execute() {
    // An empty event filter could fetch all logs and advance the checkpoint.
    if (this.getEventTypes().length === 0) {
      return;
    }

    let keepRunning = true;

    while (keepRunning) {
      keepRunning = await this.executeBatchWithTimeoutRetries(0);
    }
  }

  // Return changes based on processed logs, along with all the data needed to

  // Increase returned value to trigger cleanup on next run and index from the beginning
  protected abstract getVersion(): number;

  // after every cleanup
  protected abstract getOriginBlock(): bigint;

  // Default batch size before archive growth and timeout retries.
  protected abstract getBatchBlockSize(): bigint;

  // Returns events that should be processed
  protected abstract getEventTypes(): EventType[];

  // Returns address or list of addresses from which indexed logs should originate
  protected abstract getOriginAddresses(): Address | Address[] | undefined;

  // Remove indexed data when version changes
  protected abstract cleanup(tx: TransactionContext): Promise<void>;

  // save them
  protected abstract getChanges(
    logs: LogsForEvents<EventType>,
  ): Changes | Promise<Changes>;

  // Save changes to the DB
  protected abstract updateDb(
    tx: TransactionContext,
    changes: Changes,
  ): Promise<void>;

  protected getArchiveNodeThreshold(): bigint {
    return 1920n;
  }

  protected getRetryTimeoutMs(): number {
    return 60000; // 60 seconds
  }

  protected getMaxTimeoutRetries(): number {
    return 10;
  }

  private async executeBatchWithTimeoutRetries(
    timeoutCount: number,
  ): Promise<boolean> {
    try {
      return await this.executeBatchWithMetrics(timeoutCount);
    } catch (error) {
      if (!(error instanceof TimeoutError)) {
        throw error;
      }

      const maxTimeouts = this.getMaxTimeoutRetries();

      if (timeoutCount >= maxTimeouts) {
        throw error;
      }

      const nextTimeoutCount = timeoutCount + 1;

      this.logger.warn(
        `Request timed out (${nextTimeoutCount}/${maxTimeouts}). Retrying with lower batch size.`,
      );

      return this.executeBatchWithTimeoutRetries(nextTimeoutCount);
    }
  }

  private async executeBatchWithMetrics(
    timeoutCount: number,
  ): Promise<boolean> {
    const rpcMetrics = this.rpcMetricsContext.empty();
    const batchMetrics: IndexerBatchMetrics = {};
    const startTime = performance.now();
    let error: unknown;
    let keepRunning = false;

    try {
      keepRunning = await this.rpcMetricsContext.run(rpcMetrics, () =>
        this.executeBatch(timeoutCount, batchMetrics),
      );

      return keepRunning;
    } catch (caught) {
      error = caught;
      throw caught;
    } finally {
      const context = {
        event: 'indexer.batch.result',
        indexer: this.getName(),
        batchStartEpoch: batchMetrics.fromBlock?.toString(),
        batchEndEpoch: batchMetrics.toBlock?.toString(),
        batchBlockSize: batchMetrics.batchBlockSize?.toString(),
        nodeType: batchMetrics.nodeType,
        timeoutCount,
        error: !!error,
        keepRunning,
        totalDurationMs: performance.now() - startTime,
        changesReadDurationMs: batchMetrics.changesReadDurationMs,
        changesWriteDurationMs: batchMetrics.changesWriteDurationMs,
        rpcCalls: rpcMetrics.totalCallsCount,
        rpcTotalDurationMs: rpcMetrics.totalCallsDurationMs,
        rpcCallAverageDurationMs: rpcMetrics.averageCallDurationMs,
        rpcByMethod: rpcMetrics.rpcCallsByMethod,
      } satisfies IndexerBatchResultContext;

      if (error) {
        this.logger.error(context, 'Indexer batch attempt failed');
      } else {
        this.logger.log(context, 'Indexer batch completed');
      }
    }
  }

  private async executeBatch(
    timeoutCount: number,
    batchMetrics: IndexerBatchMetrics,
  ): Promise<boolean> {
    const startDate = DateTime.now().toUTC();
    const chainId = BigInt(this.configService.get('PO_REP_CHAIN_ID'));
    const runner = this.getName();
    const version = this.getVersion();

    const [recentHead, lastRun] = await Promise.all([
      this.recentNodeClient.getBlockNumber(),
      this.queryBuilder
        .selectFrom('filecoin_indexer_run')
        .selectAll()
        .where('chainId', '=', chainId.toString())
        .where('runner', '=', runner)
        .where('version', '=', version)
        .orderBy('date', 'desc')
        .executeTakeFirst(),
    ]);

    // Starting epoch selection
    const versionChanged = !lastRun || lastRun.version !== version;
    const fromBlock = versionChanged
      ? this.getOriginBlock()
      : BigInt(lastRun.blockEnd) + 1n;

    batchMetrics.fromBlock = fromBlock;

    // Node selection
    const shouldUseArchiveNode =
      recentHead - fromBlock >= this.getArchiveNodeThreshold();

    const selectedNode = shouldUseArchiveNode
      ? this.archiveNodeClient
      : this.recentNodeClient;

    batchMetrics.nodeType = shouldUseArchiveNode ? 'archive' : 'recent';

    // Block finality check
    const finalizedHeightMaxDifference = this.configService.get(
      'FINALIZED_HEIGHT_MAX_DIFFERENCE',
      { infer: true },
    );

    const [currentHeight, finalizedHeight] = await Promise.all([
      selectedNode.getBlockNumber(),
      selectedNode.filecoin
        .chainGetFinalizedTipSet()
        .then((r) => BigInt(r.Height)),
    ]);

    const maxToBlock =
      typeof finalizedHeightMaxDifference === 'bigint'
        ? maxBigInt(
            finalizedHeight,
            currentHeight - finalizedHeightMaxDifference,
          )
        : finalizedHeight;

    if (fromBlock > maxToBlock) {
      // Return if already indexed to finalized tipset
      this.logger.log('Nothing to index.');
      return false;
    }

    // Ending epoch selection
    const baseBatchBlockSize =
      this.configService.get(
        shouldUseArchiveNode
          ? 'PO_REP_ARCHIVE_NODE_BATCH_BLOCK_SIZE'
          : 'PO_REP_RECENT_NODE_BATCH_BLOCK_SIZE',
        { infer: true },
      ) ?? this.getBatchBlockSize();

    // Double empty archive batches and recover from retries below the base size.
    let targetSize = baseBatchBlockSize;
    if (shouldUseArchiveNode && !versionChanged) {
      const lastSize =
        BigInt(lastRun.blockEnd) - BigInt(lastRun.blockStart) + 1n;
      const shouldGrow =
        lastRun.eventsCount === 0 || lastSize < baseBatchBlockSize;
      targetSize = shouldGrow ? lastSize * 2n : lastSize;
    }

    // Limit the range before halving so a retry never repeats a clipped range.
    const availableBlocks = maxToBlock - fromBlock + 1n;
    const initialSize =
      targetSize < availableBlocks ? targetSize : availableBlocks;
    const batchBlockSize = maxBigInt(
      1n,
      initialSize / 2n ** BigInt(timeoutCount),
    );

    batchMetrics.batchBlockSize = batchBlockSize;
    const toBlock = fromBlock + batchBlockSize - 1n;

    batchMetrics.toBlock = toBlock;

    // Logs retrieval
    this.logger.log(
      `Fetching logs in block range [${fromBlock.toString()}-${toBlock.toString()}] ` +
        `(${batchBlockSize} blocks, ${currentHeight - toBlock} behind live) ` +
        `using ${shouldUseArchiveNode ? '"Archive Node"' : '"Recent Node"'}`,
    );

    const readStart = performance.now();
    const logs = await selectedNode.getLogs({
      address: this.getOriginAddresses(),
      events: this.getEventTypes(),
      fromBlock: fromBlock,
      toBlock: toBlock,
    });

    const logsSorted = this.sortLogs(logs);

    // DB Updates
    const changes = await this.getChanges(logsSorted);
    batchMetrics.changesReadDurationMs = performance.now() - readStart;

    const writeStart = performance.now();
    await this.queryBuilder.transaction().execute(async (tx) => {
      if (versionChanged) {
        await this.cleanup(tx);
      }

      await this.updateDb(tx, changes);

      await tx
        .insertInto('filecoin_indexer_run')
        .values({
          date: startDate.toISO(),
          chainId: chainId.toString(),
          runner: runner,
          version: version,
          blockStart: fromBlock.toString(),
          blockEnd: toBlock.toString(),
          eventsCount: logs.length,
        })
        .execute();
    });

    batchMetrics.changesWriteDurationMs = performance.now() - writeStart;

    // Sync exhaustion
    const keepRunning = recentHead !== toBlock;

    this.logger.log(
      keepRunning
        ? `Indexed ${logs.length} logs up to block ${toBlock.toString()}. Scheduling another run.`
        : `Finished indexing ${logs.length} logs.`,
    );

    return keepRunning;
  }

  private sortLogs<T extends Log>(logs: T[]): T[] {
    return [...logs].sort((a, b) => {
      const blockOrder = compareNullableNumber(
        a.blockNumber,
        b.blockNumber,
        'asc',
      );
      if (blockOrder !== 0) return blockOrder;

      const transactionOrder = compareNullableNumber(
        a.transactionIndex,
        b.transactionIndex,
        'asc',
      );
      if (transactionOrder !== 0) return transactionOrder;

      return compareNullableNumber(a.logIndex, b.logIndex, 'asc');
    });
  }
}
