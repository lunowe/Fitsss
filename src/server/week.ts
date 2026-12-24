"use server";

import { and, count, eq, gte, inArray, isNull, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { blocks, challengeEntries, challengeReports, challengeVotes, sharedFits } from "@/db/schema";
import { blocksForSlots, outfitBlockIds, pairKey, themeForWeek, weekKey, type OutfitSlots, type SharedFit } from "@/domain";
import { requireUser } from "@/lib/session";
import { validateShareInput } from "@/lib/share/validate";
import { answersTheme } from "@/lib/week/ideas";
import { boardName } from "@/lib/week/names";
import { isDealt } from "@/lib/week/ticket";
import { rowToBlock } from "@/server/blocks-queries";
import { createSharedFit } from "@/server/share";
import { MAX_DUELS_PER_DAY, dealFor, duelsToday, forgetBoard, isSeen, midnight, ownEntry, ticketSecret, type Dealt } from "@/server/week-queries";

type Failed = { ok: false; errors: string[]; /** The week this screen shows has ended. */ over?: true };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const isId = (value: unknown): value is string => typeof value === "string" && UUID_RE.test(value);

const MAX_VOTES_PER_CALL = 40;
const MAX_DEAL = 12;
/** Pairs one screen may set aside. Past this, skipped ones simply come round again. */
const MAX_EXCLUDE = 40;
const MAX_REPORTS_PER_DAY = 5;

const OVER: Failed = { ok: false, errors: ["That week is over. Here is the new one."], over: true };
const SEEN: Failed = { ok: false, errors: ["People have already seen your fit, so it stays."] };
const OUT: Failed = { ok: false, errors: ["You withdrew this week. The next theme starts Monday."] };

/** A pair as the client hands it back, with the ticket it came with. */
export interface PairRef {
  a: string;
  b: string;
  ticket: string;
}
export interface PlayInput {
  week: string;
  /** `a` is the winner. */
  votes: PairRef[];
  /** How many more pairs to deal. */
  want: number;
  /** Pairs the screen already holds, or passed on, most recent first. */
  exclude: PairRef[];
}

/**
 * Takes the picks made since the last call and deals the next pairs. Only pairs
 * this person was dealt count. A pick that does not (an entry left, the pair was
 * judged already) is dropped without a fuss: there is nothing they could do.
 */
export async function playWeek(input: PlayInput): Promise<({ ok: true } & Dealt) | Failed> {
  const me = await requireUser();
  const week = weekKey(new Date());
  if (input?.week !== week) return OVER;

  const dealt = (value: unknown, max: number): PairRef[] =>
    (Array.isArray(value) ? value : [])
      .slice(0, max)
      .filter(
        (ref): ref is PairRef =>
          isId(ref?.a) && isId(ref?.b) && ref.a !== ref.b && isDealt(ticketSecret(), { userId: me.id, week, pair: pairKey(ref.a, ref.b) }, ref.ticket),
      );

  await insertVotes(me.id, week, dealt(input.votes, MAX_VOTES_PER_CALL));

  const want = Math.min(MAX_DEAL, Math.max(0, Math.floor(Number(input.want) || 0)));
  const exclude = dealt(input.exclude, MAX_EXCLUDE).map((ref) => pairKey(ref.a, ref.b));
  return { ok: true, ...(await dealFor(me.id, week, { want, exclude })) };
}

async function insertVotes(userId: string, week: string, votes: PairRef[]): Promise<void> {
  if (!votes.length) return;
  await db.transaction(async (tx) => {
    // One batch at a time per person, or two tabs could both slip under the cap.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`week-votes:${userId}`}))`);
    const room = MAX_DUELS_PER_DAY - (await duelsToday(userId, tx));
    if (room <= 0) return;
    // Read now, not from the shared board, and held until the picks are in: still entered, this week, not theirs.
    const open = await tx
      .select({ id: challengeEntries.id })
      .from(challengeEntries)
      .innerJoin(sharedFits, eq(sharedFits.id, challengeEntries.fitId))
      .where(
        and(
          inArray(challengeEntries.id, [...new Set(votes.flatMap((v) => [v.a, v.b]))]),
          eq(challengeEntries.week, week),
          ne(challengeEntries.userId, userId),
          isNull(sharedFits.revokedAt),
        ),
      )
      .orderBy(challengeEntries.id)
      .for("key share", { of: challengeEntries });
    const ids = new Set(open.map((row) => row.id));
    const rows = votes
      .filter((v) => ids.has(v.a) && ids.has(v.b))
      .slice(0, room)
      .map((v) => ({ week, voterId: userId, winnerId: v.a, loserId: v.b, pair: pairKey(v.a, v.b) }));
    if (rows.length) await tx.insert(challengeVotes).values(rows).onConflictDoNothing();
  });
}

/** "This does not belong here." Only about a fit this person was dealt. When it counts: see `isHidden`. */
export async function reportEntry(input: { week: string; entryId: string; pair: PairRef }): Promise<{ ok: true } | Failed> {
  const me = await requireUser();
  const week = weekKey(new Date());
  if (input?.week !== week) return OVER;
  const { entryId, pair } = input;
  const gone: Failed = { ok: false, errors: ["That fit is already gone"] };
  if (!isId(entryId) || !isId(pair?.a) || !isId(pair?.b) || (entryId !== pair.a && entryId !== pair.b)) return gone;
  if (!isDealt(ticketSecret(), { userId: me.id, week, pair: pairKey(pair.a, pair.b) }, pair.ticket)) return gone;

  const result = await db.transaction(async (tx): Promise<{ ok: true } | Failed> => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`week-reports:${me.id}`}))`);
    const [{ n }] = await tx
      .select({ n: count() })
      .from(challengeReports)
      .where(and(eq(challengeReports.reporterId, me.id), gte(challengeReports.createdAt, midnight())));
    if (n >= MAX_REPORTS_PER_DAY) return { ok: false, errors: ["That is all the reports for today. Skip it instead."] };
    const [entry] = await tx
      .select({ id: challengeEntries.id })
      .from(challengeEntries)
      .where(and(eq(challengeEntries.id, entryId), eq(challengeEntries.week, week), ne(challengeEntries.userId, me.id)))
      .for("key share");
    if (!entry) return gone;
    await tx.insert(challengeReports).values({ entryId, reporterId: me.id }).onConflictDoNothing();
    return { ok: true };
  });
  if (result.ok) forgetBoard(week);
  return result;
}

/**
 * Enters a fit from the person's own closet, or swaps the one they had while
 * nobody has seen it. The brief is checked here, on the pieces themselves.
 */
export async function enterWeek(input: { week: string; slots: OutfitSlots; showName: boolean }): Promise<{ ok: true; fit: SharedFit } | Failed> {
  const me = await requireUser();
  const week = weekKey(new Date());
  if (input?.week !== week) return OVER;
  const theme = themeForWeek(week);

  const parsed = validateShareInput({ name: "", slots: input.slots, showName: input.showName });
  if (!parsed.ok) return parsed;
  const { slots, showName } = parsed.value;
  const rows = await db
    .select()
    .from(blocks)
    .where(and(eq(blocks.userId, me.id), inArray(blocks.id, outfitBlockIds(slots))));
  const byId = new Map(rows.map((row) => [row.id, rowToBlock(row)]));
  if (blocksForSlots(slots, byId).length !== outfitBlockIds(slots).length) {
    return { ok: false, errors: ["That fit uses a piece you no longer have"] };
  }
  if (!answersTheme(theme, slots, byId)) return { ok: false, errors: [`That one misses the brief. ${theme.brief}`] };
  const own = await ownEntry(me.id, week);
  if (own?.seen) return own.gone ? OUT : SEEN;

  const links = await db.select({ id: sharedFits.id }).from(sharedFits).where(eq(sharedFits.userId, me.id));
  // The name is made here, from the clothes. Free text has no place on a public board.
  const shared = await createSharedFit({ name: boardName(slots, byId), slots, showName });
  if (!shared.ok) return shared;

  let refused: Failed | null = null;
  try {
    refused = theme.test(shared.fit.pieces) ? await placeEntry(me.id, week, shared.fit.id) : { ok: false, errors: [`That one misses the brief. ${theme.brief}`] };
  } finally {
    // Whatever stopped it, a link made only for this entry must not stay public. One they already had is theirs to keep.
    const placed = refused === null && (await ownEntry(me.id, week))?.fitId === shared.fit.id;
    if (!placed && !links.some((link) => link.id === shared.fit.id)) {
      await db.delete(sharedFits).where(and(eq(sharedFits.id, shared.fit.id), eq(sharedFits.userId, me.id)));
    }
  }
  if (refused) return refused;

  forgetBoard(week);
  revalidatePath("/week");
  revalidatePath("/today");
  return { ok: true, fit: shared.fit };
}

/** Puts a fit on the board in place of an unseen one. Returns why not, or null when it is in. */
async function placeEntry(userId: string, week: string, fitId: string): Promise<Failed | null> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`week-entry:${userId}`}))`);
    const [before] = await tx
      .select({ id: challengeEntries.id, fitId: challengeEntries.fitId, revokedAt: sharedFits.revokedAt })
      .from(challengeEntries)
      .innerJoin(sharedFits, eq(sharedFits.id, challengeEntries.fitId))
      .where(and(eq(challengeEntries.week, week), eq(challengeEntries.userId, userId)))
      .for("update", { of: challengeEntries });
    if (before?.fitId === fitId) return null;
    if (before) {
      // The row is locked, so nobody can judge or report it between this look and the delete.
      if (await isSeen(before.id, tx)) return before.revokedAt ? OUT : SEEN;
      await tx.delete(challengeEntries).where(eq(challengeEntries.id, before.id));
    }
    // A new id every time: a pick made on the old picture must not count for this one.
    await tx.insert(challengeEntries).values({ week, userId, fitId });
    return null;
  });
}

/**
 * Takes the entry off the board. One nobody has seen is simply gone. Otherwise
 * its link stops and the entry stays on record, so its losses and reports cannot
 * be washed off by entering again; `final` says the person was told so.
 */
export async function withdrawEntry(input: { week: string; final: boolean }): Promise<{ ok: true } | Failed> {
  const me = await requireUser();
  const week = weekKey(new Date());
  if (input?.week !== week) return OVER;

  const result = await db.transaction(async (tx): Promise<{ ok: true; stopped?: string } | Failed> => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`week-entry:${me.id}`}))`);
    const [entry] = await tx
      .select({ id: challengeEntries.id, fitId: challengeEntries.fitId })
      .from(challengeEntries)
      .where(and(eq(challengeEntries.week, week), eq(challengeEntries.userId, me.id)))
      .for("update");
    if (!entry) return { ok: true };
    if (!(await isSeen(entry.id, tx))) {
      await tx.delete(challengeEntries).where(eq(challengeEntries.id, entry.id));
      return { ok: true };
    }
    if (input.final !== true) return { ok: false, errors: ["Somebody just judged it. Withdrawing now is for the whole week."] };
    await tx
      .update(sharedFits)
      .set({ revokedAt: new Date() })
      .where(and(eq(sharedFits.id, entry.fitId), eq(sharedFits.userId, me.id), isNull(sharedFits.revokedAt)));
    return { ok: true, stopped: entry.fitId };
  });
  forgetBoard(week);
  revalidatePath("/week");
  revalidatePath("/today");
  if (!result.ok) return result;
  if (result.stopped) {
    revalidatePath(`/f/${result.stopped}`);
    revalidatePath("/you");
  }
  return { ok: true };
}
