import { LOOSE_FITS } from "./catalog";
import { automaticPattern, paletteToBlockColor } from "./colors";
import {
  effectiveTemp,
  filterClosetForWeather,
  getOccasion,
  outfitBlockIds,
  warmthBandForTemp,
  type OccasionId,
  type OutfitSlots,
  type WeatherSnapshot,
} from "./outfit";
import type { Block, BlockColor, Category, Pattern } from "./types";

/**
 * The built-in stylist: scores outfits and composes them without a model call.
 *
 * It exists so the app is never blocked on an API key, a rate limit or the
 * network, and so the Mix screen can score a fit on every swipe. Everything
 * here is pure and deterministic for a given seed.
 */

/** The attributes scoring looks at. A Block satisfies it, and so does a public snapshot. */
export type ScorableBlock = Pick<
  Block,
  "typeId" | "category" | "color" | "secondaryColor" | "patternColor" | "fit" | "pattern" | "warmth" | "formality" | "label"
>;

/* ------------------------------------------------------------------ */
/* Colour                                                              */
/* ------------------------------------------------------------------ */

export interface Lch {
  /** 0..1 perceived lightness. */
  l: number;
  /** 0..~0.35 chroma. */
  c: number;
  /** 0..360 hue. */
  h: number;
}

/** sRGB hex to OKLCH, so "how far apart are these colours" matches the eye. */
export function hexToLch(hex: string): Lch {
  const n = parseInt(hex.replace("#", ""), 16);
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const r = lin((n >> 16) & 255);
  const g = lin((n >> 8) & 255);
  const b = lin(n & 255);
  const L = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const M = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const S = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const l = 0.2104542553 * L + 0.793617785 * M - 0.0040720468 * S;
  const a = 1.9779984951 * L - 2.428592205 * M + 0.4505937099 * S;
  const bb = 0.0259040371 * L + 0.7827717662 * M - 0.808675766 * S;
  const h = (Math.atan2(bb, a) * 180) / Math.PI;
  return { l, c: Math.hypot(a, bb), h: h < 0 ? h + 360 : h };
}

export function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/** Colours that go with everything: true neutrals, denim, navy and the tans. */
function isQuiet(color: BlockColor, lch: Lch): boolean {
  if (color.family === "neutral") return true;
  if (lch.c < 0.045) return true;
  if (color.family === "blue" && lch.c < 0.095) return true; // navy, denim
  return color.family === "brown" && lch.c < 0.09;
}

/**
 * The colour a pattern adds to a piece: its own, or the automatic one it is
 * drawn in. A logo is too small to count, and a texture is the cloth itself.
 */
export function patternInk<C extends { name: string; hex: string }>(piece: {
  pattern: Pattern;
  color: C;
  patternColor?: C;
}): C | BlockColor | undefined {
  if (piece.pattern === "solid" || piece.pattern === "textured" || piece.pattern === "logo") return undefined;
  const ink = piece.patternColor ?? paletteToBlockColor(automaticPattern(piece.color.hex).id);
  return ink.hex === piece.color.hex ? undefined : ink;
}

/** Every colour you would see on a piece: the cloth, and what is on it. */
export function colorsOn<C extends { name: string; hex: string }>(piece: Parameters<typeof patternInk<C>>[0]): (C | BlockColor)[] {
  const ink = patternInk(piece);
  return ink ? [piece.color, ink] : [piece.color];
}

/* ------------------------------------------------------------------ */
/* Score                                                               */
/* ------------------------------------------------------------------ */

export interface FitScorePart {
  id: "color" | "dress" | "shape" | "weather";
  label: string;
  /** 0..100 */
  value: number;
  /** One plain sentence about this part. */
  note: string;
}

export interface FitScore {
  /** 0..100 */
  total: number;
  /** Two or three words, e.g. "Dialed in". */
  verdict: string;
  parts: FitScorePart[];
}

export function verdictFor(total: number): string {
  if (total >= 94) return "Flawless";
  if (total >= 88) return "Dialed in";
  if (total >= 80) return "Looking sharp";
  if (total >= 70) return "Solid";
  if (total >= 58) return "Nearly there";
  return "Bold choice";
}

const clamp = (n: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, n));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function scoreColor(blocks: ScorableBlock[]): { value: number; note: string } {
  // Shoes and accessories echo; the garments carry the palette.
  const entries = blocks.map((block) => {
    const lch = hexToLch(block.color.hex);
    return { block, color: block.color, lch, quiet: isQuiet(block.color, lch), big: block.category !== "accessory" };
  });
  const main = entries.filter((e) => e.big);
  // Red stripes are red, unless the piece is red already.
  const inks = entries.flatMap((e) => {
    const color = patternInk(e.block) as BlockColor | undefined;
    if (!color) return [];
    const lch = hexToLch(color.hex);
    return isQuiet(color, lch) || (!e.quiet && hueDistance(lch.h, e.lch.h) < 40) ? [] : [{ color, lch }];
  });
  const loud = [...entries.filter((e) => !e.quiet), ...inks];

  // Group the loud colours into hue clusters 40° wide.
  const clusters: { h: number; c: number; name: string }[] = [];
  for (const e of loud) {
    if (!clusters.some((k) => hueDistance(k.h, e.lch.h) < 40)) {
      clusters.push({ h: e.lch.h, c: e.lch.c, name: e.color.name });
    }
  }

  const ls = main.map((e) => e.lch.l);
  const range = ls.length ? Math.max(...ls) - Math.min(...ls) : 0;
  let value: number;
  let note: string;

  if (clusters.length === 0) {
    value = 84;
    note = "All quiet colors, so nothing fights.";
  } else if (clusters.length === 1) {
    value = loud.length > 1 ? 96 : 92;
    note =
      loud.length > 1
        ? `${cap(clusters[0].name.toLowerCase())} gets an echo, which ties it together.`
        : `${cap(clusters[0].name.toLowerCase())} is the one loud color, and it gets the room.`;
  } else if (clusters.length === 2) {
    const d = hueDistance(clusters[0].h, clusters[1].h);
    // Neighbours and opposites work; the band in between is where clashes live.
    value = d < 70 ? 84 : d > 140 ? 80 : 58;
    note =
      value > 70
        ? `${cap(clusters[0].name.toLowerCase())} and ${clusters[1].name.toLowerCase()} play off each other.`
        : `${cap(clusters[0].name.toLowerCase())} and ${clusters[1].name.toLowerCase()} pull in different directions.`;
  } else {
    value = 38;
    note = `${clusters.length} loud colors at once. Swap one for a neutral.`;
  }

  // Lightness: a clear light/dark step reads well, near-identical but not equal reads as a mistake.
  const top = main.find((e) => ["top", "layer", "outerwear", "fullbody"].includes(e.block.category));
  const bottom = main.find((e) => e.block.category === "bottom");
  if (top && bottom) {
    const step = Math.abs(top.lch.l - bottom.lch.l);
    // Everything that shows, so not with red stripes under the jacket.
    const same = main.every(
      (e) => e.block.category === "footwear" || (e.block.color.hex === top.block.color.hex && !patternInk(e.block)),
    );
    if (same) {
      value += 6;
      note = `${cap(top.block.color.name.toLowerCase())} head to toe. It looks deliberate.`;
    } else if (step < 0.08 && hueDistance(top.lch.h, bottom.lch.h) > 25 && (top.lch.c > 0.03 || bottom.lch.c > 0.03)) {
      value -= 14;
      if (value < 80) note = "Top and bottom are close but not matching. Go lighter or darker on one.";
    } else if (step > 0.35) value += 8;
  }
  if (range > 0.5) value += 4;
  if (range < 0.12 && clusters.length === 0) value -= 4;

  // Leather goods: black shoes with a brown belt and the like.
  const shoes = entries.find((e) => e.block.category === "footwear");
  const belt = entries.find((e) => e.block.typeId === "belt");
  if (shoes && belt) {
    const match = Math.abs(shoes.lch.l - belt.lch.l) < 0.2 && shoes.block.color.family === belt.block.color.family;
    value += match ? 4 : -5;
  }

  const patterned = blocks.filter((b) => b.pattern !== "solid" && b.pattern !== "textured" && b.pattern !== "logo");
  if (patterned.length === 1) value += 3;
  if (patterned.length > 1) {
    value -= 16 * (patterned.length - 1);
    note = `${patterned.length} patterns at once is a lot. Keep one.`;
  }
  return { value: clamp(value), note };
}

function scoreDress(blocks: ScorableBlock[], occasion?: OccasionId): { value: number; note: string } {
  const main = blocks.filter((b) => b.category !== "accessory");
  const f = main.map((b) => b.formality);
  const spread = Math.max(...f) - Math.min(...f);
  const mean = f.reduce((a, b) => a + b, 0) / f.length;
  let value = [100, 95, 74, 44, 28][spread] ?? 28;
  let note = spread <= 1 ? "Everything is dressed to the same level." : "A little dressed up, a little down.";
  if (spread >= 3) {
    const hi = main.reduce((a, b) => (b.formality > a.formality ? b : a));
    const lo = main.reduce((a, b) => (b.formality < a.formality ? b : a));
    note = `The ${hi.label.split(" ").slice(-1)[0]} and the ${lo.label.split(" ").slice(-1)[0]} belong at different events.`;
  }
  const occ = occasion ? getOccasion(occasion) : undefined;
  if (occ) {
    const [lo, hi] = occ.formality;
    const off = mean < lo ? lo - mean : mean > hi ? mean - hi : 0;
    if (off > 0) {
      value -= off * 34;
      if (off > 0.5) note = `${mean < lo ? "Too relaxed" : "Too dressed up"} for ${occ.label.toLowerCase()}.`;
    } else if (spread <= 1) note = `Right level for ${occ.label.toLowerCase()}.`;
  }
  return { value: clamp(value), note };
}

const SLIM_FITS = new Set(["fitted", "skinny", "slim"]);

function scoreShape(blocks: ScorableBlock[]): { value: number; note: string } {
  const upper =
    blocks.find((b) => b.category === "outerwear") ??
    blocks.find((b) => b.category === "layer") ??
    blocks.find((b) => b.category === "top");
  const lower = blocks.find((b) => b.category === "bottom");
  if (!upper || !lower?.fit || !upper.fit) return { value: 88, note: "One clean line from top to bottom." };

  const upLoose = LOOSE_FITS.has(upper.fit);
  const upSlim = SLIM_FITS.has(upper.fit);
  const lowLoose = LOOSE_FITS.has(lower.fit) || lower.fit === "relaxed";
  const lowSlim = SLIM_FITS.has(lower.fit);

  if (upLoose && lowSlim) return { value: 84, note: "Big on top, slim below." };
  if (upLoose && lowLoose) return { value: 92, note: "Loose all over, and it means it." };
  if (upLoose) return { value: 96, note: "Volume on top, a straight leg to ground it." };
  if (upSlim && lowLoose) return { value: 96, note: "Neat on top, wide below. Great proportions." };
  if (upSlim && lowSlim) return { value: 72, note: "Slim on slim is tight. Loosen one half." };
  if (lowLoose) return { value: 93, note: "Easy top, roomy leg." };
  return { value: 88, note: "Balanced, regular proportions." };
}

function scoreWeather(blocks: ScorableBlock[], weather: WeatherSnapshot): { value: number; note: string } {
  const t = effectiveTemp(weather);
  const [lo, hi] = warmthBandForTemp(t);
  const uppers = blocks.filter((b) => ["top", "layer", "outerwear", "fullbody"].includes(b.category));
  // Layers add up: the warmest piece counts fully, the rest a third each.
  const sorted = uppers.map((b) => b.warmth).sort((a, b) => b - a);
  const warmth = sorted.reduce((sum, w, i) => sum + (i === 0 ? w : w / 3), 0);
  const deg = `${Math.round(t)}°`;
  const under = lo - warmth;
  const over = warmth - (hi + 0.7);
  if (under > 0.3) return { value: clamp(90 - under * 30), note: `Cold for ${deg}. Add a layer.` };
  if (over > 0.3) return { value: clamp(92 - over * 26), note: `Warm for ${deg}. Lose a layer.` };
  return { value: 98, note: `Right for ${deg}.` };
}

/** Scores one outfit. Pass weather or an occasion to have them count. */
export function scoreFit(
  blocks: ScorableBlock[],
  context: { occasion?: OccasionId; weather?: WeatherSnapshot | null } = {},
): FitScore {
  if (!blocks.length) return { total: 0, verdict: "Empty", parts: [] };
  const parts: (FitScorePart & { weight: number })[] = [
    { id: "color", label: "Color", weight: 0.42, ...scoreColor(blocks) },
    { id: "dress", label: "Dress code", weight: 0.26, ...scoreDress(blocks, context.occasion) },
    { id: "shape", label: "Proportions", weight: 0.16, ...scoreShape(blocks) },
  ];
  if (context.weather) {
    parts.push({ id: "weather", label: "Weather", weight: 0.16, ...scoreWeather(blocks, context.weather) });
  }
  const sum = parts.reduce((a, p) => a + p.weight, 0);
  const mean = parts.reduce((a, p) => a + p.value * p.weight, 0) / sum;
  // The weakest part drags: one clash spoils an otherwise good fit.
  const worst = Math.min(...parts.map((p) => p.value));
  const total = Math.round(clamp(mean * 0.78 + worst * 0.22));
  return {
    total,
    verdict: verdictFor(total),
    parts: parts.map(({ id, label, value, note }) => ({ id, label, value: Math.round(value), note })),
  };
}

export function blocksForSlots<T extends { id: string }>(slots: OutfitSlots, byId: Map<string, T>): T[] {
  return outfitBlockIds(slots)
    .map((id) => byId.get(id))
    .filter((b): b is T => b !== undefined);
}

/* ------------------------------------------------------------------ */
/* Counting                                                            */
/* ------------------------------------------------------------------ */

/**
 * How many different outfits a closet can make: every top with every bottom
 * (or a full-body piece), every pair of shoes, with or without each layer and
 * each jacket. Accessories are left out so the number stays honest.
 */
export function countFits(blocks: readonly { category: Category; archivedAt?: Date | null }[]): number {
  const n = (c: Category) => blocks.filter((b) => b.category === c && !b.archivedAt).length;
  return (n("top") * n("bottom") + n("fullbody")) * n("footwear") * (1 + n("layer")) * (1 + n("outerwear"));
}

/* ------------------------------------------------------------------ */
/* Composing                                                           */
/* ------------------------------------------------------------------ */

/** Small seeded PRNG (mulberry32), so a composition can be reproduced. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface ComposeOptions {
  weather: WeatherSnapshot;
  occasion: OccasionId;
  count: number;
  /** Block ids that must appear in every outfit. */
  pinned?: string[];
  excluded?: string[];
  /** Style description, rules and today's steer, in the user's own words. */
  words?: string;
  /** Learned liking per block id, roughly -3..3 (see lib/taste/affinity). */
  affinity?: Map<string, number>;
  seed?: number;
}

export interface ComposedOutfit {
  name: string;
  slots: OutfitSlots;
  why: string;
  tip?: string;
  score: FitScore;
}

const STOP = new Set(
  "a an and or the with of for in on to it is my no not never avoid without any one per max only always when top tops over like that this more less very wear".split(" "),
);

/** Reads wishes and refusals out of free text: "oversized hoodie, no sweatpants". */
export function parseWords(text: string): { want: Set<string>; avoid: Set<string> } {
  const want = new Set<string>();
  const avoid = new Set<string>();
  for (const clause of text.toLowerCase().split(/[\n.,;:!?]+/)) {
    const negated = /\b(no|not|never|avoid|without|skip)\b/.test(clause);
    for (const raw of clause.match(/[a-z][a-z-]{2,}/g) ?? []) {
      if (STOP.has(raw)) continue;
      const word = raw.length > 4 && raw.endsWith("s") && !raw.endsWith("ss") ? raw.slice(0, -1) : raw;
      (negated ? avoid : want).add(word);
    }
  }
  return { want, avoid };
}

function wordBias(block: Block, words: { want: Set<string>; avoid: Set<string> }): number {
  const text = `${block.label} ${block.typeId} ${block.pattern} ${block.color.family} ${block.nickname ?? ""}`.toLowerCase();
  const tokens = new Set(text.split(/[^a-z-]+/).flatMap((t) => (t.endsWith("s") && t.length > 4 ? [t, t.slice(0, -1)] : [t])));
  let score = 0;
  for (const w of words.want) if (tokens.has(w)) score += 1;
  for (const w of words.avoid) if (tokens.has(w)) score -= 4;
  return clamp(score, -4, 3);
}

function pickFrom<T>(list: T[], rand: () => number): T | undefined {
  return list.length ? list[Math.floor(rand() * list.length)] : undefined;
}

const FAMILY_TRAITS: { test: (b: Block[]) => boolean; names: string[] }[] = [
  { test: (b) => b.flatMap((x) => colorsOn<BlockColor>(x)).every((c) => c.paletteId === "black"), names: ["All black everything", "Black on black"] },
  { test: (b) => b.flatMap((x) => colorsOn<BlockColor>(x)).every((c) => hexToLch(c.hex).l < 0.4), names: ["Lights off", "After dark"] },
  { test: (b) => b.flatMap((x) => colorsOn<BlockColor>(x)).every((c) => hexToLch(c.hex).l > 0.75), names: ["Off-duty cream", "Full bright", "Clean sheet"] },
];

function nameFor(slots: OutfitSlots, blocks: Block[], byId: Map<string, Block>, rand: () => number): string {
  const main = blocks.filter((b) => b.category !== "accessory" && b.category !== "footwear");
  for (const trait of FAMILY_TRAITS) if (main.length > 1 && trait.test(main)) return pickFrom(trait.names, rand)!;
  const hero = byId.get(slots.outerwear ?? slots.layer ?? slots.top ?? slots.fullbody ?? "");
  const lower = byId.get(slots.bottom ?? "");
  if (!hero) return "Today's fit";
  const piece = cap(hero.label.split(" ").length > 1 ? hero.typeId.replace(/-/g, " ").replace("t shirt", "tee") : hero.label);
  const colorName = (b: Block) => b.color.name.toLowerCase().replace(/^denim blue$/, "denim");
  const color = cap(colorName(hero));
  // "Denim blue denim jacket" says denim twice.
  const said = color.toLowerCase().split(" ").some((word) => piece.toLowerCase().includes(word));
  const options = [`${said ? piece : `${color} ${piece.toLowerCase()}`} day`];
  if (lower && lower.color.hex !== hero.color.hex) {
    options.push(`${color} on ${colorName(lower)}`, `${color} meets ${colorName(lower)}`);
  } else if (lower && main.every((b) => b.color.hex === hero.color.hex && !patternInk(b))) options.push(`${color} head to toe`);
  if (hero.fit === "oversized") options.push(`Big ${piece.toLowerCase()}`);
  return pickFrom(options, rand)!;
}

function tipFor(slots: OutfitSlots, byId: Map<string, Block>): string | undefined {
  const top = byId.get(slots.top ?? "");
  const layer = byId.get(slots.layer ?? "");
  const bottom = byId.get(slots.bottom ?? "");
  const shoes = byId.get(slots.footwear);
  if (layer && top && ["overshirt", "cardigan"].includes(layer.typeId)) return `Wear the ${layer.typeId} open so the ${top.color.name.toLowerCase()} shows.`;
  if (bottom && ["wide", "baggy"].includes(bottom.fit ?? "") && top && !slots.layer) return "Tuck the front to give the wide leg a waist.";
  if (bottom && ["jeans", "chinos"].includes(bottom.typeId) && shoes?.typeId === "boots") return "Cuff the hem once so the boots show.";
  if (top && ["shirt", "dress-shirt"].includes(top.typeId)) return "Roll the sleeves twice, no more.";
  if (layer?.typeId === "hoodie" && slots.outerwear) return "Pull the hood out over the collar.";
  if (bottom && ["straight", "relaxed"].includes(bottom.fit ?? "") && top?.fit === "oversized") return "Half-tuck to show where the waist is.";
  return undefined;
}

/**
 * Composes outfits from a closet: samples combinations that survive the
 * weather filter, scores each one, then picks the best set that does not
 * repeat itself. Returns fewer than `count` when the closet is too small.
 */
export function composeOutfits(closet: Block[], options: ComposeOptions): ComposedOutfit[] {
  const rand = seededRandom(options.seed ?? 1);
  const excluded = new Set(options.excluded ?? []);
  const pinned = (options.pinned ?? [])
    .map((id) => closet.find((b) => b.id === id))
    .filter((b): b is Block => Boolean(b));
  const context = filterClosetForWeather(closet, options.weather);
  const pool = [...new Set([...context.wearable.filter((b) => !excluded.has(b.id)), ...pinned])];
  const byId = new Map(pool.map((b) => [b.id, b]));
  const words = parseWords(options.words ?? "");
  const [occLo, occHi] = getOccasion(options.occasion)?.formality ?? [1, 5];

  const bias = new Map(
    pool.map((b) => {
      const liked = clamp(options.affinity?.get(b.id) ?? 0, -4, 4);
      const off = b.formality < occLo ? occLo - b.formality : b.formality > occHi ? b.formality - occHi : 0;
      return [b.id, wordBias(b, words) * 2.2 + liked - off * 1.5] as const;
    }),
  );

  const pinnedIn = (c: Category) => pinned.filter((b) => b.category === c);
  /* A pin narrows its slot to itself. Otherwise keep the better-suited two
     thirds of a big slot, so sampling is spent where the good outfits are. */
  const options_ = (c: Category): Block[] => {
    const pins = pinnedIn(c);
    if (pins.length) return pins;
    const list = pool.filter((b) => b.category === c).sort((a, b) => bias.get(b.id)! - bias.get(a.id)!);
    return list.length > 6 ? list.slice(0, Math.max(6, Math.ceil(list.length * 0.67))) : list;
  };
  const tops = options_("top");
  const bottoms = options_("bottom");
  const shoes = options_("footwear");
  const layers = options_("layer");
  const coats = options_("outerwear");
  const extras = options_("accessory");
  const full = options_("fullbody");
  if (!shoes.length) return [];

  const pinnedFull = pinnedIn("fullbody").length > 0;
  const pinnedHalf = pinnedIn("top").length > 0 || pinnedIn("bottom").length > 0;
  const canSplit = tops.length > 0 && bottoms.length > 0 && !pinnedFull;
  const canFull = full.length > 0 && !pinnedHalf;
  if (!canSplit && !canFull) return [];

  const layerChance = pinnedIn("layer").length ? 1 : { suggested: 0.8, optional: 0.3, none: 0 }[context.layer];
  const coatChance = pinnedIn("outerwear").length ? 1 : { required: 1, optional: 0.35, none: 0 }[context.outerwear];

  type Candidate = { slots: OutfitSlots; blocks: Block[]; score: FitScore; rank: number };
  const seen = new Set<string>();
  const candidates: Candidate[] = [];

  for (let i = 0; i < 900; i++) {
    const slots: OutfitSlots = { footwear: pickFrom(shoes, rand)!.id, accessories: [] };
    if (canFull && (!canSplit || rand() < 0.25)) slots.fullbody = pickFrom(full, rand)!.id;
    else {
      slots.top = pickFrom(tops, rand)!.id;
      slots.bottom = pickFrom(bottoms, rand)!.id;
    }
    if (rand() < layerChance) slots.layer = pickFrom(layers, rand)?.id;
    if (rand() < coatChance) slots.outerwear = pickFrom(coats, rand)?.id;
    const pins = pinnedIn("accessory").map((b) => b.id);
    slots.accessories = pins.slice(0, 2);
    if (!pins.length && extras.length && rand() < 0.65) slots.accessories.push(pickFrom(extras, rand)!.id);

    const key = outfitBlockIds(slots).join();
    if (seen.has(key)) continue;
    seen.add(key);

    const blocks = blocksForSlots(slots, byId);
    const score = scoreFit(blocks, { occasion: options.occasion, weather: options.weather });
    const liking = blocks.reduce((sum, b) => sum + bias.get(b.id)!, 0) / blocks.length;
    // Never suggest what the score itself would call too cold or too warm.
    const comfort = score.parts.find((p) => p.id === "weather")?.value ?? 100;
    const exposure = Math.max(0, 92 - comfort) * 0.8;
    candidates.push({ slots, blocks, score, rank: score.total + liking * 5 + rand() * 6 - exposure });
  }

  const chosen: Candidate[] = [];
  const uses = new Map<string, number>();
  while (chosen.length < options.count && candidates.length) {
    let best = -1;
    let bestRank = -Infinity;
    candidates.forEach((c, i) => {
      // Showing the same trousers three times is not three outfits.
      const repeat = c.blocks.reduce((sum, b) => {
        const weight = b.category === "accessory" || b.category === "footwear" ? 3 : 9;
        return sum + (uses.get(b.id) ?? 0) * weight;
      }, 0);
      if (c.rank - repeat > bestRank) {
        bestRank = c.rank - repeat;
        best = i;
      }
    });
    const [pick] = candidates.splice(best, 1);
    chosen.push(pick);
    for (const b of pick.blocks) uses.set(b.id, (uses.get(b.id) ?? 0) + 1);
  }

  const names = new Set<string>();
  return chosen.map((c) => {
    let name = nameFor(c.slots, c.blocks, byId, rand);
    for (let i = 0; names.has(name) && i < 6; i++) name = nameFor(c.slots, c.blocks, byId, rand);
    names.add(name);
    const notes = [...c.score.parts].sort((a, b) => b.value - a.value);
    const lead = c.score.parts.find((p) => p.id === "color")!;
    const second = notes.find((p) => p.id !== "color")!;
    return { name, slots: c.slots, why: `${lead.note} ${second.note}`, tip: tipFor(c.slots, byId), score: c.score };
  });
}

/** A short name for a fit put together by hand. The same pieces always get the same one. */
export function nameOutfit(slots: OutfitSlots, byId: Map<string, Block>): string {
  const seed = outfitBlockIds(slots)
    .join()
    .split("")
    .reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0, 7);
  return nameFor(slots, blocksForSlots(slots, byId), byId, seededRandom(seed));
}
