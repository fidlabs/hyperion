import { HttpTransport, PublicClient } from 'viem';
import z from 'zod';
import {
  FILECOIN_INDEXER_CONFIG_SCHEMA,
  FILECOIN_SUPPORTED_CHAINS,
} from './filecoin-indexer.constants';

type SupportedChain = (typeof FILECOIN_SUPPORTED_CHAINS)[number];

type FilecoinCid = {
  '/': string;
};

type FilecoinFinalizedTipset = {
  Cids: FilecoinCid[];
  Blocks: unknown[];
  Height: number;
};

export type FilecoinRpcSchema = [
  {
    Method: 'Filecoin.ChainGetFinalizedTipSet';
    Parameters: [];
    ReturnType: FilecoinFinalizedTipset;
  },
];

type FilecoinActions = {
  filecoin: {
    chainGetFinalizedTipSet: () => Promise<FilecoinFinalizedTipset>;
  };
};

export type FilecoinPublicClient = PublicClient<
  HttpTransport,
  SupportedChain,
  undefined,
  FilecoinRpcSchema
> &
  FilecoinActions;

export interface RpcMetrics {
  totalCallsCount: number;
  totalCallsDurationMs: number;
  averageCallDurationMs: number;
  rpcCallsByMethod: Record<
    string,
    {
      count: number;
      totalDurationMs: number;
      averageDurationMs: number;
    }
  >;
}

export interface IndexerBatchMetrics {
  fromBlock?: bigint;
  toBlock?: bigint;
  batchBlockSize?: bigint;
  nodeType?: 'archive' | 'recent';
  changesReadDurationMs?: number;
  changesWriteDurationMs?: number;
}

export interface IndexerBatchResultContext {
  event: 'indexer.batch.result';
  indexer: string;
  batchStartEpoch?: string;
  batchEndEpoch?: string;
  batchBlockSize?: string;
  nodeType?: 'archive' | 'recent';
  timeoutCount: number;
  error: boolean;
  keepRunning: boolean;
  totalDurationMs: number;
  changesReadDurationMs?: number;
  changesWriteDurationMs?: number;
  rpcCalls: number;
  rpcTotalDurationMs: number;
  rpcCallAverageDurationMs: number;
  rpcByMethod: RpcMetrics['rpcCallsByMethod'];
}

export type FilecoinIndexerConfig = z.infer<
  typeof FILECOIN_INDEXER_CONFIG_SCHEMA
>;
