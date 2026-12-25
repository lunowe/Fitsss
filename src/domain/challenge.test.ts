import { describe, expect, it } from "vitest";
import { getBackdrop } from "./backdrops";
import { THEMES, duelScore, previousWeek, themeForWeek, weekKey, weekStart } from "./challenge";
import { paletteToBlockColor } from "./colors";
import type { SharedPiece } from "./share";
import { requirePieceType } from "./catalog";

const piece = (typeId: string, color: string, extra: Partial<SharedPiece> = {}): SharedPiece => ({
  typeId,
  category: requirePieceType(typeId).category,
  color: paletteToBlockColor(color),
  pattern: "solid",
  label: typeId,
  ...extra,
});
const theme = (id: string) => THEMES.find((t) => t.id === id)!;

describe("weeks", () => {
  it("follows ISO rules around new year", () => {
    expect(weekKey(new Date("2026-12-24T10:00:00Z"))).toBe("2026-W52");
    expect(weekKey(new Date("2027-01-01T10:00:00Z"))).toBe("2026-W53");
    expect(weekKey(new Date("2027-01-04T00:00:00Z"))).toBe("2027-W01");
    expect(previousWeek("2027-W01")).toBe("2026-W53");
    expect(weekStart("2026-W52").toISOString()).toBe("2026-12-21T00:00:00.000Z");
  });

  it("changes the theme every week, across new year too", () => {
    expect(themeForWeek("2027-W01").id).not.toBe(themeForWeek("2026-W53").id);
  });
});

describe("themes", () => {
  it("have a real backdrop", () => {
    for (const t of THEMES) expect(getBackdrop(t.backdrop)).toBeDefined();
  });

  it("accept what they ask for and nothing else", () => {
    const plain = [piece("t-shirt", "white"), piece("trousers", "black"), piece("boots", "black")];
    expect(theme("one-loud-color").test(plain)).toBe(false);
    expect(theme("one-loud-color").test([piece("t-shirt", "red"), ...plain.slice(1)])).toBe(true);
    expect(theme("all-black").test([piece("t-shirt", "black"), ...plain.slice(1)])).toBe(true);
    expect(theme("all-black").test(plain)).toBe(false);
    expect(theme("denim-on-denim").test([piece("denim-jacket", "denim"), piece("jeans", "denim")])).toBe(true);
    expect(theme("tone-on-tone").test([piece("t-shirt", "navy"), piece("jeans", "denim")])).toBe(true);
    const redStripes = piece("t-shirt", "black", { pattern: "stripe", patternColor: paletteToBlockColor("red") });
    expect(theme("one-loud-color").test([redStripes, ...plain.slice(1)])).toBe(true);
    expect(theme("all-black").test([redStripes, ...plain.slice(1)])).toBe(false);
    expect(theme("tone-on-tone").test([redStripes, piece("trousers", "black")])).toBe(false);
    expect(theme("suit-and-sneakers").test([piece("blazer", "navy"), piece("sneakers", "white")])).toBe(true);
  });
});

describe("duelScore", () => {
  it("prefers a proven winner to a lucky one", () => {
    expect(duelScore(40, 50)).toBeGreaterThan(duelScore(3, 3));
    expect(duelScore(0, 0)).toBe(0);
  });
});
