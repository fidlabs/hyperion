import z from 'zod';
import {
  DEAL_MANIFEST_PIECE_SCHEMA,
  DEAL_MANIFEST_SCHEMA,
} from './deal-manifest.schema';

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
