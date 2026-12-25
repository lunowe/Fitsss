import { describe, expect, it } from "vitest";

import { THEMES, derive, outfitBlockIds, type Block, type BlockInput } from "@/domain";
import { STARTER_PRESETS, starterInput } from "@/domain/starter";

import { MISSING, answersTheme, slotsKey, themeIdeas } from "./ideas";

const theme = (id: string) => THEMES.find((t) => t.id === id)!;
const block = (id: string, input: BlockInput): Block => ({
  ...input,
  ...derive(input),
  id,
  userId: "u",
  createdAt: new Date(0),
  updatedAt: new Date(0),
  archivedAt: null,
});
const closet = STARTER_PRESETS.map((preset) => block(preset.id, starterInput(preset)));
const byId = new Map(closet.map((b) => [b.id, b]));
const only = (...ids: string[]) => closet.filter((b) => ids.includes(b.id));

describe("themeIdeas", () => {
  it.each(THEMES.filter((t) => t.id !== "pattern-party").map((t) => [t.id]))("fills %s from the starter closet", (id) => {
    const ideas = themeIdeas(theme(id), closet, { count: 6, seed: 2 });
    expect(ideas).toHaveLength(6);
    expect(new Set(ideas.map((i) => i.key)).size).toBe(6);
    for (const idea of ideas) expect(answersTheme(theme(id), idea.slots, byId)).toBe(true);
  });

  it("finds a rare answer by building around it", () => {
    const striped = block("stripes", { ...starterInput(STARTER_PRESETS.find((p) => p.id === "jeans-blue")!), pattern: "stripe" });
    const ideas = themeIdeas(theme("pattern-party"), [...closet, striped], { count: 3, seed: 1 });
    expect(ideas.length).toBeGreaterThan(0);
    expect(ideas.every((i) => outfitBlockIds(i.slots).includes("stripes"))).toBe(true);
  });

  it("comes back empty when the closet cannot answer", () => {
    expect(themeIdeas(theme("denim-on-denim"), only("tee-light", "chinos", "sneaker"), { count: 6, seed: 1 })).toEqual([]);
    expect(themeIdeas(theme("all-black"), [], { count: 6, seed: 1 })).toEqual([]);
  });

  it("is the same for the same seed", () => {
    const keys = (seed: number) => themeIdeas(theme("big-on-top"), closet, { count: 6, seed }).map((i) => i.key);
    expect(keys(5)).toEqual(keys(5));
  });
});

describe("answersTheme", () => {
  it("refuses a fit with a piece that is gone", () => {
    const slots = { top: "gone", bottom: "jeans-blue", outerwear: "denim-jacket", footwear: "sneaker", accessories: [] };
    expect(answersTheme(theme("denim-on-denim"), slots, byId)).toBe(false);
    expect(answersTheme(theme("denim-on-denim"), { ...slots, top: "tee-light" }, byId)).toBe(true);
  });

  it("keys a fit by its pieces, not their order", () => {
    const a = { footwear: "s", top: "t", bottom: "b", accessories: ["x", "y"] };
    expect(slotsKey(a)).toBe(slotsKey({ ...a, accessories: ["y", "x"] }));
  });
});

it("says what is missing for every theme", () => {
  for (const t of THEMES) expect(MISSING[t.id]).toBeTruthy();
});
