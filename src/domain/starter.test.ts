import { describe, expect, it } from "vitest";

import { getPaletteColor } from "./colors";
import { STARTER_PRESETS, STARTER_SECTIONS, missingForFit, starterCategory, starterInput } from "./starter";
import { countFits } from "./stylist";
import { validateBlockInput } from "./validate";

describe("starter presets", () => {
  it("has unique ids and fits in one save", () => {
    expect(new Set(STARTER_PRESETS.map((p) => p.id)).size).toBe(STARTER_PRESETS.length);
    expect(STARTER_PRESETS.length).toBeGreaterThanOrEqual(40);
    // createBlocks takes at most 60 pieces per call.
    expect(STARTER_PRESETS.length).toBeLessThanOrEqual(60);
  });

  it.each(STARTER_PRESETS.map((p) => [p.id, p] as const))("%s is a valid block in every colour", (_, preset) => {
    expect(new Set(preset.colors).size).toBe(preset.colors.length);
    preset.colors.forEach((id, index) => {
      expect(getPaletteColor(id), id).toBeDefined();
      expect(id).not.toBe(preset.second);
      const input = starterInput(preset, index);
      expect(validateBlockInput(input)).toEqual({ ok: true, value: input });
      expect(input.color.paletteId).toBe(id);
    });
  });

  it("files every preset under its own category, without a plain duplicate", () => {
    for (const section of STARTER_SECTIONS) {
      for (const preset of section.presets) expect(starterCategory(preset)).toBe(section.category);
    }
    const looks = STARTER_PRESETS.map((p) => [p.typeId, p.cut, p.colors[0], p.pattern].join());
    expect(new Set(looks).size).toBe(looks.length);
  });

  it("wraps around when the colours run out", () => {
    const [preset] = STARTER_PRESETS;
    expect(starterInput(preset, preset.colors.length).color.paletteId).toBe(preset.colors[0]);
  });
});

describe("missingForFit", () => {
  it("asks for a top, then a bottom, then shoes", () => {
    expect(missingForFit([])).toBe("top");
    expect(missingForFit(["top", "layer"])).toBe("bottom");
    expect(missingForFit(["top", "bottom"])).toBe("footwear");
    expect(missingForFit(["top", "bottom", "footwear"])).toBeNull();
  });

  it("lets a dress stand in for both", () => {
    expect(missingForFit(["fullbody"])).toBe("footwear");
    expect(missingForFit(["fullbody", "footwear"])).toBeNull();
  });

  it("agrees with countFits", () => {
    for (const owned of [["top"], ["top", "bottom", "footwear"], ["fullbody", "footwear"], ["bottom", "footwear"]] as const) {
      expect(missingForFit(owned) === null).toBe(countFits(owned.map((category) => ({ category }))) > 0);
    }
  });
});
