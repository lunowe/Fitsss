import "server-only";

import { createHash } from "node:crypto";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { apiIdempotency, blocks, user } from "@/db/schema";
import {
  applyCatalogExtension,
  derive,
  type Block,
  type BlockInput,
  validateBlockInput,
} from "@/domain";
import { isUuid } from "@/lib/llm/generation-request";
import { rowToBlock } from "@/server/blocks-queries";
import { loadCatalogExtension } from "@/server/catalog-queries";

/**
 * The closet's writes, taking the user explicitly.
 *
 * Split out of `blocks.ts` so that both transports can share them: the server
 * actions the web app calls, and the REST handlers under `/api/v1` that the
 * native app calls. Everything session-shaped — `requireUser`,
 * `revalidatePath` — belongs to the caller, not here.
 */

export type CreateBlocksResult = {
  created: Block[];
  failed: { index: number; errors: string[] }[];
};

export type CreateBlocksOutcome =
  | { ok: true; result: CreateBlocksResult; replayed: boolean }
  | { ok: false; reason: "key-reused" | "too-many" | "unreadable" };

/**
 * The request hash a key gets when a client abandons it (see
 * `abandonSaveForUser`): no real request hashes to this, so a late send
 * with the key is refused instead of stored.
 */
const ABANDONED = "abandoned";

/** Active pieces one closet can hold; archived ones do not count. */
export const MAX_ACTIVE_BLOCKS = 400;
const CLOSET_FULL = `A closet holds ${MAX_ACTIVE_BLOCKS} pieces. Archive some to make room.`;

/** The most pieces one save may hold: no real cart is bigger than a whole closet. */
export const MAX_BATCH = MAX_ACTIVE_BLOCKS;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Room left in the closet. Locks the user row, so parallel adds take turns. */
async function roomLeft(tx: Tx, userId: string): Promise<number> {
  await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for("no key update");
  const active = await tx.$count(blocks, and(eq(blocks.userId, userId), isNull(blocks.archivedAt)));
  return MAX_ACTIVE_BLOCKS - active;
}

export type UpdateBlockResult =
  | { ok: true; block: Block }
  | { ok: false; errors: string[] };

/** The screens that show closet contents, invalidated after any write. */
export function revalidateCloset() {
  revalidatePath("/closet");
}

/**
 * Column values for an input. Every nullable attribute is written explicitly,
 * `null` when absent: an update replaces the whole piece, and Drizzle leaves
 * columns set to `undefined` untouched, which would keep a cleared nickname
 * or material while the derived label and warmth assume it is gone.
 */
function toColumnValues(input: BlockInput, userId: string) {
  const derived = derive(input);
  return {
    userId,
    typeId: input.typeId,
    category: derived.category,
    color: input.color,
    secondaryColor: input.secondaryColor ?? null,
    fit: input.fit ?? null,
    variant: input.variant ?? null,
    material: input.material ?? null,
    pattern: input.pattern,
    patternColor: input.patternColor ?? null,
    weight: input.weight ?? null,
    effectiveWeight: derived.effectiveWeight,
    quantity: input.quantity,
    nickname: input.nickname ?? null,
    notes: input.notes ?? null,
    warmth: derived.warmth,
    formality: derived.formality,
    seasons: derived.seasons,
    label: derived.label,
  };
}

/**
 * Validates and derives against the user's catalog.
 *
 * The catalog registry is process-global (see `applyCatalogExtension`), so
 * the extension is applied and used in one synchronous stretch: no other
 * request can swap in its own catalog between the two.
 */
async function prepare(userId: string, inputs: unknown[]) {
  const extension = await loadCatalogExtension(userId);
  applyCatalogExtension(extension);

  const failed: CreateBlocksResult["failed"] = [];
  const values: ReturnType<typeof toColumnValues>[] = [];
  /** Where each of `values` was in the input. */
  const indexes: number[] = [];
  inputs.forEach((input, index) => {
    const result = validateBlockInput(input);
    if (result.ok) {
      values.push(toColumnValues(result.value, userId));
      indexes.push(index);
    } else failed.push({ index, errors: result.errors });
  });
  return { values, indexes, failed };
}

/**
 * JSON with object keys sorted at every level, so "the same request" means the
 * same values, whatever order a client's encoder writes the keys in.
 */
function canonicalJson(value: unknown, depth = 0): string {
  if (depth > 16) throw new RangeError("nested too deep");
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item, depth + 1)).join(",")}]`;
  if (value !== null && typeof value === "object") {
    // `null` and a missing key mean the same to validation, so they hash the same.
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined && v !== null)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v, depth + 1)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** What a save with this key stored, or null when no save with it was committed (yet). */
export async function findSaveForUser(userId: string, key: string): Promise<CreateBlocksResult | null> {
  const row = await findSaveRow(userId, key);
  return (row?.response as CreateBlocksResult | undefined) ?? null;
}

/**
 * Settles a save whose answer a client never got, for good: either what it
 * stored, or null and a promise that it never will.
 *
 * A plain lookup is not enough: a 404 only means "not committed yet", and a
 * request still on its way (a slow network, a proxy holding it) would store
 * after the client had put the pieces back. So the key is claimed here: an
 * abandoned marker is inserted, and any later send with the key is refused.
 * A first send still running holds the key in its transaction; the insert
 * waits for it and then sees what it committed.
 */
export async function abandonSaveForUser(userId: string, key: string): Promise<CreateBlocksResult | null> {
  const claimed = await db
    .insert(apiIdempotency)
    .values({ userId, key, requestHash: ABANDONED })
    .onConflictDoNothing()
    .returning({ key: apiIdempotency.key });
  if (claimed.length) return null;

  const row = await findSaveRow(userId, key);
  return (row?.response as CreateBlocksResult | undefined) ?? null;
}

/**
 * Settles a save like `abandonSaveForUser` and says which of its pieces, by
 * their position in it, are in the closet now. One that was stored but thrown
 * out since is not: saving it again is what the person wants.
 */
export async function settleSaveForUser(userId: string, key: string): Promise<number[]> {
  const result = await abandonSaveForUser(userId, key);
  if (!result?.created.length) return [];
  const refused = new Set(result.failed.map((failure) => failure.index));
  const stored = Array.from({ length: result.created.length + refused.size }, (_, index) => index).filter((index) => !refused.has(index));
  const active = await db
    .select({ id: blocks.id })
    .from(blocks)
    .where(and(eq(blocks.userId, userId), isNull(blocks.archivedAt), inArray(blocks.id, result.created.map((block) => block.id))));
  const here = new Set(active.map((block) => block.id));
  return stored.filter((_, at) => here.has(result.created[at].id));
}

async function findSaveRow(userId: string, key: string) {
  const [row] = await db
    .select()
    .from(apiIdempotency)
    .where(and(eq(apiIdempotency.userId, userId), eq(apiIdempotency.key, key)))
    .limit(1);
  return row;
}

/**
 * Saves a batch. With an idempotency key, a repeat of the same request returns
 * the first answer instead of saving again.
 *
 * The key is looked up before anything else, validation included: whether a
 * repeat replays must not depend on whether the input would still validate
 * (the catalog may have changed in between). It is then claimed in the same
 * transaction as the insert, so two concurrent first sends serialize on it
 * and the second replays what the first stored.
 */
export async function createBlocksForUser(
  userId: string,
  inputs: unknown[],
  options: { idempotencyKey?: string } = {},
): Promise<CreateBlocksOutcome> {
  const key = options.idempotencyKey;
  let requestHash: string;
  try {
    requestHash = createHash("sha256").update(canonicalJson(inputs)).digest("hex");
  } catch {
    return { ok: false, reason: "unreadable" };
  }

  if (key) {
    const previous = await findSaveRow(userId, key);
    if (previous) {
      if (previous.requestHash !== requestHash) return { ok: false, reason: "key-reused" };
      return { ok: true, result: previous.response as CreateBlocksResult, replayed: true };
    }
  }

  if (inputs.length > MAX_BATCH) return { ok: false, reason: "too-many" };

  const { values, indexes, failed } = await prepare(userId, inputs);

  if (values.length === 0) {
    // Nothing would be stored, so there is nothing to make idempotent.
    return { ok: true, result: { created: [], failed }, replayed: false };
  }

  // Thrown to take the claimed key back too: with nothing stored, the same
  // save may go through once there is room.
  const full = new Error(CLOSET_FULL);
  const save = db.transaction(async (tx): Promise<CreateBlocksOutcome> => {
    if (key) {
      const claimed = await tx
        .insert(apiIdempotency)
        .values({ userId, key, requestHash })
        .onConflictDoNothing()
        .returning({ key: apiIdempotency.key });

      if (claimed.length === 0) {
        // A concurrent first send committed while this one waited on the key.
        const [previous] = await tx
          .select()
          .from(apiIdempotency)
          .where(and(eq(apiIdempotency.userId, userId), eq(apiIdempotency.key, key)))
          .limit(1);
        if (!previous || previous.requestHash !== requestHash) return { ok: false, reason: "key-reused" };
        return { ok: true, result: previous.response as CreateBlocksResult, replayed: true };
      }
    }

    if ((await roomLeft(tx, userId)) < values.length) throw full;
    const rows = await tx.insert(blocks).values(values).returning();
    const result: CreateBlocksResult = { created: rows.map(rowToBlock), failed };

    if (key) {
      await tx
        .update(apiIdempotency)
        .set({ response: JSON.parse(JSON.stringify(result)) })
        .where(and(eq(apiIdempotency.userId, userId), eq(apiIdempotency.key, key)));
    }
    return { ok: true, result, replayed: false };
  });

  try {
    return await save;
  } catch (error) {
    if (error !== full) throw error;
    const refused = indexes.map((index) => ({ index, errors: [CLOSET_FULL] }));
    return {
      ok: true,
      result: { created: [], failed: [...failed, ...refused].sort((a, b) => a.index - b.index) },
      replayed: false,
    };
  }
}

export async function updateBlockForUser(
  userId: string,
  id: string,
  input: unknown,
): Promise<UpdateBlockResult> {
  const { values, failed } = await prepare(userId, [input]);

  if (failed.length) {
    return { ok: false, errors: failed[0].errors };
  }

  if (!isUuid(id)) {
    return { ok: false, errors: ["Block not found"] };
  }

  const [row] = await db
    .update(blocks)
    .set({ ...values[0], updatedAt: new Date() })
    .where(and(eq(blocks.id, id), eq(blocks.userId, userId)))
    .returning();

  if (!row) {
    return { ok: false, errors: ["Block not found"] };
  }

  return { ok: true, block: rowToBlock(row) };
}

export async function archiveBlockForUser(userId: string, id: string): Promise<{ ok: boolean }> {
  if (!isUuid(id)) return { ok: false };
  const [row] = await db
    .update(blocks)
    .set({ archivedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(blocks.id, id), eq(blocks.userId, userId)))
    .returning({ id: blocks.id });

  return { ok: Boolean(row) };
}

export type RestoreBlockResult = { ok: true } | { ok: false; /** Set when only the lack of room stops it. */ full?: string };

export async function restoreBlockForUser(userId: string, id: string): Promise<RestoreBlockResult> {
  if (!isUuid(id)) return { ok: false };
  return db.transaction(async (tx): Promise<RestoreBlockResult> => {
    const room = await roomLeft(tx, userId);
    const [current] = await tx
      .select({ archivedAt: blocks.archivedAt })
      .from(blocks)
      .where(and(eq(blocks.id, id), eq(blocks.userId, userId)));
    if (!current) return { ok: false };
    // Already back (a retry whose answer was lost): nothing to make room for.
    if (!current.archivedAt) return { ok: true };
    if (room < 1) return { ok: false, full: CLOSET_FULL };
    await tx.update(blocks).set({ archivedAt: null, updatedAt: new Date() }).where(eq(blocks.id, id));
    return { ok: true };
  });
}

export async function deleteBlockForUser(userId: string, id: string): Promise<{ ok: boolean }> {
  if (!isUuid(id)) return { ok: false };
  const [row] = await db
    .delete(blocks)
    .where(and(eq(blocks.id, id), eq(blocks.userId, userId)))
    .returning({ id: blocks.id });

  return { ok: Boolean(row) };
}
