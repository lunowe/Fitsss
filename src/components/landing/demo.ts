import { garmentAspect, garmentSvg } from "@/components/silhouettes/render";
import {
  blocksForSlots,
  derive,
  isGarment,
  paletteToBlockColor,
  requirePieceType,
  validateBlockInput,
  type Block,
  type OutfitSlots,
  type WeatherSnapshot,
} from "@/domain";

import { composeRested, freshPaper } from "./demo-turn";

/**
 * A small invented closet for the landing page: visitors play with the real
 * stylist and the real drawings, just not with their own clothes yet.
 * Server only. The client gets `DemoPiece`s plus a sprite.
 */
const ROWS: [typeId: string, color: string, shape: string, pattern?: string, second?: string][] = [
  ["t-shirt", "white", "relaxed"],
  ["t-shirt", "navy", "regular", "stripe", "white"],
  ["t-shirt", "black", "oversized", "graphic", "yellow"],
  ["shirt", "light-blue", "regular"],
  ["shirt", "rust", "relaxed", "check"],
  ["tank-top", "white", "fitted"],
  ["hoodie", "grey", "oversized"],
  ["crewneck-sweater", "burgundy", "relaxed"],
  ["cardigan", "cream", "relaxed"],
  ["leather-jacket", "black", "regular"],
  ["blazer", "charcoal", "oversized"],
  ["puffer", "mustard", "oversized"],
  ["jeans", "denim", "straight"],
  ["jeans", "black", "slim"],
  ["trousers", "brown", "wide"],
  ["chinos", "beige", "straight"],
  ["skirt", "black", "midi"],
  ["dress", "burgundy", "slip"],
  ["sneakers", "white", "low-top"],
  ["sneakers", "red", "high-top"],
  ["boots", "black", "chelsea"],
  ["cap", "forest", "baseball"],
  ["tote", "cream", "canvas-tote"],
  ["scarf", "camel", "wool-scarf"],
];

const EPOCH = new Date(0);

export const DEMO_CLOSET: Block[] = ROWS.map(([typeId, color, shape, pattern = "solid", second], i) => {
  const input = validateBlockInput({
    typeId,
    color: paletteToBlockColor(color),
    pattern,
    quantity: 1,
    ...(second ? { secondaryColor: paletteToBlockColor(second) } : {}),
    ...(isGarment(requirePieceType(typeId)) ? { fit: shape } : { variant: shape }),
  });
  if (!input.ok) throw new Error(`Demo piece ${typeId}: ${input.errors.join(", ")}`);
  return { ...input.value, ...derive(input.value), id: `d${i}`, userId: "demo", createdAt: EPOCH, updatedAt: EPOCH, archivedAt: null };
});

/** Width divided by height of each drawing, by piece id. */
export const DEMO_ASPECTS: Record<string, number> = Object.fromEntries(
  DEMO_CLOSET.map((b) => [b.id, garmentAspect(b.typeId, b.variant, b.fit)]),
);

/** Every demo garment once, as `<symbol id="d0">`…, for `<use>` to draw anywhere. */
export const DEMO_SPRITE = DEMO_CLOSET.map((b) =>
  garmentSvg({ ...b, color: b.color.hex, secondaryColor: b.secondaryColor?.hex }, { id: `${b.id}-p`, attrs: `id="${b.id}"` })
    .replace(/^<svg xmlns="[^"]*"/, "<symbol")
    .replace(/<\/svg>$/, "</symbol>"),
).join("");

/** A month of fits for the log section, one per day, no two neighbours on the same paper. */
export function demoMonth(days: number): { slots: OutfitSlots; paper: string }[] {
  const byId = new Map(DEMO_CLOSET.map((b) => [b.id, b]));
  const papers: string[] = [];
  return Array.from({ length: days }, (_, i) => {
    const weather: WeatherSnapshot = { tempC: 9 + ((i * 5) % 13), condition: "clear", source: "manual" };
    const occasion = i % 7 >= 5 ? "night-out" : i % 3 === 0 ? "work" : "everyday";
    const { slots } = composeRested(DEMO_CLOSET, 100 + i, { weather, occasion, seed: 40 + i * 17 });
    const colors = blocksForSlots(slots, byId).filter((p) => p.category !== "accessory").map((p) => p.color.hex);
    const paper = freshPaper(colors, `day${i}`, [i % 7 ? papers[i - 1] : undefined, papers[i - 7]]);
    papers.push(paper.id);
    return { slots, paper: paper.hex };
  });
}
