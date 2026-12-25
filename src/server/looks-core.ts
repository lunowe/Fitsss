import "server-only";

import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { after } from "next/server";
import { db } from "@/db";
import { blocks, looks, outfitEvents } from "@/db/schema";
import { outfitBlockIds, type Outfit } from "@/domain";
import { dayKey } from "@/lib/day";
import { ownedRefs } from "@/server/owned-refs";
import { refreshTasteAfterEvent } from "@/server/taste-core";
import { rowToLook, type Look } from "@/server/looks-queries";
import { slotsMatchCategories, unknownBlockIds, validateLookName, validateSaveLookInput } from "@/server/looks-validate";

export type LookResult = { ok: true; look: Look } | { ok: false; errors: string[] };
export type LookActionResult = { ok: true } | { ok: false; errors: string[] };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const NOT_FOUND = ["Look not found"];

/**
 * The looks' writes, taking the user explicitly, shared by the server actions
 * in `looks.ts` and the `/api/v1/looks` handlers. Cache invalidation belongs
 * to the caller; the taste refresh runs here, after the response, for both.
 */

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
 * The same pieces are one look, wherever they were put together: a retry whose
 * first answer was lost, a double tap, or the same fit from Mix and from Today
 * all return the look that is already there. So does the same outfit id, with
 * its pieces brought up to date if one was swapped since.
 */
export async function saveLookForUser(userId: string, input: unknown): Promise<LookResult> {
  const parsed = validateSaveLookInput(input);
  if (!parsed.ok) return parsed;

  const { outfit, occasion, weather } = parsed.value;
  // The style and generation it came from, only when they are the user's own.
  const { styleId, generationId } = await ownedRefs(userId, parsed.value);
  const ids = outfitBlockIds(outfit.slots);

  // A repeat of a save that already went through returns that look, even if
  // one of its pieces was archived since (the checks below would refuse it).
  const [kept] = await sameLook(userId, outfit.slots);
  if (kept) return { ok: true, look: rowToLook(kept) };

  const owned = await db
    .select({ id: blocks.id, category: blocks.category })
    .from(blocks)
    // Active pieces only: an archived one can't go into a new look.
    .where(and(eq(blocks.userId, userId), inArray(blocks.id, ids), isNull(blocks.archivedAt)));

  const missing = unknownBlockIds(
    outfit.slots,
    owned.map((row) => row.id),
  );
  if (missing.length) return { ok: false, errors: ["That outfit uses pieces that are not in your closet"] };
  if (!slotsMatchCategories(outfit.slots, new Map(owned.map((row) => [row.id, row.category])))) {
    return { ok: false, errors: ["One of those pieces is in the wrong place"] };
  }
  const outfitId = outfit.id || null;

  const result = await db.transaction(async (tx) => {
    // Two first saves at the same moment take turns, so the second one finds
    // the first instead of making a copy and a second taste signal.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`look:${userId}`}))`);
    const [first] = await sameLook(userId, outfit.slots, tx);
    if (first) return { look: rowToLook(first), created: false };

    const [row] = await tx
      .insert(looks)
      .values({
        userId: userId,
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
        .where(and(eq(looks.userId, userId), eq(looks.outfitId, outfit.id), isNull(looks.archivedAt)))
        .for("update");
      // Removed in the moment between the insert and the read.
      if (!existing) return null;
      if (sameSlots(existing.slots as Outfit["slots"], outfit.slots)) return { look: rowToLook(existing), created: false };
      const [changed] = await tx
        .update(looks)
        .set({ slots: outfit.slots, updatedAt: new Date() })
        .where(eq(looks.id, existing.id))
        .returning();
      return { look: rowToLook(changed), created: false };
    }

    const saved = rowToLook(row);
    await tx.insert(outfitEvents).values({
      userId: userId,
      type: "saved",
      outfit: snapshotOf(saved),
      styleId,
      occasion,
      generationId,
      lookId: saved.id,
    });
    return { look: saved, created: true };
  });
  if (!result) return { ok: false, errors: ["Could not save this look. Try again."] };

  // Phase 3 (taste memory): learn from the "saved" event after the response is sent.
  if (result.created) after(() => refreshTasteAfterEvent(userId, result.look.styleId));

  return { ok: true, look: result.look };
}

export async function renameLookForUser(userId: string, id: string, name: unknown): Promise<LookResult> {
  const parsed = validateLookName(name);
  if (!parsed.ok) return parsed;
  if (!UUID_RE.test(id)) return { ok: false, errors: NOT_FOUND };

  const [row] = await db
    .update(looks)
    .set({ name: parsed.value, updatedAt: new Date() })
    .where(and(eq(looks.id, id), eq(looks.userId, userId), isNull(looks.archivedAt)))
    .returning();

  if (!row) return { ok: false, errors: NOT_FOUND };

  return { ok: true, look: rowToLook(row) };
}

/** Removes a look from the grid and records an "unsaved" event. */
export async function archiveLookForUser(userId: string, id: string): Promise<LookActionResult> {
  if (!UUID_RE.test(id)) return { ok: false, errors: NOT_FOUND };

  const removed = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(looks)
      .set({ archivedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(looks.id, id), eq(looks.userId, userId), isNull(looks.archivedAt)))
      .returning();
    if (!row) return null;

    const look = rowToLook(row);
    await tx.insert(outfitEvents).values({
      userId: userId,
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
  after(() => refreshTasteAfterEvent(userId, removed.styleId));

  return { ok: true };
}

/** Without a time zone, a wear within this long of the last one is the same wear. */
const SAME_WEAR_MS = 6 * 60 * 60 * 1000;

/** Where the person is, so "today" is their calendar day. Older builds of the native app do not say. */
type Whereabouts = { timeZone?: string };

function isSameWear(last: Date, now: Date, { timeZone }: Whereabouts): boolean {
  if (timeZone) return dayKey(last, timeZone) === dayKey(now, timeZone);
  return now.getTime() - last.getTime() < SAME_WEAR_MS;
}

/**
 * Marks a look as worn today: bumps the count and records a "worn" event.
 * The row is locked for the read and the increment, so concurrent wears
 * can't both read the old count; a second wear on the same day (a retry, a
 * double tap) returns the look unchanged.
 */
export async function markWornForUser(userId: string, id: string, where: Whereabouts = {}): Promise<LookResult> {
  if (!UUID_RE.test(id)) return { ok: false, errors: NOT_FOUND };

  const now = new Date();
  const result = await db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(looks)
      .where(and(eq(looks.id, id), eq(looks.userId, userId), isNull(looks.archivedAt)))
      .for("update")
      .limit(1);
    if (!current) return null;
    if (current.lastWornAt && isSameWear(current.lastWornAt, now, where)) {
      return { look: rowToLook(current), counted: false };
    }

    const [row] = await tx
      .update(looks)
      .set({ wornCount: sql`${looks.wornCount} + 1`, lastWornAt: now, updatedAt: now })
      .where(eq(looks.id, current.id))
      .returning();

    const look = rowToLook(row);
    await tx.insert(outfitEvents).values({
      userId: userId,
      type: "worn",
      outfit: snapshotOf(look),
      styleId: look.styleId,
      occasion: look.occasion,
      generationId: look.generationId,
      lookId: look.id,
    });
    return { look, counted: true };
  });

  if (!result) return { ok: false, errors: NOT_FOUND };

  // Phase 3 (taste memory): learn from the "worn" event after the response is sent.
  if (result.counted) after(() => refreshTasteAfterEvent(userId, result.look.styleId));

  return { ok: true, look: result.look };
}

/** Takes back today's "worn" on a look. A look not worn today comes back as it is. */
export async function undoWornForUser(userId: string, id: string, { timeZone = "UTC" }: Whereabouts): Promise<LookResult> {
  if (!UUID_RE.test(id)) return { ok: false, errors: NOT_FOUND };

  const today = dayKey(new Date(), timeZone);
  const look = await db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(looks)
      .where(and(eq(looks.id, id), eq(looks.userId, userId)))
      .for("update");
    if (!current) return null;

    const [last, before] = await tx
      .select({ id: outfitEvents.id, createdAt: outfitEvents.createdAt })
      .from(outfitEvents)
      .where(and(eq(outfitEvents.userId, userId), eq(outfitEvents.lookId, id), eq(outfitEvents.type, "worn")))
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

  return look ? { ok: true, look } : { ok: false, errors: NOT_FOUND };
}

/** The active look made of exactly these pieces. */
function sameLook(
  userId: string,
  slots: Outfit["slots"],
  client: Pick<typeof db, "select"> = db,
) {
  const { accessories = [], ...worn } = slots;
  return client
    .select()
    .from(looks)
    .where(
      and(
        eq(looks.userId, userId),
        isNull(looks.archivedAt),
        // Accessories are a set: a belt and a watch are the same as a watch and a belt.
        sql`${looks.slots} - 'accessories' = ${JSON.stringify(worn)}::jsonb`,
        sql`coalesce(${looks.slots} -> 'accessories', '[]') @> ${JSON.stringify(accessories)}::jsonb`,
        sql`coalesce(${looks.slots} -> 'accessories', '[]') <@ ${JSON.stringify(accessories)}::jsonb`,
      ),
    )
    .orderBy(desc(looks.createdAt))
    .limit(1);
}
