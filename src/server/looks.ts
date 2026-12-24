"use server";

import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { db } from "@/db";
import { blocks, looks, outfitEvents } from "@/db/schema";
import { outfitBlockIds, type Outfit } from "@/domain";
import { dayKey } from "@/lib/day";
import { requireUser } from "@/lib/session";
import { getTimeZone } from "@/lib/timezone";
import { refreshTasteAfterEvent } from "@/server/taste-core";
import { ownedContext, rowToLook, type Look } from "@/server/looks-queries";
import {
  slotsMatchCategories,
  unknownBlockIds,
  validateLookName,
  validateSaveLookInput,
} from "@/server/looks-validate";

export type LookResult = { ok: true; look: Look } | { ok: false; errors: string[] };
export type LookActionResult = { ok: true } | { ok: false; errors: string[] };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const NOT_FOUND = ["Look not found"];

function revalidate() {
  revalidatePath("/looks");
}

/** The snapshot stored on every outfit event, so phase 3 can learn from it. */
function snapshotOf(look: Look): Outfit {
  return {
    id: look.id,
    name: look.name,
    slots: look.slots,
    why: look.why,
    tip: look.tip ?? undefined,
  };
}

function sameSlots(a: Outfit["slots"], b: Outfit["slots"]): boolean {
  const key = (slots: Outfit["slots"]) => [...outfitBlockIds(slots)].sort().join();
  return key(a) === key(b);
}

/**
 * Saves an outfit as a look and records a "saved" feedback event. The outfit
 * may come from a generation or be put together by hand; either way every
 * block in it must belong to the signed-in user and sit in a slot of its kind.
 *
 * One outfit id is one look. Saving it again returns the look that is already
 * there, with its pieces brought up to date if one was swapped since.
 */
export async function saveLook(input: unknown): Promise<LookResult> {
  const currentUser = await requireUser();
  const parsed = validateSaveLookInput(input);
  if (!parsed.ok) return parsed;

  const { outfit, occasion, weather } = parsed.value;
  const ids = outfitBlockIds(outfit.slots);

  const owned = await db
    .select({ id: blocks.id, category: blocks.category })
    .from(blocks)
    .where(and(eq(blocks.userId, currentUser.id), inArray(blocks.id, ids)));

  const missing = unknownBlockIds(
    outfit.slots,
    owned.map((row) => row.id),
  );
  if (missing.length) return { ok: false, errors: ["That outfit uses pieces that are not in your closet"] };
  if (!slotsMatchCategories(outfit.slots, new Map(owned.map((row) => [row.id, row.category])))) {
    return { ok: false, errors: ["One of those pieces is in the wrong place"] };
  }

  const { styleId, generationId } = await ownedContext(currentUser.id, parsed.value);
  const outfitId = outfit.id || null;

  const { look, isNew } = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(looks)
      .values({
        userId: currentUser.id,
        name: outfit.name,
        slots: outfit.slots,
        why: outfit.why,
        tip: outfit.tip,
        styleId,
        occasion,
        weather,
        generationId,
        outfitId,
      })
      .onConflictDoNothing({
        target: [looks.userId, looks.outfitId],
        where: sql`archived_at is null and outfit_id is not null`,
      })
      .returning();

    if (!row) {
      const [existing] = await tx
        .select()
        .from(looks)
        .where(
          and(
            eq(looks.userId, currentUser.id),
            eq(looks.outfitId, outfit.id),
            isNull(looks.archivedAt),
          ),
        )
        .for("update");
      if (!existing) return { look: null, isNew: false };
      if (sameSlots(existing.slots as Outfit["slots"], outfit.slots)) {
        return { look: rowToLook(existing), isNew: false };
      }
      const [changed] = await tx
        .update(looks)
        .set({ slots: outfit.slots, updatedAt: new Date() })
        .where(eq(looks.id, existing.id))
        .returning();
      return { look: rowToLook(changed), isNew: false };
    }

    const saved = rowToLook(row);
    await tx.insert(outfitEvents).values({
      userId: currentUser.id,
      type: "saved",
      outfit: snapshotOf(saved),
      styleId,
      occasion,
      generationId,
      lookId: saved.id,
    });
    return { look: saved, isNew: true };
  });
  // Removed in the moment between the insert and the read.
  if (!look) return { ok: false, errors: ["Could not save this look. Try again."] };

  // Phase 3 (taste memory): learn from the "saved" event after the response is sent.
  if (isNew) after(() => refreshTasteAfterEvent(currentUser.id, look.styleId));

  revalidate();
  return { ok: true, look };
}

export async function renameLook(id: string, name: unknown): Promise<LookResult> {
  const currentUser = await requireUser();
  const parsed = validateLookName(name);
  if (!parsed.ok) return parsed;
  if (!UUID_RE.test(id)) return { ok: false, errors: NOT_FOUND };

  const [row] = await db
    .update(looks)
    .set({ name: parsed.value, updatedAt: new Date() })
    .where(and(eq(looks.id, id), eq(looks.userId, currentUser.id), isNull(looks.archivedAt)))
    .returning();

  if (!row) return { ok: false, errors: NOT_FOUND };

  revalidate();
  revalidatePath(`/looks/${id}`);
  return { ok: true, look: rowToLook(row) };
}

/** Removes a look from the grid and records an "unsaved" event. */
export async function archiveLook(id: string): Promise<LookActionResult> {
  const currentUser = await requireUser();
  if (!UUID_RE.test(id)) return { ok: false, errors: NOT_FOUND };

  const removed = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(looks)
      .set({ archivedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(looks.id, id), eq(looks.userId, currentUser.id), isNull(looks.archivedAt)))
      .returning();
    if (!row) return null;

    const look = rowToLook(row);
    await tx.insert(outfitEvents).values({
      userId: currentUser.id,
      type: "unsaved",
      outfit: snapshotOf(look),
      styleId: look.styleId,
      occasion: look.occasion,
      generationId: look.generationId,
      lookId: look.id,
    });
    return look;
  });

  if (!removed) return { ok: false, errors: NOT_FOUND };

  // Phase 3 (taste memory): learn from the "unsaved" event after the response is sent.
  after(() => refreshTasteAfterEvent(currentUser.id, removed.styleId));

  revalidate();
  revalidatePath(`/looks/${id}`);
  return { ok: true };
}

/**
 * Marks a look as worn today: bumps the count and records a "worn" event. Once
 * per calendar day where the person is; again on the same day changes nothing.
 */
export async function markWorn(id: string): Promise<LookResult> {
  const currentUser = await requireUser();
  if (!UUID_RE.test(id)) return { ok: false, errors: NOT_FOUND };

  const now = new Date();
  const timeZone = await getTimeZone();
  const result = await db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(looks)
      .where(and(eq(looks.id, id), eq(looks.userId, currentUser.id), isNull(looks.archivedAt)))
      .for("update");
    if (!current) return null;
    if (current.lastWornAt && dayKey(current.lastWornAt, timeZone) === dayKey(now, timeZone)) {
      return { look: rowToLook(current), isNew: false };
    }

    const [row] = await tx
      .update(looks)
      .set({ wornCount: sql`${looks.wornCount} + 1`, lastWornAt: now, updatedAt: now })
      .where(eq(looks.id, current.id))
      .returning();

    const look = rowToLook(row);
    await tx.insert(outfitEvents).values({
      userId: currentUser.id,
      type: "worn",
      outfit: snapshotOf(look),
      styleId: look.styleId,
      occasion: look.occasion,
      generationId: look.generationId,
      lookId: look.id,
    });
    return { look, isNew: true };
  });

  if (!result) return { ok: false, errors: NOT_FOUND };
  const { look: worn, isNew } = result;
  if (!isNew) return { ok: true, look: worn };

  // Phase 3 (taste memory): learn from the "worn" event after the response is sent.
  after(() => refreshTasteAfterEvent(currentUser.id, worn.styleId));

  revalidate();
  revalidatePath(`/looks/${id}`);
  return { ok: true, look: worn };
}

/** Takes back today's "worn" on a look, for the tap that was a mistake. */
export async function undoWorn(id: string): Promise<LookResult> {
  const currentUser = await requireUser();
  if (!UUID_RE.test(id)) return { ok: false, errors: NOT_FOUND };

  const timeZone = await getTimeZone();
  const today = dayKey(new Date(), timeZone);
  const look = await db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(looks)
      .where(and(eq(looks.id, id), eq(looks.userId, currentUser.id)))
      .for("update");
    if (!current) return null;

    const [last, before] = await tx
      .select({ id: outfitEvents.id, createdAt: outfitEvents.createdAt })
      .from(outfitEvents)
      .where(and(eq(outfitEvents.userId, currentUser.id), eq(outfitEvents.lookId, id), eq(outfitEvents.type, "worn")))
      .orderBy(desc(outfitEvents.createdAt))
      .limit(2);
    if (!last || dayKey(last.createdAt, timeZone) !== today) return rowToLook(current);

    await tx.delete(outfitEvents).where(eq(outfitEvents.id, last.id));
    const [row] = await tx
      .update(looks)
      .set({
        wornCount: sql`greatest(${looks.wornCount} - 1, 0)`,
        lastWornAt: before?.createdAt ?? null,
        updatedAt: new Date(),
      })
      .where(eq(looks.id, id))
      .returning();
    return rowToLook(row);
  });

  if (!look) return { ok: false, errors: NOT_FOUND };
  revalidate();
  revalidatePath(`/looks/${id}`);
  return { ok: true, look };
}
