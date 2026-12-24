import { describe, expect, it } from "vitest";
import { paletteToBlockColor } from "./colors";
import { derive } from "./derive";
import { filterClosetForWeather, seasonalWeather, type WeatherSnapshot } from "./outfit";
import type { Block, BlockInput } from "./types";

const make = (typeId: string, fit: string, extra: Partial<BlockInput> = {}): Block => {
  const input: BlockInput = { typeId, color: paletteToBlockColor("navy"), fit, pattern: "solid", quantity: 1, ...extra };
  return { ...input, ...derive(input), id: `${typeId}-${extra.weight ?? ""}`, userId: "u", createdAt: new Date(0), updatedAt: new Date(0), archivedAt: null };
};
const at = (tempC: number): WeatherSnapshot => ({ tempC, condition: "clear", source: "manual" });
const kept = (blocks: Block[], tempC: number) => filterClosetForWeather(blocks, at(tempC)).wearable.map((b) => b.typeId);

describe("filterClosetForWeather", () => {
  it("keeps bare legs out of the cold, however heavy the fabric", () => {
    const closet = [make("shorts", "regular", { weight: "heavy" }), make("skirt", "midi"), make("dress", "fitted"), make("jeans", "straight")];
    expect(kept(closet, -5)).toEqual(["jeans"]);
    expect(kept(closet, 24)).toContain("skirt");
  });

  it("drops heavy wool trousers in a heatwave but keeps jeans", () => {
    const closet = [make("trousers", "wide", { material: "wool", weight: "heavy" }), make("jeans", "straight")];
    expect(kept(closet, 35)).toEqual(["jeans"]);
  });

  it("does not demand a coat nobody owns", () => {
    const context = filterClosetForWeather([make("jeans", "straight")], at(2));
    expect(context.outerwear).toBe("none");
    expect(context.notes.join(" ")).toMatch(/no suitable coat/);
  });
});

describe("seasonalWeather", () => {
  it("knows July is winter in Sydney", () => {
    const july = new Date("2026-07-10T12:00:00Z");
    expect(seasonalWeather(july, "Europe/Berlin").tempC).toBeGreaterThan(seasonalWeather(july, "Australia/Sydney").tempC + 10);
  });
});
