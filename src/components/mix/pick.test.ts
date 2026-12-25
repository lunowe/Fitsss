import { describe, expect, it } from "vitest";

import { derive, paletteToBlockColor, seededRandom, type Block, type BlockInput } from "@/domain";

import { drawingOf, figureOf } from "./figure";
import { missingFrom, mixKey, piecesOf, pickMix, railsOf, scoreMix, slotsOf, wornBlocks, type Mix } from "./pick";

let n = 0;
function piece(typeId: string, color: string, fit?: string): Block {
  const input: BlockInput = { typeId, color: paletteToBlockColor(color), fit, pattern: "solid", quantity: 1 } as BlockInput;
  return { ...input, ...derive(input), id: `b${n++}`, userId: "u", createdAt: new Date(0), updatedAt: new Date(0), archivedAt: null } as Block;
}

const closet = [
  piece("t-shirt", "white", "relaxed"),
  piece("t-shirt", "black", "oversized"),
  piece("polo", "forest", "regular"),
  piece("shirt", "purple", "regular"),
  piece("dress", "burgundy", "midi"),
  piece("jeans", "denim", "straight"),
  piece("trousers", "brown", "wide"),
  piece("shorts", "yellow", "regular"),
  piece("cargo-pants", "olive", "baggy"),
  piece("sneakers", "white"),
  piece("boots", "black"),
  piece("loafers", "brown"),
  piece("denim-jacket", "denim", "regular"),
  piece("hoodie", "grey", "oversized"),
  piece("cap", "black"),
];
const rails = railsOf(closet);
const start: Mix = { jacket: 0, upper: 0, bottom: 0, shoes: 0, jacketOn: false };

describe("railsOf and missingFrom", () => {
  it("hangs dresses with the tops and leaves accessories out", () => {
    expect(rails.upper).toHaveLength(5);
    expect(rails.jacket).toHaveLength(2);
    expect(Object.values(rails).flat().some((b) => b.category === "accessory")).toBe(false);
  });

  it("names exactly what is missing", () => {
    expect(missingFrom(closet)).toEqual([]);
    expect(missingFrom([])).toEqual(["top", "bottom", "shoes"]);
    expect(missingFrom(closet.filter((b) => b.category === "top"))).toEqual(["bottom", "shoes"]);
    expect(missingFrom(closet.filter((b) => ["fullbody", "footwear"].includes(b.category)))).toEqual([]);
  });

  it("only offers dresses when there is nothing to wear a top with", () => {
    const some = railsOf(closet.filter((b) => b.category !== "bottom"));
    expect(some.upper.every((b) => b.category === "fullbody")).toBe(true);
  });
});

describe("pickMix", () => {
  const spin = (count: number, options: Partial<Parameters<typeof pickMix>[1]> = {}) => {
    const rand = seededRandom(5);
    const recent: string[] = [];
    let current = start;
    return Array.from({ length: count }, () => {
      const pick = pickMix(rails, { current, rand, recent: recent.slice(-8), ...options });
      current = pick.mix;
      recent.push(mixKey(rails, pick.mix));
      return pick;
    });
  };

  it("lands on good fits, with the odd wild card", () => {
    const picks = spin(300);
    const wild = picks.filter((p) => p.wild);
    expect(picks.filter((p) => !p.wild).every((p) => p.score.total >= 85)).toBe(true);
    expect(wild.length).toBeGreaterThan(10);
    expect(wild.length).toBeLessThan(60);
    expect(wild.every((p) => p.score.total < 85)).toBe(true);
  });

  it("does not deal a recent fit again", () => {
    const keys = spin(100).map((p) => mixKey(rails, p.mix));
    keys.forEach((key, i) => expect(keys.slice(Math.max(0, i - 8), i)).not.toContain(key));
  });

  it("leaves held pieces alone, and never swaps held trousers for a dress", () => {
    for (const { mix } of spin(120, { held: new Set(["bottom", "shoes"]) })) {
      expect([mix.bottom, mix.shoes]).toEqual([0, 0]);
      expect(piecesOf(rails, mix).bottom).toBeDefined();
    }
  });

  it("makes outfits that can be saved", () => {
    for (const { mix } of spin(60, { current: { ...start, jacketOn: true } })) {
      const slots = slotsOf(wornBlocks(rails, mix));
      expect(slots.footwear).toBeTruthy();
      expect(Boolean(slots.fullbody) !== Boolean(slots.top && slots.bottom)).toBe(true);
      expect(Boolean(slots.outerwear) || Boolean(slots.layer)).toBe(true);
    }
  });

  it("copes with a closet of one outfit", () => {
    const tiny = railsOf([closet[3], closet[7], closet[9]]);
    expect(pickMix(tiny, { current: start, rand: seededRandom(1) }).mix).toEqual(start);
  });

  it("does not mark an indoor fit down for the cold, but does with the jacket rail out", () => {
    const cold = { tempC: 0, condition: "clear", source: "manual" } as const;
    expect(scoreMix(rails, start, cold)).toEqual(scoreMix(rails, start, null));
    expect(scoreMix(rails, { ...start, jacketOn: true }, cold).parts.map((p) => p.id)).toContain("weather");
  });
});

describe("figureOf", () => {
  const by = (typeId: string) => closet.find((b) => b.typeId === typeId)!;
  const base = { upper: by("t-shirt"), bottom: by("jeans"), shoes: by("sneakers") };

  it("tucks the waistband under the hem and stands on the shoes", () => {
    const f = figureOf(base);
    expect(f.bottom).toBeLessThan(drawingOf(base.upper).h);
    expect(f.bottom).toBeGreaterThan(drawingOf(base.upper).h - 10);
    expect(f.height).toBeGreaterThan(f.bottom + drawingOf(base.bottom).h);
  });

  it("is shorter in shorts, and an open jacket does not make it taller", () => {
    expect(figureOf({ ...base, bottom: by("shorts") }).height).toBeLessThan(figureOf(base).height - 15);
    expect(figureOf({ ...base, jacket: by("denim-jacket") }).height).toBeLessThanOrEqual(figureOf(base).height);
  });

  it("lets the hem show under a pullover", () => {
    const f = figureOf({ ...base, jacket: by("hoodie") });
    const hem = f.upper + drawingOf(base.upper).h * f.under;
    expect(hem - f.bottom).toBeGreaterThan(6);
    expect(hem).toBeLessThan(drawingOf(by("hoodie")).h);
  });
});
