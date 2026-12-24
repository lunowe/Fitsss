import { backdropFor, blocksForSlots, composeOutfits, hashString, type Backdrop, type Block, type ComposeOptions, type ComposedOutfit, type OccasionId } from "@/domain";

export type Shown = ComposedOutfit & { key: number; paper: Backdrop };

const OCCASIONS: OccasionId[] = ["everyday", "date", "work", "night-out", "travel"];
const TEMPS = [24, 17, 12, 20, 8];

/**
 * One fit, with about a third of the closet resting. The stylist has
 * favourites, and a demo that keeps showing the same shirt undersells the
 * arithmetic.
 */
export function composeRested(closet: Block[], turn: number, options: Omit<ComposeOptions, "count" | "excluded">): ComposedOutfit {
  const excluded = closet.filter((b) => hashString(`${b.id}:${turn}`) % 5 < 2).map((b) => b.id);
  const [outfit] = composeOutfits(closet, { ...options, count: 1, excluded });
  return outfit ?? composeOutfits(closet, { ...options, count: 1 })[0];
}

/** A paper that suits these colours and is none of `avoid`. */
export function freshPaper(colors: string[], key: string, avoid: (string | undefined)[]): Backdrop {
  let paper = backdropFor(colors, key);
  for (let i = 1; avoid.includes(paper.id) && i < 24; i++) paper = backdropFor(colors, `${key}.${i}`);
  return paper;
}

/** Deterministic for a given turn, so the server and the browser agree on the first fit. */
export function demoTurn(closet: Block[], turn: number, avoidPaper?: string): Shown {
  const outfit = composeRested(closet, turn, {
    weather: { tempC: TEMPS[turn % TEMPS.length], condition: "clear", source: "manual" },
    occasion: OCCASIONS[turn % OCCASIONS.length],
    seed: 5 + turn * 7919,
  });
  const colors = blocksForSlots(outfit.slots, new Map(closet.map((b) => [b.id, b])))
    .filter((b) => b.category !== "accessory")
    .map((b) => b.color.hex);
  // Two shuffles on the same paper would look like nothing happened.
  return { ...outfit, key: turn, paper: freshPaper(colors, outfit.name + turn, [avoidPaper]) };
}
