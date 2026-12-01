import { HttpTransport, PublicClient } from 'viem';
import z from 'zod';
import {
  DEAL_MANIFEST_PIECE_SCHEMA,
  DEAL_MANIFEST_SCHEMA,
  PO_REP_CONFIG_SCHEMA,
  PO_REP_SUPPORTED_CHAINS,
} from './po-rep-indexer.constants';

type SupportedChain = (typeof PO_REP_SUPPORTED_CHAINS)[number];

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

export type PoRepPublicClient = PublicClient<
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

export type PoRepConfig = z.infer<typeof PO_REP_CONFIG_SCHEMA>;

export type DealManifest = z.infer<typeof DEAL_MANIFEST_SCHEMA>;
export type DealManifestPiece = z.infer<typeof DEAL_MANIFEST_PIECE_SCHEMA>;

type DealManifestResultBase = {
  dealId: bigint;
  manifestLocation: string;
};

export type DealManifestSuccessResult = DealManifestResultBase & {
  success: true;
  data: {
    manifestContent: DealManifest;
    cached: boolean;
  };
  error?: never;
};

type DealManifestErrorResult = DealManifestResultBase & {
  success: false;
  data?: never;
  error: unknown;
};

export type DealManifestResult =
  DealManifestSuccessResult | DealManifestErrorResult;
