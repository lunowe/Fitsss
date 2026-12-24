import {
  OCCASIONS,
  blocksForSlots,
  composeOutfits,
  outfitBlockIds,
  scoreFit,
  toSharedPiece,
  type Block,
  type OutfitSlots,
  type Theme,
  type WeatherSnapshot,
} from "@/domain";

import { boardName } from "./names";

/** A fit that could be entered, drawn from the closet. */
export interface Idea {
  /** Its pieces, so the same fit is never offered twice. */
  key: string;
  name: string;
  slots: OutfitSlots;
  score: number;
}

/** What a closet usually lacks when it cannot answer a theme. */
export const MISSING: Record<string, string> = {
  "one-loud-color": "It takes one piece in a strong color, like red or mustard, and quiet pieces around it.",
  "denim-on-denim": "It takes two denim pieces, like jeans and a denim jacket.",
  "all-black": "It takes a black top, black bottoms and black shoes.",
  "big-on-top": "It takes something oversized or boxy to wear on top.",
  "pattern-party": "It takes two patterned pieces you can wear together, like a striped tee under a check overshirt.",
  "tone-on-tone": "It takes a top and bottoms from the same color family, like two blues or two greys.",
  "suit-and-sneakers": "It takes something tailored, like a blazer or trousers, and a pair of sneakers.",
  "three-layers": "It takes a top, a sweater or overshirt, and a jacket to go over both.",
};

export const missingFor = (theme: Pick<Theme, "id" | "brief">) => MISSING[theme.id] ?? theme.brief;

export const slotsKey = (slots: OutfitSlots) => outfitBlockIds(slots).sort().join();

/** Pairs worth building around before giving up on a closet. */
const MAX_PAIRS = 24;

const weather = (tempC: number): WeatherSnapshot => ({ tempC, condition: "clear", source: "manual" });
/** The challenge has no weather, so the search tries all of it: t-shirts, layers and coats. */
const CLIMATES = [27, 17, 9, 2].map(weather);
const MOODS = OCCASIONS.filter((o) => ["everyday", "smart", "night-out"].includes(o.id)).map((o) => o.id);

/** Whether a fit answers the brief. Everything it is made of has to still exist. */
export function answersTheme(theme: Theme, slots: OutfitSlots, byId: Map<string, Block>): boolean {
  const worn = blocksForSlots(slots, byId);
  return worn.length === outfitBlockIds(slots).length && worn.length > 0 && theme.test(worn.map(toSharedPiece));
}

/**
 * Fits from this closet that answer the theme, best first and not all built on
 * the same pieces. Samples widely; when a theme is rare in this closet it starts
 * from the pieces that answer it and builds around those.
 */
export function themeIdeas(theme: Theme, closet: readonly Block[], { count, seed }: { count: number; seed: number }): Idea[] {
  const pool = closet.filter((b) => !b.archivedAt);
  const byId = new Map(pool.map((b) => [b.id, b]));
  const found = new Map<string, Idea>();

  const look = (options: { pinned?: string[]; from?: Block[] }, run: number) => {
    const occasion = MOODS[run % MOODS.length];
    for (const { slots } of composeOutfits(options.from ?? pool, {
      weather: CLIMATES[run % CLIMATES.length],
      occasion,
      count: 40,
      pinned: options.pinned,
      seed: seed + run * 7919,
    })) {
      const key = slotsKey(slots);
      if (found.has(key) || !answersTheme(theme, slots, byId)) continue;
      found.set(key, { key, name: boardName(slots, byId), slots, score: scoreFit(blocksForSlots(slots, byId)).total });
    }
  };

  const enough = count * 3;
  for (let run = 0; run < CLIMATES.length * 2; run++) look({}, run);

  if (found.size < enough) {
    // Pieces that pass on their own: "all black" is easy once only the black ones are left.
    const alone = pool.filter((b) => b.category === "accessory" || theme.test([toSharedPiece(b)]));
    if (alone.some((b) => b.category === "footwear")) for (let run = 0; run < CLIMATES.length; run++) look({ from: alone }, run);
  }
  if (found.size < enough) {
    // Then pairs that carry the theme between them, like two patterns or two denims.
    const worn = pool.filter((b) => b.category !== "accessory");
    const pairs = worn.flatMap((a, i) =>
      worn
        .slice(i + 1)
        .filter((b) => b.category !== a.category && theme.test([toSharedPiece(a), toSharedPiece(b)]))
        .map((b) => [a.id, b.id]),
    );
    const step = Math.max(1, Math.floor(pairs.length / MAX_PAIRS));
    for (let i = 0; i < pairs.length && found.size < enough; i += step) look({ pinned: pairs[i] }, i);
  }

  /* Best first, but the third fit with the same trousers is not an idea. */
  const left = [...found.values()].sort((a, b) => b.score - a.score || (a.key < b.key ? -1 : 1));
  const uses = new Map<string, number>();
  const chosen: Idea[] = [];
  while (chosen.length < count && left.length) {
    const worth = (idea: Idea) => idea.score - outfitBlockIds(idea.slots).reduce((sum, id) => sum + (uses.get(id) ?? 0) * 6, 0);
    const best = left.reduce((a, b) => (worth(b) > worth(a) ? b : a));
    left.splice(left.indexOf(best), 1);
    chosen.push(best);
    for (const id of outfitBlockIds(best.slots)) uses.set(id, (uses.get(id) ?? 0) + 1);
  }
  return chosen;
}
