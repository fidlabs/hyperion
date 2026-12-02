import { Logger } from '@nestjs/common';
import {
  createPublicClient,
  extractChain,
  http,
  HttpTransport,
  rpcSchema,
} from 'viem';
import z from 'zod';
import {
  FILECOIN_INDEXER_CONFIG_SCHEMA,
  FILECOIN_SUPPORTED_CHAINS,
} from './filecoin-indexer.constants';
import {
  FilecoinRpcSchema,
  FilecoinIndexerConfig,
  FilecoinPublicClient,
} from './filecoin-indexer.types';
import { RpcMetricsContext } from './rpc-metrics-context.service';

type SupportedChainId = (typeof FILECOIN_SUPPORTED_CHAINS)[number]['id'];

const rpcLogger = new Logger('RpcRequest');

export interface GetClientForChainOptions {
  chainId: number;
  rpcUrl?: string | null;
  authToken?: string | null;
  rpcMetricsContext: RpcMetricsContext;
}

const filecoinRpcSchema = rpcSchema<FilecoinRpcSchema>();

function assertIsSupportedChainId(
  chainId: number,
): asserts chainId is SupportedChainId {
  const isSupported = FILECOIN_SUPPORTED_CHAINS.map(
    (chain) => chain.id as number,
  ).includes(chainId);

  if (!isSupported) {
    throw new TypeError(`Unsupported Filecoin chain id: "${chainId}"`);
  }
}

function withRpcMetrics(
  transport: HttpTransport,
  rpcMetricsContext: RpcMetricsContext,
): HttpTransport {
  return (parameters) => {
    const instance = transport(parameters);
    const request: typeof instance.request = async (args, options) => {
      const metrics = rpcMetricsContext.current();
      const startTime = performance.now();

      try {
        return await instance.request(args, options);
      } finally {
        if (metrics) {
          const requestDurationMs = performance.now() - startTime;
          metrics.totalCallsCount++;
          metrics.totalCallsDurationMs += requestDurationMs;
          metrics.averageCallDurationMs =
            metrics.totalCallsDurationMs / metrics.totalCallsCount;

          const methodMetrics = (metrics.rpcCallsByMethod[args.method] ??= {
            count: 0,
            totalDurationMs: 0,
            averageDurationMs: 0,
          });

          methodMetrics.count++;
          methodMetrics.totalDurationMs += requestDurationMs;
          methodMetrics.averageDurationMs =
            methodMetrics.totalDurationMs / methodMetrics.count;
        }
      }
    };

    return { ...instance, request };
  };
}

function withGetLogsRetryCount(
  transport: HttpTransport,
  retryCount: number,
): HttpTransport {
  return (parameters) => {
    const instance = transport(parameters);
    const request: typeof instance.request = (args, options) => {
      return instance.request(
        args,
        args.method === 'eth_getLogs' ? { ...options, retryCount } : options,
      );
    };

    return { ...instance, request };
  };
}

export function createClientForChainOrThrow({
  chainId,
  rpcUrl,
  authToken,
  rpcMetricsContext,
}: GetClientForChainOptions): FilecoinPublicClient {
  assertIsSupportedChainId(chainId);

  const chain = extractChain({
    chains: FILECOIN_SUPPORTED_CHAINS,
    id: chainId,
  });
  const httpTransport = http(rpcUrl ?? undefined, {
    fetchOptions:
      typeof authToken === 'string' && authToken !== ''
        ? {
            headers: {
              Authorization: `Bearer ${authToken}`,
            },
          }
        : undefined,
    onFetchRequest: (request, init) => {
      rpcLogger.debug({ url: request.url, body: init.body }, 'RPC request');
    },
    timeout: 60_000,
  });
  const transport = withRpcMetrics(
    withGetLogsRetryCount(httpTransport, 1),
    rpcMetricsContext,
  );

  const client = createPublicClient({
    chain: chain,
    transport,
    rpcSchema: filecoinRpcSchema,
  }).extend((client) => ({
    filecoin: {
      chainGetFinalizedTipSet() {
        return client.request({
          method: 'Filecoin.ChainGetFinalizedTipSet',
          params: [],
        });
      },
    },
  })) as unknown as FilecoinPublicClient;

  return client;
}

export function validateFilecoinIndexerConfig(
  config: Record<string, unknown>,
): FilecoinIndexerConfig {
  const result = FILECOIN_INDEXER_CONFIG_SCHEMA.safeParse(config);

  if (!result.success) {
    throw new TypeError(
      `Invalid Filecoin indexer config provided:\n\n${z.prettifyError(result.error)}`,
    );
  }

  return result.data;
}
