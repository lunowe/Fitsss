import "server-only";

import { and, count, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { challengeEntries, challengeReports, challengeVotes, sharedFits, user } from "@/db/schema";
import {
  blocksForSlots,
  pairKey,
  previousWeek,
  scoreFit,
  themeForWeek,
  weekEnd,
  weekKey,
  type Block,
  type OutfitSlots,
  type SharedFit,
  type SharedPiece,
  type Theme,
} from "@/domain";
import { requireUser } from "@/lib/session";
import { firstNameOf } from "@/lib/share/validate";
import { isHidden, rankBoard, rankOf, type Contender } from "@/lib/week/board";
import { answersTheme, slotsKey, themeIdeas, type Idea } from "@/lib/week/ideas";
import { boardPieces } from "@/lib/week/names";
import { dealPairs, pairsLeft } from "@/lib/week/pairing";
import { signPair } from "@/lib/week/ticket";
import { timeLeft } from "@/lib/week/words";
import { listBlocks } from "@/server/blocks-queries";
import { listLooks } from "@/server/looks-queries";
import { rowToSharedFit } from "@/server/share-queries";

/** Duels one person may judge per UTC day. */
export const MAX_DUELS_PER_DAY = 300;
export const TOP = 10;
/** Compositions sent to the enter screen, which shows a handful at a time. */
const IDEAS = 24;
/** Pairs sent along with the page, so the first few taps never wait. */
export const FIRST_DEAL = 8;

/** The part of a theme that can cross to the client. */
export type ThemeCard = Pick<Theme, "id" | "title" | "brief" | "backdrop">;
const cardOf = ({ id, title, brief, backdrop }: Theme): ThemeCard => ({ id, title, brief, backdrop });

/** One side of a duel: the clothes and nothing about whose they are. */
export interface Fighter {
  id: string;
  pieces: SharedPiece[];
  /** Shown only after the tap, never before. */
  wins: number;
  duels: number;
}
export interface Pair {
  sides: [Fighter, Fighter];
  /** Proof that this pair was dealt to this person. Comes back with the pick. */
  ticket: string;
}

export interface Standing {
  rank: number;
  wins: number;
  duels: number;
  fit: SharedFit;
  mine: boolean;
}

export interface MyEntry {
  fit: SharedFit;
  /** Null until it has been judged often enough. */
  rank: number | null;
  wins: number;
  duels: number;
  /** Taken off the board after reports. */
  hidden: boolean;
  /** Somebody judged or reported it: it can no longer be swapped, and withdrawing is for good. */
  seen: boolean;
}

export interface Dealt {
  pairs: Pair[];
  /** Pairs this person has not judged, the ones just dealt included. */
  left: number;
  /** Judged by this person this week. */
  judged: number;
  /** Reached today's limit. */
  capped: boolean;
}

interface BoardEntry extends Contender {
  fitId: string;
  reports: number;
}

/** A report counts when its account was already this old. Throwaways cannot team up on anyone. */
const REPORTER_AGE = sql`interval '24 hours'`;

/** Every live entry of a week with its record. Fits whose link was stopped are not on it. */
async function readBoard(week: string): Promise<BoardEntry[]> {
  const [entries, wins, losses, reports] = await Promise.all([
    db
      .select({ id: challengeEntries.id, userId: challengeEntries.userId, fitId: challengeEntries.fitId, createdAt: challengeEntries.createdAt })
      .from(challengeEntries)
      .innerJoin(sharedFits, eq(sharedFits.id, challengeEntries.fitId))
      .where(and(eq(challengeEntries.week, week), isNull(sharedFits.revokedAt))),
    db.select({ id: challengeVotes.winnerId, n: count() }).from(challengeVotes).where(eq(challengeVotes.week, week)).groupBy(challengeVotes.winnerId),
    db.select({ id: challengeVotes.loserId, n: count() }).from(challengeVotes).where(eq(challengeVotes.week, week)).groupBy(challengeVotes.loserId),
    db
      .select({ id: challengeReports.entryId, n: count() })
      .from(challengeReports)
      .innerJoin(challengeEntries, eq(challengeEntries.id, challengeReports.entryId))
      .innerJoin(user, eq(user.id, challengeReports.reporterId))
      .where(and(eq(challengeEntries.week, week), sql`${user.createdAt} <= ${challengeReports.createdAt} - ${REPORTER_AGE}`))
      .groupBy(challengeReports.entryId),
  ]);
  const tally = (rows: { id: string; n: number }[]) => new Map(rows.map((row) => [row.id, row.n]));
  const [won, lost, reported] = [tally(wins), tally(losses), tally(reports)];
  return entries.map((e) => ({
    ...e,
    createdAt: e.createdAt.getTime(),
    wins: won.get(e.id) ?? 0,
    duels: (won.get(e.id) ?? 0) + (lost.get(e.id) ?? 0),
    reports: reported.get(e.id) ?? 0,
  }));
}

/* The board is the same for everybody, so one copy per server does for a while. */
type Kept = { at: number; board: Promise<BoardEntry[]> };
const keeper = globalThis as unknown as { fitsssWeekBoards?: Map<string, Kept> };
const boards = (keeper.fitsssWeekBoards ??= new Map<string, Kept>());
/** Good enough for the banner, dealing and last week. */
const KEEP_MS = 30_000;
/** The week's own page shows the standings, so it looks again sooner. */
const KEEP_STANDINGS_MS = 3_000;

function loadBoard(week: string, keep = KEEP_MS): Promise<BoardEntry[]> {
  const known = boards.get(week);
  if (known && Date.now() - known.at < keep) return known.board;
  const fresh: Kept = { at: Date.now(), board: readBoard(week) };
  // A failed read must not be remembered.
  fresh.board.catch(() => {
    if (boards.get(week) === fresh) boards.delete(week);
  });
  boards.delete(week);
  boards.set(week, fresh);
  // Two weeks are ever in use at once. The oldest goes first.
  if (boards.size > 3) boards.delete(boards.keys().next().value!);
  return fresh.board;
}

/** Call after anything that changes who is on the board. */
export function forgetBoard(week: string): void {
  boards.delete(week);
}

const visible = (board: readonly BoardEntry[]) => board.filter((e) => !isHidden(e));

export interface OwnEntry {
  id: string;
  fitId: string;
  createdAt: Date;
  /** Its link was stopped, by withdrawing or under You. */
  gone: boolean;
  /** Judged or reported by anybody. */
  seen: boolean;
}

/** The database, or a transaction on it. */
type Reader = Pick<typeof db, "select">;

/** Whether an entry has been judged or reported by anybody. */
export async function isSeen(entryId: string, conn: Reader = db): Promise<boolean> {
  const [vote] = await conn
    .select({ week: challengeVotes.week })
    .from(challengeVotes)
    .where(or(eq(challengeVotes.winnerId, entryId), eq(challengeVotes.loserId, entryId)))
    .limit(1);
  if (vote) return true;
  const [report] = await conn.select({ id: challengeReports.entryId }).from(challengeReports).where(eq(challengeReports.entryId, entryId)).limit(1);
  return Boolean(report);
}

/** A person's entry as it is right now, never from the shared copy. */
export async function ownEntry(userId: string, week: string): Promise<OwnEntry | null> {
  const [row] = await db
    .select({ id: challengeEntries.id, fitId: challengeEntries.fitId, createdAt: challengeEntries.createdAt, revokedAt: sharedFits.revokedAt })
    .from(challengeEntries)
    .innerJoin(sharedFits, eq(sharedFits.id, challengeEntries.fitId))
    .where(and(eq(challengeEntries.week, week), eq(challengeEntries.userId, userId)))
    .limit(1);
  if (!row) return null;
  const { revokedAt, ...entry } = row;
  return { ...entry, gone: revokedAt !== null, seen: await isSeen(row.id) };
}

/** The shared board, corrected for what this person just did. */
function withOwn(board: readonly BoardEntry[], userId: string, own: OwnEntry | null): { board: BoardEntry[]; entry: BoardEntry | undefined } {
  const others = board.filter((e) => e.userId !== userId);
  if (!own || own.gone) return { board: others, entry: undefined };
  const entry = board.find((e) => e.id === own.id) ?? {
    id: own.id,
    userId,
    fitId: own.fitId,
    createdAt: own.createdAt.getTime(),
    wins: 0,
    duels: 0,
    reports: 0,
  };
  return { board: [...others, entry], entry };
}

/** Their week is spent: a fit somebody had seen was taken off again. */
const isOut = (own: OwnEntry | null) => Boolean(own?.gone && own.seen);

async function fitsById(ids: string[]): Promise<Map<string, SharedFit>> {
  if (!ids.length) return new Map();
  const rows = await db.select().from(sharedFits).where(inArray(sharedFits.id, ids));
  return new Map(
    rows.map((row) => {
      const fit = rowToSharedFit(row);
      return [row.id, { ...fit, pieces: boardPieces(fit.pieces) }];
    }),
  );
}

/** What this person may judge this week: not their own, not what they reported. */
async function judgeable(week: string, userId: string): Promise<BoardEntry[]> {
  const [board, reported] = await Promise.all([
    loadBoard(week),
    db.select({ id: challengeReports.entryId }).from(challengeReports).where(eq(challengeReports.reporterId, userId)),
  ]);
  const mine = new Set(reported.map((row) => row.id));
  return visible(board).filter((e) => e.userId !== userId && !mine.has(e.id));
}

export function midnight(): Date {
  const day = new Date();
  day.setUTCHours(0, 0, 0, 0);
  return day;
}

/** Inside a transaction, pass it in: taking a second connection while holding one can starve the pool. */
export async function duelsToday(userId: string, conn: Reader = db): Promise<number> {
  const [{ n }] = await conn
    .select({ n: count() })
    .from(challengeVotes)
    .where(and(eq(challengeVotes.voterId, userId), gte(challengeVotes.createdAt, midnight())));
  return n;
}

export const ticketSecret = () => process.env.BETTER_AUTH_SECRET ?? "";

/**
 * The next pairs for this person. `exclude` holds pairs their screen already
 * has or passed on, most recent first. Nothing else about the deal is up to
 * the client, and the same board deals the same pairs.
 */
export async function dealFor(userId: string, week: string, { want, exclude }: { want: number; exclude: string[] }): Promise<Dealt> {
  const [pool, rows, today] = await Promise.all([
    judgeable(week, userId),
    db.select({ pair: challengeVotes.pair }).from(challengeVotes).where(and(eq(challengeVotes.voterId, userId), eq(challengeVotes.week, week))),
    duelsToday(userId),
  ]);
  const judged = rows.map((row) => row.pair);
  const room = Math.max(0, MAX_DUELS_PER_DAY - today);
  const dealt = dealPairs(pool, {
    count: Math.min(want, room),
    taken: new Set([...judged, ...exclude]),
    recent: exclude[0]?.split(":"),
    seed: `${userId}/${week}`,
  });
  const fits = await fitsById([...new Set(dealt.flat().map((e) => e.fitId))]);
  // The shared board can be a moment behind: a fit deleted since then is not dealt.
  const there = dealt.filter((pair) => pair.every((e) => fits.has(e.fitId)));
  const fighter = (e: BoardEntry): Fighter => ({ id: e.id, pieces: fits.get(e.fitId)!.pieces, wins: e.wins, duels: e.duels });
  return {
    pairs: there.map(([a, b]) => ({
      sides: [fighter(a), fighter(b)],
      ticket: signPair(ticketSecret(), { userId, week, pair: pairKey(a.id, b.id) }),
    })),
    left: pairsLeft(pool, judged),
    judged: judged.length,
    capped: room === 0,
  };
}

export interface WeekPage {
  week: string;
  theme: ThemeCard;
  left: string;
  mine: MyEntry | null;
  /** Withdrew a fit people had seen, so there is no entering again this week. */
  out: boolean;
  /** Entries on the board, this person's included. */
  entries: number;
  /** A single entry that has nobody to stand against yet, when it is somebody else's. */
  waiting: SharedFit | null;
  dealt: Dealt;
  standings: Standing[];
  lastWeek: { theme: ThemeCard; winner: Omit<Standing, "rank"> } | null;
  nextTheme: ThemeCard;
  /** With nothing to judge and nothing entered, a fit from this closet that would qualify. */
  idea: { name: string; pieces: Block[] } | null;
}

export async function getWeekPage(): Promise<WeekPage> {
  const me = await requireUser();
  const now = new Date();
  const week = weekKey(now);
  const before = previousWeek(week);
  const theme = themeForWeek(week);

  const [current, oldBoard, own] = await Promise.all([loadBoard(week, KEEP_STANDINGS_MS), loadBoard(before), ownEntry(me.id, week)]);
  const dealt = await dealFor(me.id, week, { want: FIRST_DEAL, exclude: [] });
  const { board, entry } = withOwn(current, me.id, own);
  const shown = visible(board);
  const ranked = rankBoard(shown);
  const top = ranked.slice(0, TOP);
  const champion = rankBoard(visible(oldBoard))[0];
  const lonely = shown.length === 1 && !entry ? shown[0] : undefined;

  const fits = await fitsById([...top, champion, entry, lonely].flatMap((e) => (e ? [e.fitId] : [])));
  const drawn = top.filter((e) => fits.has(e.fitId));
  const winner = champion && fits.get(champion.fitId);

  let idea: WeekPage["idea"] = null;
  if (!entry && !isOut(own) && shown.length < 2) {
    const closet = await listBlocks();
    const [best] = themeIdeas(theme, closet, { count: 1, seed: Math.floor(now.getTime() / 86_400_000) });
    if (best) {
      const ids = [best.slots.top, best.slots.layer, best.slots.outerwear, best.slots.bottom, best.slots.fullbody, best.slots.footwear, ...best.slots.accessories];
      idea = { name: best.name, pieces: ids.flatMap((id) => closet.find((b) => b.id === id) ?? []) };
    }
  }

  return {
    week,
    theme: cardOf(theme),
    left: timeLeft(week, now),
    mine: entry
      ? {
          fit: fits.get(entry.fitId)!,
          rank: rankOf(ranked, entry.id),
          wins: entry.wins,
          duels: entry.duels,
          hidden: isHidden(entry),
          seen: own?.seen ?? false,
        }
      : null,
    out: isOut(own),
    entries: shown.length,
    waiting: (lonely && fits.get(lonely.fitId)) ?? null,
    dealt,
    standings: drawn.map((e) => ({ rank: rankOf(ranked, e.id)!, wins: e.wins, duels: e.duels, fit: fits.get(e.fitId)!, mine: e.userId === me.id })),
    lastWeek: champion && winner
      ? {
          theme: cardOf(themeForWeek(before)),
          winner: { wins: champion.wins, duels: champion.duels, fit: winner, mine: champion.userId === me.id },
        }
      : null,
    nextTheme: cardOf(themeForWeek(weekKey(weekEnd(week)))),
    idea,
  };
}

/** A saved look, held against this week's brief. */
export interface LookOption {
  key: string;
  name: string;
  slots: OutfitSlots;
  score: number;
  /** Whether it answers the brief. */
  fits: boolean;
}

export interface EnterPage {
  week: string;
  theme: ThemeCard;
  left: string;
  firstName: string | null;
  blocks: Block[];
  ideas: Idea[];
  looks: LookOption[];
  /** Other people's entries. */
  rivals: number;
  /** The entry this would replace. */
  mine: { fit: SharedFit; locked: boolean } | null;
  /** Withdrew a fit people had seen, so there is no entering again this week. */
  out: boolean;
}

export async function getEnterPage(): Promise<EnterPage> {
  const me = await requireUser();
  const now = new Date();
  const week = weekKey(now);
  const theme = themeForWeek(week);
  // Archived pieces too: an old look may still use one.
  const [all, saved, current, own] = await Promise.all([listBlocks({ includeArchived: true }), listLooks(), loadBoard(week), ownEntry(me.id, week)]);
  const { board, entry } = withOwn(current, me.id, own);
  const byId = new Map(all.map((b) => [b.id, b]));
  const seed = Math.floor(now.getTime() / 1000) % 1_000_000;

  const looks = new Map<string, LookOption>();
  for (const look of saved) {
    const key = slotsKey(look.slots);
    // A look that lost a piece cannot be drawn, let alone entered.
    if (looks.has(key) || !key || key.split(",").some((id) => !byId.has(id))) continue;
    looks.set(key, { key, name: look.name, slots: look.slots, score: scoreFit(blocksForSlots(look.slots, byId)).total, fits: answersTheme(theme, look.slots, byId) });
  }
  const ideas = themeIdeas(theme, all, { count: IDEAS, seed }).filter((idea) => !looks.has(idea.key));
  const fits = await fitsById(entry ? [entry.fitId] : []);

  return {
    week,
    theme: cardOf(theme),
    left: timeLeft(week, now),
    firstName: firstNameOf(me.name),
    blocks: all,
    ideas,
    looks: [...looks.values()],
    rivals: visible(board).filter((e) => e.userId !== me.id).length,
    mine: entry ? { fit: fits.get(entry.fitId)!, locked: own?.seen ?? false } : null,
    out: isOut(own),
  };
}

export type WeekBannerData = {
  title: string;
  backdrop: string;
  left: string;
  /** Entries on the board. */
  entries: number;
  /** The person's own fit, once entered. */
  pieces: SharedPiece[] | null;
} & ({ state: "enter" } | { state: "vote" } | { state: "in" } | { state: "ranked"; rank: number });

/** What Today needs to point at the challenge: the shared board and one look at the person's own entry. */
export async function getWeekBanner(): Promise<WeekBannerData> {
  const me = await requireUser();
  const now = new Date();
  const week = weekKey(now);
  const theme = themeForWeek(week);
  const [current, own] = await Promise.all([loadBoard(week), ownEntry(me.id, week)]);
  const { board, entry } = withOwn(current, me.id, own);
  const shown = visible(board);
  const rank = entry ? rankOf(rankBoard(shown), entry.id) : null;
  const pieces = entry ? ((await fitsById([entry.fitId])).get(entry.fitId)?.pieces ?? null) : null;
  const base = { title: theme.title, backdrop: theme.backdrop, left: timeLeft(week, now), entries: shown.length, pieces };
  if (isOut(own)) return { ...base, state: "vote" };
  if (!entry) return { ...base, state: "enter" };
  if (rank !== null) return { ...base, state: "ranked", rank };
  return { ...base, state: shown.length >= 3 ? "vote" : "in" };
}

