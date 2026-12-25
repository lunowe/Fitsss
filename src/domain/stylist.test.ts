import { describe, expect, it } from "vitest";
import { BACKDROPS, backdropFor } from "./backdrops";
import { paletteToBlockColor } from "./colors";
import { derive } from "./derive";
import { validateOutfit, type WeatherSnapshot } from "./outfit";
import { composeOutfits, countFits, parseWords, scoreFit } from "./stylist";
import type { Block, BlockInput } from "./types";

let n = 0;
function block(typeId: string, color: string, fitOrVariant: string, extra: Partial<BlockInput> = {}): Block {
  const garment = !["sneakers", "boots", "loafers", "dress-shoes", "cap", "belt"].includes(typeId);
  const input: BlockInput = {
    typeId,
    color: paletteToBlockColor(color),
    pattern: "solid",
    quantity: 1,
    ...(garment ? { fit: fitOrVariant } : { variant: fitOrVariant }),
    ...extra,
  };
  const now = new Date(0);
  return { ...input, ...derive(input), id: `b${n++}`, userId: "u", createdAt: now, updatedAt: now, archivedAt: null };
}

const closet = [
  block("t-shirt", "white", "relaxed"),
  block("t-shirt", "black", "regular"),
  block("shirt", "light-blue", "regular"),
  block("hoodie", "grey", "oversized"),
  block("overshirt", "olive", "relaxed"),
  block("wool-coat", "camel", "regular"),
  block("jeans", "denim", "straight"),
  block("trousers", "black", "wide"),
  block("shorts", "navy", "regular"),
  block("sneakers", "white", "low-top"),
  block("boots", "black", "chelsea"),
  block("cap", "black", "baseball"),
];
const mild: WeatherSnapshot = { tempC: 15, condition: "cloudy", source: "manual" };

describe("scoreFit", () => {
  it("rates a quiet, coherent outfit well above a clash", () => {
    const good = scoreFit([block("t-shirt", "white", "relaxed"), block("jeans", "denim", "straight"), block("sneakers", "white", "low-top")]);
    const bad = scoreFit([
      block("t-shirt", "orange", "fitted", { pattern: "graphic" }),
      block("trousers", "purple", "skinny", { pattern: "check" }),
      block("dress-shoes", "teal", "oxford"),
    ]);
    expect(good.total).toBeGreaterThanOrEqual(85);
    expect(bad.total).toBeLessThan(60);
  });

  it("sees the colour of a pattern, not only the cloth", () => {
    const rest = [block("jeans", "black", "straight"), block("sneakers", "black", "low-top")];
    const colorNote = (tee: Block) => scoreFit([tee, ...rest]).parts.find((p) => p.id === "color")!.note;
    const striped = (ink: string) => block("t-shirt", "black", "regular", { pattern: "stripe", patternColor: paletteToBlockColor(ink) });
    expect(colorNote(block("t-shirt", "black", "regular"))).toMatch(/head to toe/);
    expect(colorNote(striped("black"))).toMatch(/head to toe/);
    expect(colorNote(striped("red"))).toMatch(/^Red is the one loud color/);
    const under = scoreFit([block("leather-jacket", "black", "regular"), striped("red"), ...rest]).parts.find((p) => p.id === "color")!;
    expect(under.note).toMatch(/^Red is the one loud color/);
  });

  it("notices when the outfit is too cold", () => {
    const parts = scoreFit([closet[0], closet[8], closet[9]], { weather: { ...mild, tempC: 0 } }).parts;
    expect(parts.find((p) => p.id === "weather")!.note).toMatch(/Cold/);
  });

  it("stays within 0..100", () => {
    for (const p of scoreFit(closet).parts) expect(p.value).toBeGreaterThanOrEqual(0);
  });
});

describe("composeOutfits", () => {
  it("returns distinct, valid outfits and is deterministic per seed", () => {
    const run = (seed: number) => composeOutfits(closet, { weather: mild, occasion: "everyday", count: 3, seed });
    const outfits = run(7);
    expect(outfits).toHaveLength(3);
    const byId = new Map(closet.map((b) => [b.id, b]));
    for (const o of outfits) expect(validateOutfit(o, byId).ok).toBe(true);
    expect(new Set(outfits.map((o) => JSON.stringify(o.slots))).size).toBe(3);
    expect(run(7)).toEqual(outfits);
  });

  it("puts a coat on when it is freezing and never shorts", () => {
    for (const o of composeOutfits(closet, { weather: { ...mild, tempC: 3 }, occasion: "everyday", count: 3 })) {
      expect(o.slots.outerwear).toBe(closet[5].id);
      expect(o.slots.bottom).not.toBe(closet[8].id);
    }
  });

  it("honours pins, exclusions and written refusals", () => {
    const pin = closet[2].id;
    for (const o of composeOutfits(closet, { weather: mild, occasion: "everyday", count: 3, pinned: [pin], excluded: [closet[9].id] })) {
      expect(o.slots.top).toBe(pin);
      expect(o.slots.footwear).toBe(closet[10].id);
    }
    for (const o of composeOutfits(closet, { weather: mild, occasion: "everyday", count: 1, words: "no black" })) {
      expect(o.slots.top).not.toBe(closet[1].id);
    }
  });

  it("returns nothing when there are no shoes", () => {
    expect(composeOutfits(closet.slice(0, 9), { weather: mild, occasion: "everyday", count: 3 })).toEqual([]);
  });
});

describe("helpers", () => {
  it("counts combinations", () => {
    // 3 tops × 3 bottoms × 2 shoes × (1 + 2 layers) × (1 + 1 coat)
    expect(countFits(closet)).toBe(108);
    expect(countFits([])).toBe(0);
  });

  it("separates wishes from refusals", () => {
    const words = parseWords("Oversized hoodie over wide jeans.\nNo sweatpants");
    expect(words.want.has("oversized")).toBe(true);
    expect(words.avoid.has("sweatpant")).toBe(true);
  });

  it("never puts a garment on paper of its own colour", () => {
    for (const paper of BACKDROPS) {
      for (const key of ["a", "b", "c", "d", "e"]) expect(backdropFor([paper.hex, "#ffffff"], key).id).not.toBe(paper.id);
    }
  });
});
