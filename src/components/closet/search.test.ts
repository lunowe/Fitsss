import { describe, expect, it } from "vitest";

import { derive, paletteToBlockColor, type Block, type BlockInput } from "@/domain";

import { colorLineOf, headlineOf } from "./labels";
import { matchesSearch } from "./search";

function block(input: Partial<BlockInput> & { typeId: string }, color = "white"): Block {
  const full: BlockInput = { color: paletteToBlockColor(color), pattern: "solid", quantity: 1, ...input };
  return {
    ...full,
    ...derive(full),
    id: "x",
    userId: "u",
    createdAt: new Date(0),
    updatedAt: new Date(0),
    archivedAt: null,
  };
}

const tee = block({ typeId: "t-shirt", fit: "relaxed", material: "cotton" });
const striped = block({ typeId: "t-shirt", fit: "boxy", pattern: "stripe", secondaryColor: paletteToBlockColor("white") }, "navy");
const jeans = block({ typeId: "jeans", fit: "straight", material: "denim" }, "denim");
const sneakers = block({ typeId: "sneakers", variant: "low-top", material: "leather" });
const sweater = block({ typeId: "crewneck-sweater", fit: "regular", nickname: "Chloé" }, "grey");
const flannel = block({ typeId: "shirt", fit: "relaxed", pattern: "check" }, "red");

describe("matchesSearch", () => {
  it.each([
    [tee, "white tee"],
    [tee, "tee white"],
    [tee, "cotton  relaxed"],
    [tee, "tshirt"],
    [tee, "t shirt"],
    [tee, "T-Shirts"],
    [tee, "tops"],
    [striped, "striped navy"],
    [jeans, "pants"],
    [jeans, "blue denim"],
    [jeans, "denim blue pants"],
    [sneakers, "trainers"],
    [sneakers, "train"],
    [sneakers, "white shoes"],
    [sneakers, "sneaker"],
    [sweater, "gray jumper"],
    [sweater, "chloe"],
    [flannel, "plaid shirt"],
    [flannel, ""],
  ] as const)("finds %#: %s", (piece, query) => {
    expect(matchesSearch(piece, query)).toBe(true);
  });

  it.each([
    [tee, "black tee"],
    [tee, "white trainers"],
    [striped, "red"],
    [jeans, "sneakers"],
    [sneakers, "pants"],
  ] as const)("skips %#: %s", (piece, query) => {
    expect(matchesSearch(piece, query)).toBe(false);
  });
});

describe("labels", () => {
  it("reads as words, without separators", () => {
    expect(headlineOf(tee)).toBe("Relaxed T-shirt");
    expect(headlineOf(sneakers)).toBe("Low-top sneakers");
    expect(headlineOf({ typeId: "cap", variant: "dad" })).toBe("Dad cap");
    expect(headlineOf({ typeId: "bag", variant: "backpack" })).toBe("Backpack");
    expect(headlineOf(sweater)).toBe("Crewneck sweater");
    expect(colorLineOf(jeans)).toBe("Denim blue");
    expect(colorLineOf(tee)).toBe("White, cotton");
    expect(colorLineOf(striped)).toBe("Navy and white");
  });
});
