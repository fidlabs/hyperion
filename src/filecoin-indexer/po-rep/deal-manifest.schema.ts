import { CID } from 'multiformats/cid';
import z from 'zod';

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
