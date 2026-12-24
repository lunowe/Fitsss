"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { blocks, user } from "@/db/schema";
import { derive, type Block, type BlockInput, validateBlockInput } from "@/domain";
import { requireUser } from "@/lib/session";
import { rowToBlock } from "@/server/blocks-queries";

type CreateBlocksResult = {
  created: Block[];
  failed: { index: number; errors: string[] }[];
};

type UpdateBlockResult =
  | { ok: true; block: Block }
  | { ok: false; errors: string[] };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Active pieces one closet can hold; archived ones do not count. */
const MAX_ACTIVE_BLOCKS = 400;
const MAX_BLOCKS_PER_CALL = 60;
const CLOSET_FULL = `A closet holds ${MAX_ACTIVE_BLOCKS} pieces. Archive some to make room.`;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Room left in the closet. Locks the user row, so parallel adds take turns. */
async function roomLeft(tx: Tx, userId: string): Promise<number> {
  await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for("no key update");
  const active = await tx.$count(blocks, and(eq(blocks.userId, userId), isNull(blocks.archivedAt)));
  return MAX_ACTIVE_BLOCKS - active;
}

/** `null`, not `undefined`: drizzle leaves undefined columns out of an update. */
function toInsertValues(input: BlockInput, userId: string) {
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

export async function createBlocks(inputs: unknown[]): Promise<CreateBlocksResult> {
  const currentUser = await requireUser();
  const failed: CreateBlocksResult["failed"] = [];
  const valid: { index: number; value: BlockInput }[] = [];

  if (!Array.isArray(inputs)) return { created: [], failed };
  if (inputs.length > MAX_BLOCKS_PER_CALL) {
    const errors = [`Add up to ${MAX_BLOCKS_PER_CALL} pieces at a time.`];
    return { created: [], failed: inputs.map((_, index) => ({ index, errors })) };
  }

  inputs.forEach((input, index) => {
    const result = validateBlockInput(input);
    if (result.ok) valid.push({ index, value: result.value });
    else failed.push({ index, errors: result.errors });
  });

  if (valid.length === 0) {
    return { created: [], failed };
  }

  const rows = await db.transaction(async (tx) => {
    if ((await roomLeft(tx, currentUser.id)) < valid.length) return null;
    return tx
      .insert(blocks)
      .values(valid.map(({ value }) => toInsertValues(value, currentUser.id)))
      .returning();
  });
  if (!rows) {
    const full = valid.map(({ index }) => ({ index, errors: [CLOSET_FULL] }));
    return { created: [], failed: [...failed, ...full].sort((a, b) => a.index - b.index) };
  }

  revalidatePath("/closet");
  return { created: rows.map(rowToBlock), failed };
}

export async function updateBlock(id: string, input: unknown): Promise<UpdateBlockResult> {
  const currentUser = await requireUser();
  const result = validateBlockInput(input);

  if (!result.ok) {
    return { ok: false, errors: result.errors };
  }

  if (!UUID_RE.test(id)) {
    return { ok: false, errors: ["Block not found"] };
  }

  const [row] = await db
    .update(blocks)
    .set({
      ...toInsertValues(result.value, currentUser.id),
      updatedAt: new Date(),
    })
    .where(and(eq(blocks.id, id), eq(blocks.userId, currentUser.id)))
    .returning();

  if (!row) {
    return { ok: false, errors: ["Block not found"] };
  }

  revalidatePath("/closet");
  return { ok: true, block: rowToBlock(row) };
}

export async function archiveBlock(id: string): Promise<{ ok: boolean }> {
  const currentUser = await requireUser();
  if (!UUID_RE.test(id)) return { ok: false };
  const [row] = await db
    .update(blocks)
    .set({ archivedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(blocks.id, id), eq(blocks.userId, currentUser.id)))
    .returning({ id: blocks.id });

  if (row) revalidatePath("/closet");
  return { ok: Boolean(row) };
}

export async function restoreBlock(id: string): Promise<{ ok: boolean }> {
  const currentUser = await requireUser();
  if (!UUID_RE.test(id)) return { ok: false };
  const row = await db.transaction(async (tx) => {
    if ((await roomLeft(tx, currentUser.id)) < 1) return undefined;
    const [restored] = await tx
      .update(blocks)
      .set({ archivedAt: null, updatedAt: new Date() })
      .where(and(eq(blocks.id, id), eq(blocks.userId, currentUser.id)))
      .returning({ id: blocks.id });
    return restored;
  });

  if (row) revalidatePath("/closet");
  return { ok: Boolean(row) };
}

export async function deleteBlock(id: string): Promise<{ ok: boolean }> {
  const currentUser = await requireUser();
  if (!UUID_RE.test(id)) return { ok: false };
  const [row] = await db
    .delete(blocks)
    .where(and(eq(blocks.id, id), eq(blocks.userId, currentUser.id)))
    .returning({ id: blocks.id });

  if (row) revalidatePath("/closet");
  return { ok: Boolean(row) };
}
