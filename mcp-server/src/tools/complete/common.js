import { z } from 'zod';
import { assertSafeObjectId } from '../../services/backend-client.js';

export const oid = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Must be a valid 24-character ObjectId');
export const pageLimit = {
  page: z.number().int().min(1).optional(),
  limit: z.number().int().min(1).max(50).optional(),
};
export const isoDate = z.string().trim().min(8).max(40);
export const READ_ONLY = { readOnlyHint: true, idempotentHint: true, openWorldHint: false };
export const SELF_WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };

export const id = (value, label) => assertSafeObjectId(value, label);

/** Overlay defined args onto the current record's whitelisted fields (for full-validation PUTs). */
export function mergeFields(current, args, fields) {
  const out = {};
  for (const f of fields) {
    out[f] = args[f] !== undefined ? args[f] : current?.[f];
  }
  return out;
}

export function changedFields(args, skip = []) {
  return Object.fromEntries(
    Object.entries(args).filter(([k, v]) => v !== undefined && !skip.includes(k))
  );
}
