import { getPieceType } from "./catalog";
import { outfitBlockIds, type OutfitSlots } from "./outfit";
import { CATEGORY_LABELS, type Block, type Category } from "./types";

/**
 * The fit log: what somebody actually wore, day by day, and every number the
 * app may state about it. Pure functions on "worn" events, with days as
 * yyyy-mm-dd keys already resolved to the wearer's time zone. Nothing here is
 * estimated: a fact that is not strictly true is left out.
 */

/** One "worn" event. */
export interface WornFit {
  id: string;
  /** yyyy-mm-dd in the wearer's time zone. */
  day: string;
  name: string;
  slots: OutfitSlots;
  lookId: string | null;
  occasion: string | null;
}

/** Days without a wear before a piece counts as resting. */
export const RESTING_AFTER_DAYS = 60;

/* ------------------------------------------------------------------ */
/* Days                                                                */
/* ------------------------------------------------------------------ */

const utc = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};

/** Whole days from `from` to `to`; negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

/** "2026-12" plus or minus some months. */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}

/** A month as Monday-first weeks of day keys; null where another month shows. */
export function monthGrid(month: string): (string | null)[][] {
  const [y, m] = month.split("-").map(Number);
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`),
  ];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

/* ------------------------------------------------------------------ */
/* Streak                                                              */
/* ------------------------------------------------------------------ */

export interface Streak {
  /** Days in a row up to today, or up to yesterday while today is still open. */
  current: number;
  best: number;
  wornToday: boolean;
}

export function streakOf(days: Iterable<string>, today: string): Streak {
  // A day ahead of today only happens after a time zone change; ignore it.
  const sorted = [...new Set(days)].filter((day) => day <= today).sort();
  let best = 0;
  let run = 0;
  let previous: string | null = null;
  for (const day of sorted) {
    run = previous !== null && daysBetween(previous, day) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }
  const alive = previous !== null && daysBetween(previous, today) <= 1;
  return { current: alive ? run : 0, best, wornToday: previous === today };
}

/** What the streak becomes once a fit is logged for today. */
export function streakAfterToday(streak: Streak): Streak {
  if (streak.wornToday) return streak;
  const current = streak.current + 1;
  return { current, best: Math.max(streak.best, current), wornToday: true };
}

/* ------------------------------------------------------------------ */
/* Fits                                                                */
/* ------------------------------------------------------------------ */

/** Same pieces, same fit, whatever it was called and however it was stored. */
export function fitKey(slots: OutfitSlots): string {
  return outfitBlockIds(slots).sort().join("|");
}

export function distinctFits(fits: readonly Pick<WornFit, "slots">[]): number {
  return new Set(fits.map((fit) => fitKey(fit.slots))).size;
}

/** Fits per day, latest first, with the same fit logged twice shown once. */
export function fitsByDay(fits: readonly WornFit[]): Map<string, WornFit[]> {
  const days = new Map<string, WornFit[]>();
  for (const fit of fits) {
    const list = days.get(fit.day) ?? [];
    if (!list.some((other) => fitKey(other.slots) === fitKey(fit.slots))) list.push(fit);
    days.set(fit.day, list);
  }
  return days;
}

/* ------------------------------------------------------------------ */
/* Pieces                                                              */
/* ------------------------------------------------------------------ */

export interface PieceWear {
  /** Days this piece was worn. Two fits on one day count once. */
  days: number;
  lastDay: string;
}

export function wearsPerPiece(fits: readonly Pick<WornFit, "day" | "slots">[]): Map<string, PieceWear> {
  const days = new Map<string, Set<string>>();
  for (const fit of fits) {
    for (const id of outfitBlockIds(fit.slots)) {
      const seen = days.get(id) ?? new Set<string>();
      seen.add(fit.day);
      days.set(id, seen);
    }
  }
  return new Map(
    [...days].map(([id, seen]) => [id, { days: seen.size, lastDay: [...seen].sort().at(-1)! }]),
  );
}

type Owned = Pick<Block, "id" | "label" | "category" | "archivedAt">;

/** The piece worn on the most days; the more recent one wins a tie. */
export function mostWorn<T extends Owned>(
  blocks: readonly T[],
  wears: ReadonlyMap<string, PieceWear>,
): { block: T; wear: PieceWear } | null {
  let top: { block: T; wear: PieceWear } | null = null;
  for (const block of blocks) {
    const wear = wears.get(block.id);
    if (!wear || block.archivedAt) continue;
    const ahead =
      !top || wear.days > top.wear.days || (wear.days === top.wear.days && wear.lastDay > top.wear.lastDay);
    if (ahead) top = { block, wear };
  }
  return top;
}

export interface RestingPiece<T> {
  block: T;
  /** Null when it was never logged at all. */
  lastDay: string | null;
  /** Days since it was last worn, or since it joined the closet. */
  idleDays: number;
}

/**
 * Pieces with no logged wear in the last `after` days, longest wait first.
 * Something bought last week is not neglected, so the clock starts when a piece
 * joins the closet. Without any log there is nothing to go on: returns none.
 */
export function restingPieces<T extends Owned & Pick<Block, "createdAt">>(
  blocks: readonly T[],
  wears: ReadonlyMap<string, PieceWear>,
  today: string,
  toDay: (date: Date) => string,
  after = RESTING_AFTER_DAYS,
): RestingPiece<T>[] {
  if (wears.size === 0) return [];
  return blocks
    .filter((block) => !block.archivedAt)
    .map((block) => {
      const lastDay = wears.get(block.id)?.lastDay ?? null;
      return { block, lastDay, idleDays: daysBetween(lastDay ?? toDay(block.createdAt), today) };
    })
    .filter((piece) => piece.idleDays >= after)
    .sort((a, b) => b.idleDays - a.idleDays || a.block.label.localeCompare(b.block.label));
}

/* ------------------------------------------------------------------ */
/* Palette                                                             */
/* ------------------------------------------------------------------ */

export interface PaletteShare {
  hex: string;
  name: string;
  /** Pieces in this colour. */
  pieces: number;
  /** 0..1 of the closet. */
  share: number;
}

/** The closet's main colours by number of pieces, biggest first. */
export function closetPalette(
  blocks: readonly Pick<Block, "color" | "quantity" | "archivedAt">[],
): PaletteShare[] {
  const colors = new Map<string, { hex: string; name: string; pieces: number }>();
  let total = 0;
  for (const block of blocks) {
    if (block.archivedAt) continue;
    const pieces = Math.max(1, block.quantity);
    const entry = colors.get(block.color.hex) ?? { hex: block.color.hex, name: block.color.name, pieces: 0 };
    entry.pieces += pieces;
    total += pieces;
    colors.set(block.color.hex, entry);
  }
  return [...colors.values()]
    .map((color) => ({ ...color, share: color.pieces / total }))
    .sort((a, b) => b.pieces - a.pieces || a.name.localeCompare(b.name));
}

/** "white sneakers": enough to recognise a piece inside a sentence. */
export function shortLabel(block: Pick<Block, "typeId" | "color">): string {
  const type = (getPieceType(block.typeId)?.label ?? block.typeId).toLowerCase();
  const color = block.color.name.toLowerCase();
  // "Denim blue denim jacket" says denim twice.
  return color.split(" ").some((word) => type.includes(word)) ? type : `${color} ${type}`;
}

/* ------------------------------------------------------------------ */
/* Facts                                                               */
/* ------------------------------------------------------------------ */

export interface LogFact {
  id: "workhorse" | "core" | "color" | "variety";
  /** The counted number, set large. */
  figure: number;
  /** The rest of the sentence that starts with the figure. */
  text: string;
  /** Pieces the sentence is about, most worn first. */
  blockIds: string[];
}

/** Below this many logged days, "always" and "most" are just noise. */
const MIN_FACT_DAYS = 5;

/** What the rest of a category is called mid-sentence. */
const RIVALS: Record<Category, string> = {
  top: "tops",
  layer: "layers",
  outerwear: "jackets",
  bottom: "bottoms",
  footwear: "pairs of shoes",
  accessory: "accessories",
  fullbody: "full-body pieces",
};

/** Sentences about the log that hold up against the log. At most one per kind. */
export function logFacts(blocks: readonly Block[], fits: readonly WornFit[]): LogFact[] {
  const days = new Set(fits.map((fit) => fit.day)).size;
  if (days < MIN_FACT_DAYS) return [];

  const wears = wearsPerPiece(fits);
  const owned = blocks.filter((block) => !block.archivedAt);
  const ranked = owned
    .filter((block) => wears.has(block.id))
    .sort((a, b) => wears.get(b.id)!.days - wears.get(a.id)!.days);
  const facts: LogFact[] = [];

  /* One piece that outworked everything else of its kind put together. */
  for (const block of ranked) {
    const rivals = owned.filter((other) => other.category === block.category && other.id !== block.id);
    const mine = wears.get(block.id)!.days;
    const theirs = rivals.reduce((sum, other) => sum + (wears.get(other.id)?.days ?? 0), 0);
    if (rivals.length < 2 || mine <= theirs) continue;
    facts.push({
      id: "workhorse",
      figure: mine,
      text: `days in your ${shortLabel(block)}. That beats your other ${rivals.length} ${RIVALS[block.category]} put together.`,
      blockIds: [block.id],
    });
    break;
  }

  /* The few pieces that did half of all the wearing. */
  const total = ranked.reduce((sum, block) => sum + wears.get(block.id)!.days, 0);
  let covered = 0;
  const core: string[] = [];
  for (const block of ranked) {
    if (covered * 2 >= total) break;
    covered += wears.get(block.id)!.days;
    core.push(block.id);
  }
  if (core.length >= 2 && core.length * 3 <= owned.length) {
    facts.push({
      id: "core",
      figure: core.length,
      text: `pieces do half the work. The other ${owned.length - core.length} share the rest.`,
      blockIds: core,
    });
  }

  /* The colour that shows up most, counted in days. */
  const byColor = new Map<string, { name: string; days: Set<string>; ids: Set<string> }>();
  const byId = new Map(blocks.map((block) => [block.id, block]));
  for (const fit of fits) {
    for (const id of outfitBlockIds(fit.slots)) {
      const block = byId.get(id);
      if (!block) continue;
      const entry = byColor.get(block.color.hex) ?? { name: block.color.name, days: new Set(), ids: new Set() };
      entry.days.add(fit.day);
      entry.ids.add(id);
      byColor.set(block.color.hex, entry);
    }
  }
  const [favorite, second] = [...byColor.values()].sort((a, b) => b.days.size - a.days.size);
  if (favorite && favorite.days.size * 2 >= days && favorite.days.size > (second?.days.size ?? 0)) {
    facts.push({
      id: "color",
      figure: favorite.days.size,
      text: `of ${days} logged days had ${favorite.name.toLowerCase()} in them.`,
      blockIds: [...favorite.ids].sort((a, b) => (wears.get(b)?.days ?? 0) - (wears.get(a)?.days ?? 0)),
    });
  }

  /* How often a fit came back. */
  const different = distinctFits(fits);
  facts.push(
    different >= days
      ? { id: "variety", figure: days, text: "days logged and never the same fit twice.", blockIds: [] }
      : { id: "variety", figure: different, text: `different ${different === 1 ? "fit" : "fits"} across ${days} logged days.`, blockIds: [] },
  );

  return facts;
}

/* ------------------------------------------------------------------ */
/* What is missing                                                     */
/* ------------------------------------------------------------------ */

/**
 * The first thing a closet needs before it can make a single fit, or null when
 * it already can.
 */
export function missingForFirstFit(
  blocks: readonly Pick<Block, "category" | "archivedAt">[],
): Category | null {
  const has = (category: Category) => blocks.some((b) => b.category === category && !b.archivedAt);
  if (!has("fullbody")) {
    if (!has("top")) return "top";
    if (!has("bottom")) return "bottom";
  }
  return has("footwear") ? null : "footwear";
}

/** "shoes", "a top": the missing piece as it reads mid-sentence. */
export function missingPieceWords(category: Category): string {
  return category === "footwear" ? "a pair of shoes" : category === "top" ? "a top" : category === "bottom" ? "a bottom" : CATEGORY_LABELS[category].toLowerCase();
}
