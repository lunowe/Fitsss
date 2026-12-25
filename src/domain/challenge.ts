import type { SharedPiece } from "./share";
import { colorsOn, hexToLch, hueDistance } from "./stylist";

/**
 * Fit of the week: one theme, one entry per person, judged head to head.
 *
 * Themes are rules a drawing can be checked against, so an entry either fits
 * the brief or it does not, and nobody has to moderate taste.
 */
export interface Theme {
  id: string;
  /** The brief, as a headline. */
  title: string;
  /** One sentence on what counts. */
  brief: string;
  /** Backdrop id the week is dressed in. */
  backdrop: string;
  /** Whether these pieces answer the brief. */
  test: (pieces: readonly SharedPiece[]) => boolean;
}

const garments = (pieces: readonly SharedPiece[]) => pieces.filter((p) => p.category !== "accessory");
const uppers = (pieces: readonly SharedPiece[]) => pieces.filter((p) => ["top", "layer", "outerwear"].includes(p.category));
/** The colours on a piece, its stripes and prints included. */
const lchs = (p: SharedPiece) => colorsOn<SharedPiece["color"]>(p).map((color) => hexToLch(color.hex));
/** Loud enough that you would name the colour when describing the piece. */
const isLoud = (p: SharedPiece) => lchs(p).some((c) => c.c >= 0.1);
const DENIM = new Set(["jeans", "denim-jacket", "denim-shorts"]);
const TAILORED = new Set(["blazer", "trousers", "dress-shirt", "loafers", "dress-shoes"]);

/** Order matters: the week number indexes into it. Append, never reorder. */
export const THEMES: readonly Theme[] = [
  {
    id: "one-loud-color",
    title: "One loud color",
    brief: "Exactly one loud piece. Everything else keeps quiet.",
    backdrop: "bubblegum",
    test: (p) => garments(p).filter(isLoud).length === 1,
  },
  {
    id: "denim-on-denim",
    title: "Denim on denim",
    brief: "At least two pieces of denim in one fit.",
    backdrop: "tangerine",
    test: (p) => p.filter((x) => DENIM.has(x.typeId)).length >= 2,
  },
  {
    id: "all-black",
    title: "All black",
    brief: "Head to toe, shoes included.",
    backdrop: "lilac",
    test: (p) => garments(p).flatMap(lchs).every((c) => c.l < 0.35 && c.c < 0.03),
  },
  {
    id: "big-on-top",
    title: "Big on top",
    brief: "Something oversized or boxy above the waist.",
    backdrop: "sky",
    test: (p) => uppers(p).some((x) => x.fit === "oversized" || x.fit === "boxy"),
  },
  {
    id: "pattern-party",
    title: "Pattern party",
    brief: "Two patterned pieces that somehow work together.",
    backdrop: "mint",
    test: (p) => p.filter((x) => !["solid", "textured", "logo"].includes(x.pattern)).length >= 2,
  },
  {
    id: "tone-on-tone",
    title: "Tone on tone",
    brief: "Colors that sit close together, collar to hem.",
    backdrop: "butter",
    test: (p) => {
      const clothes = garments(p).filter((x) => x.category !== "footwear");
      if (clothes.length < 2) return false;
      const worn = clothes.flatMap(lchs);
      if (worn.every((c) => c.c < 0.045)) return Math.max(...worn.map((c) => c.l)) - Math.min(...worn.map((c) => c.l)) < 0.35;
      return worn.every((c) => c.c >= 0.03 && hueDistance(c.h, worn[0].h) < 28);
    },
  },
  {
    id: "suit-and-sneakers",
    title: "Suit and sneakers",
    brief: "Something tailored, worn with sneakers.",
    backdrop: "cobalt",
    test: (p) => p.some((x) => TAILORED.has(x.typeId)) && p.some((x) => x.typeId === "sneakers"),
  },
  {
    id: "three-layers",
    title: "Three layers deep",
    brief: "A top, a layer and a jacket, all in one fit.",
    backdrop: "tomato",
    test: (p) => (["top", "layer", "outerwear"] as const).every((c) => p.some((x) => x.category === c)),
  },
];

const DAY = 86_400_000;

/** ISO week key in UTC: weeks start Monday, and belong to the year of their Thursday. */
export function weekKey(date: Date): string {
  const day = (date.getUTCDay() + 6) % 7;
  const thursday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - day + 3));
  const first = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  const week = 1 + Math.floor((thursday.getTime() - first) / (7 * DAY));
  return `${thursday.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export function isWeekKey(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/.test(value);
}

/** Monday 00:00 UTC of a week. */
export function weekStart(key: string): Date {
  const [year, week] = key.split("-W").map(Number);
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const monday = jan4.getTime() - ((jan4.getUTCDay() + 6) % 7) * DAY;
  return new Date(monday + (week - 1) * 7 * DAY);
}

export const weekEnd = (key: string) => new Date(weekStart(key).getTime() + 7 * DAY);
export const previousWeek = (key: string) => weekKey(new Date(weekStart(key).getTime() - DAY));

export function themeForWeek(key: string): Theme {
  // Weeks since the epoch rather than the week number, so new year changes nothing.
  const weeks = Math.round(weekStart(key).getTime() / (7 * DAY));
  return THEMES[weeks % THEMES.length];
}

/** Head-to-heads an entry needs before its rank means anything. */
export const MIN_DUELS = 5;

/**
 * Rank score from wins and duels: the lower bound of the win rate at 90%
 * confidence (Wilson), so 3 out of 3 does not beat 40 out of 50.
 */
export function duelScore(wins: number, duels: number): number {
  if (duels <= 0) return 0;
  const z = 1.645;
  const p = wins / duels;
  const z2 = z * z;
  return (p + z2 / (2 * duels) - z * Math.sqrt((p * (1 - p) + z2 / (4 * duels)) / duels)) / (1 + z2 / duels);
}

/** The key under which a pair is voted on once, whichever side comes first. */
export const pairKey = (a: string, b: string) => (a < b ? `${a}:${b}` : `${b}:${a}`);
