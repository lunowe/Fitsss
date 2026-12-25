import { describe, expect, it } from "vitest";

import { PALETTE, derive, toSharedPiece, type Block, type BlockColor, type BlockInput } from "@/domain";
import { STARTER_PRESETS, starterInput } from "@/domain/starter";

import { boardName, boardPieces, nearestColor } from "./names";

const RUDE = "buy my crypto";
const rude = (id: string): Block => {
  const input: BlockInput = starterInput(STARTER_PRESETS.find((p) => p.id === id)!);
  const own = (color: BlockColor) => ({ name: RUDE, hex: color.hex, family: color.family });
  const typed = {
    ...input,
    nickname: RUDE,
    color: own(input.color),
    ...(input.patternColor ? { patternColor: own(input.patternColor) } : {}),
  };
  return { ...typed, ...derive(typed), id, userId: "u", createdAt: new Date(0), updatedAt: new Date(0), archivedAt: null };
};
const closet = ["tee-light", "shirt-check", "jeans-blue", "sneaker", "hoodie", "puffer", "dress"].map(rude);
const byId = new Map(closet.map((b) => [b.id, b]));

describe("nearestColor", () => {
  it("finds a palette color for itself and its neighbours", () => {
    for (const color of PALETTE) expect(nearestColor(color.hex).hex).toBe(color.hex);
    expect(nearestColor("#010101").name).toBe(nearestColor("#000000").name);
  });
});

describe("public words", () => {
  it("never carry anything the owner typed", () => {
    const fits = [
      { top: "tee-light", bottom: "jeans-blue", footwear: "sneaker", accessories: [] },
      { top: "tee-light", layer: "hoodie", bottom: "jeans-blue", footwear: "sneaker", accessories: [] },
      { top: "tee-light", outerwear: "puffer", bottom: "jeans-blue", footwear: "sneaker", accessories: [] },
      { fullbody: "dress", footwear: "sneaker", accessories: [] },
    ];
    for (const slots of fits) {
      expect(boardName(slots, byId).toLowerCase()).not.toContain("crypto");
      expect(boardName(slots, byId)).toBe(boardName(slots, byId));
    }
    expect(JSON.stringify(boardPieces(closet.map(toSharedPiece)))).not.toContain("crypto");
  });

  it("leave the drawing alone", () => {
    const [before] = closet.map(toSharedPiece);
    const [after] = boardPieces([before]);
    expect({ ...after, label: "", color: after.color.hex }).toEqual({ ...before, label: "", color: before.color.hex });
  });
});
