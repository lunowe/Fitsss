import { describe, expect, it } from "vitest";
import { validateBlockInput } from "./validate";

const tee = (color: unknown) => validateBlockInput({ typeId: "t-shirt", fit: "regular", pattern: "solid", quantity: 1, color });

describe("validateBlockInput colors", () => {
  it("takes a palette color from the palette, not from the client", () => {
    const result = tee({ name: "Free text", hex: "#1f2a44", family: "red", paletteId: "navy" });
    expect(result).toMatchObject({ ok: true, value: { color: { name: "Navy", family: "blue", paletteId: "navy" } } });
  });

  it("drops a palette id it does not know, however long", () => {
    const result = tee({ name: "Moss", hex: "#445533", family: "green", paletteId: "x".repeat(1_000_000) });
    expect(result).toMatchObject({ ok: true, value: { color: { name: "Moss", hex: "#445533", family: "green" } } });
    if (result.ok) expect(result.value.color).not.toHaveProperty("paletteId");
  });
});
