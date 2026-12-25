"use server";

import { IDEMPOTENCY_KEY_RE } from "@/lib/api/idempotency";
import { requireUser } from "@/lib/session";
import {
  archiveBlockForUser,
  createBlocksForUser,
  deleteBlockForUser,
  restoreBlockForUser,
  revalidateCloset,
  settleSaveForUser,
  updateBlockForUser,
  type CreateBlocksResult,
  type RestoreBlockResult,
  type UpdateBlockResult,
} from "@/server/blocks-core";

/**
 * The closet's writes as server actions. All the work lives in
 * `blocks-core.ts`, which the REST handlers under `/api/v1` share; these
 * wrappers add the session and the cache invalidation the web app needs.
 */

/** The web saves its cart in batches of this many; the native app sends one save with a key. */
const MAX_BLOCKS_PER_CALL = 60;

/** `key` names the save, so that `settleBlocks` can find out what became of it when the answer is lost. */
export async function createBlocks(inputs: unknown[], key: string): Promise<CreateBlocksResult> {
  const currentUser = await requireUser();
  if (!Array.isArray(inputs)) return { created: [], failed: [] };
  if (inputs.length > MAX_BLOCKS_PER_CALL) {
    const errors = [`Add up to ${MAX_BLOCKS_PER_CALL} pieces at a time.`];
    return { created: [], failed: inputs.map((_, index) => ({ index, errors })) };
  }
  const idempotencyKey = typeof key === "string" && IDEMPOTENCY_KEY_RE.test(key) ? key : undefined;
  const outcome = await createBlocksForUser(currentUser.id, inputs, { idempotencyKey });
  // The app's own screens are never refused here: only input nested too deep, or a key used for something else.
  const result = outcome.ok
    ? outcome.result
    : { created: [], failed: inputs.map((_, index) => ({ index, errors: ["That could not be read."] })) };
  if (result.created.length > 0) revalidateCloset();
  return result;
}

/** Which pieces of an unanswered save were stored, by position. One still on its way is called off. */
export async function settleBlocks(key: string): Promise<number[]> {
  const currentUser = await requireUser();
  if (typeof key !== "string" || !IDEMPOTENCY_KEY_RE.test(key)) return [];
  const stored = await settleSaveForUser(currentUser.id, key);
  if (stored.length > 0) revalidateCloset();
  return stored;
}

export async function updateBlock(id: string, input: unknown): Promise<UpdateBlockResult> {
  const currentUser = await requireUser();
  const result = await updateBlockForUser(currentUser.id, id, input);
  if (result.ok) revalidateCloset();
  return result;
}

export async function archiveBlock(id: string): Promise<{ ok: boolean }> {
  const currentUser = await requireUser();
  const result = await archiveBlockForUser(currentUser.id, id);
  if (result.ok) revalidateCloset();
  return result;
}

export async function restoreBlock(id: string): Promise<RestoreBlockResult> {
  const currentUser = await requireUser();
  const result = await restoreBlockForUser(currentUser.id, id);
  if (result.ok) revalidateCloset();
  return result;
}

export async function deleteBlock(id: string): Promise<{ ok: boolean }> {
  const currentUser = await requireUser();
  const result = await deleteBlockForUser(currentUser.id, id);
  if (result.ok) revalidateCloset();
  return result;
}
