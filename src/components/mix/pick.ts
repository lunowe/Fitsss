import {
  effectiveTemp,
  scoreFit,
  slotsFromBlocks,
  type Block,
  type FitScore,
  type OutfitSlots,
  type WeatherSnapshot,
} from "@/domain";

/** What the Mix screen spins: four rails of pieces and which one hangs in the middle of each. */

export const REELS = ["jacket", "upper", "bottom", "shoes"] as const;
export type ReelId = (typeof REELS)[number];

export type Rails = Record<ReelId, Block[]>;

export type Mix = Record<ReelId, number> & { jacketOn: boolean };

/** Sorts a closet into rails. Dresses and jumpsuits hang with the tops. */
export function railsOf(blocks: readonly Block[]): Rails {
  const of = (...categories: Block["category"][]) => blocks.filter((b) => !b.archivedAt && categories.includes(b.category));
  const bottom = of("bottom");
  return {
    // Without a bottom to wear it with, a top cannot make an outfit.
    upper: bottom.length ? of("top", "fullbody") : of("fullbody"),
    bottom: of("top").length ? bottom : [],
    shoes: of("footwear"),
    jacket: of("outerwear", "layer"),
  };
}

export type Missing = "top" | "bottom" | "shoes";

/** What still has to be added before anything can be mixed. */
export function missingFrom(blocks: readonly Block[]): Missing[] {
  const has = (c: Block["category"]) => blocks.some((b) => b.category === c && !b.archivedAt);
  const missing: Missing[] = [];
  if (!has("fullbody")) {
    if (!has("top")) missing.push("top");
    if (!has("bottom")) missing.push("bottom");
  }
  if (!has("footwear")) missing.push("shoes");
  return missing;
}

export function piecesOf(rails: Rails, mix: Mix) {
  const upper = rails.upper[mix.upper];
  return {
    jacket: mix.jacketOn ? rails.jacket[mix.jacket] : undefined,
    upper,
    bottom: upper.category === "fullbody" ? undefined : rails.bottom[mix.bottom],
    shoes: rails.shoes[mix.shoes],
  };
}

export function wornBlocks(rails: Rails, mix: Mix): Block[] {
  const { jacket, upper, bottom, shoes } = piecesOf(rails, mix);
  return [jacket, upper, bottom, shoes].filter((b): b is Block => b !== undefined);
}

export const slotsOf = (blocks: Block[]): OutfitSlots => slotsFromBlocks(blocks);

export const mixKey = (rails: Rails, mix: Mix) =>
  wornBlocks(rails, mix)
    .map((b) => b.id)
    .join();

/**
 * Scores what is on screen. With the jacket rail put away in cold weather the
 * fit is judged as worn indoors, so "add a layer" does not sink every spin.
 */
export function scoreMix(rails: Rails, mix: Mix, weather: WeatherSnapshot | null): FitScore {
  const indoors = !mix.jacketOn && weather !== null && effectiveTemp(weather) < 16;
  return scoreFit(wornBlocks(rails, mix), { weather: indoors ? null : weather });
}

/** At or above this a shuffle counts as a good fit. */
const GOOD = 85;
const SAMPLES = 100;

export interface Pick {
  mix: Mix;
  score: FitScore;
  /** Off the beaten track on purpose. */
  wild: boolean;
}

/**
 * Where the reels stop. Samples combinations, throws out recent ones, and
 * draws from the good ones; now and then it deals a wild card instead.
 */
export function pickMix(
  rails: Rails,
  options: {
    current: Mix;
    held?: ReadonlySet<ReelId>;
    /** Keys of the last few fits, newest last. */
    recent?: readonly string[];
    weather?: WeatherSnapshot | null;
    rand?: () => number;
    wildChance?: number;
  },
): Pick {
  const { current, held = new Set<ReelId>(), recent = [], weather = null, rand = Math.random, wildChance = 0.1 } = options;
  const seen = new Set([...recent, mixKey(rails, current)]);

  const draw = (id: ReelId): number => {
    const rail = rails[id];
    if (held.has(id) || rail.length < 2) return current[id];
    let index = current[id];
    // Holding trousers means wearing them, so no dresses then.
    for (let i = 0; i < 12; i++) {
      index = Math.floor(rand() * rail.length);
      const wearable = id !== "upper" || !held.has("bottom") || rail[index].category !== "fullbody";
      if (index !== current[id] && wearable) return index;
    }
    return id === "upper" && held.has("bottom") && rail[index].category === "fullbody" ? current[id] : index;
  };

  const found = new Map<string, Pick & { fresh: boolean }>();
  for (let i = 0; i < SAMPLES; i++) {
    const mix: Mix = { ...current };
    for (const id of REELS) if (id !== "jacket" || current.jacketOn) mix[id] = draw(id);
    const key = mixKey(rails, mix);
    if (!found.has(key)) found.set(key, { mix, score: scoreMix(rails, mix, weather), wild: false, fresh: !seen.has(key) });
  }

  const all = [...found.values()];
  const fresh = all.filter((p) => p.fresh);
  const ranked = (fresh.length ? fresh : all).sort((a, b) => b.score.total - a.score.total);

  const odd = ranked.slice(-Math.ceil(ranked.length / 5)).filter((p) => p.score.total < GOOD);
  if (odd.length && ranked[0].score.total >= GOOD && rand() < wildChance) {
    const { mix, score } = odd[Math.floor(rand() * odd.length)];
    return { mix, score, wild: true };
  }

  const good = ranked.filter((p) => p.score.total >= GOOD);
  // A closet that cannot reach "good" still deals its own best.
  const pool = good.length ? good : ranked.slice(0, Math.max(1, Math.ceil(ranked.length / 5)));
  const weights = pool.map((p) => Math.exp((p.score.total - GOOD) / 7));
  let ticket = rand() * weights.reduce((a, b) => a + b, 0);
  const at = weights.findIndex((w) => (ticket -= w) <= 0);
  const { mix, score } = pool[at < 0 ? 0 : at];
  return { mix, score, wild: false };
}
