import { CID } from 'multiformats/cid';
import { type Address, isAddress, type Chain } from 'viem';
import { filecoin, filecoinCalibration } from 'viem/chains';
import z from 'zod';

const evmAddress = z.custom<Address>((value) => {
  return typeof value === 'string' && isAddress(value);
}, 'Invalid EVM address');

const cid = z.custom<string>((value) => {
  if (typeof value !== 'string') {
    return false;
  }

  try {
    CID.parse(value);
    return true;
  } catch {
    return false;
  }
}, 'Invalid CID');

export const RECENT_NODE_CLIENT = 'PO_REP_RECENT_NODE_CLIENT';
export const ARCHIVE_NODE_CLIENT = 'PO_REP_ARCHIVE_NODE_CLIENT';

// Block in which PoRep v2 contracts were deployed
export const PO_REP_ORIGIN_BLOCK = 6337724n;

// Block in which FilecoinPayV1 contract was deployed
export const FILECOIN_PAY_ORIGIN_BLOCK = 5421337n;

export const PO_REP_SUPPORTED_CHAINS = [
  filecoin,
  filecoinCalibration,
] as const satisfies Chain[];

export const PO_REP_CONFIG_SCHEMA = z.object({
  PO_REP_CHAIN_ID: z.coerce.number(),
  PO_REP_ARCHIVE_RPC_URL: z.url(),
  PO_REP_ARCHIVE_RPC_AUTH_TOKEN: z.string().nullish(),
  PO_REP_RECENT_RPC_URL: z.url().nullish(),
  PO_REP_RECENT_RPC_AUTH_TOKEN: z.string().nullish(),
  PO_REP_RECENT_NODE_BATCH_BLOCK_SIZE: z.coerce.bigint().min(1n).nullish(),
  PO_REP_ARCHIVE_NODE_BATCH_BLOCK_SIZE: z.coerce.bigint().min(1n).nullish(),
  PO_REP_MARKET_CONTRACT_ADDRESS: evmAddress,
  SP_REGISTRY_CONTRACT_ADDRESS: evmAddress,
  FILECOIN_PAY_CONTRACT_ADDRESS: evmAddress,
  FWSS_PROXY_CONTRACT_ADDRESS: evmAddress,
  FINALIZED_HEIGHT_MAX_DIFFERENCE: z.coerce
    .bigint()
    .min(0n)
    .max(900n)
    .nullish(),
  PO_REP_SLA_TARGET: z.coerce.number().min(0).max(1).default(0.95),
});

export const DEAL_MANIFEST_PIECE_SCHEMA = z.object({
  pieceCid: cid,
});

export const DEAL_MANIFEST_PIECES_LIST_SCHEMA = z.array(
  DEAL_MANIFEST_PIECE_SCHEMA,
);

export const DEAL_MANIFEST_NESTED_SCHEMA = z
  .array(
    z.object({
      pieces: DEAL_MANIFEST_PIECES_LIST_SCHEMA,
    }),
  )
  .length(1);

export const DEAL_MANIFEST_SCHEMA = z.union([
  DEAL_MANIFEST_PIECES_LIST_SCHEMA,
  DEAL_MANIFEST_NESTED_SCHEMA,
]);
