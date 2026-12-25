import { describe, expect, it } from "vitest";

import { garmentSvg, lookOf, ownDrawing } from "@/components/silhouettes/render";
import { applyCatalogExtension, clearCatalogExtension } from "@/domain";

import { isFitId, newFitId } from "./slug";
import { LEADING, STRETCH, measure, printable, scoreStretch, setType, titleOf } from "./type";
import { cleanName, firstNameOf, slotsMatch, validateShareInput } from "./validate";
import { isVote, isVoterId, resultLine, splitOf } from "./votes";
import { plainWords } from "./words";
import { SHOWCASE } from "./showcase";

const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

describe("slug", () => {
  it("makes ids it accepts, and no two alike", () => {
    const ids = Array.from({ length: 500 }, newFitId);
    expect(ids.every(isFitId)).toBe(true);
    expect(new Set(ids).size).toBe(500);
  });
  it("refuses anything else", () => {
    for (const bad of ["", "short", "../../etc/x", "aaaaaaaaaa", newFitId() + "2", null]) expect(isFitId(bad)).toBe(false);
  });
});

describe("votes", () => {
  it("splits into whole percentages that add up", () => {
    expect(splitOf({ wear: 1, change: 2 })).toEqual({ wear: 33, change: 67 });
    expect(splitOf({ wear: 0, change: 0 })).toEqual({ wear: 0, change: 0 });
  });
  it("says it in one line", () => {
    expect(resultLine({ wear: 3, change: 1 })).toBe("75% yes, 4 votes");
    expect(resultLine({ wear: 1, change: 0 })).toBe("100% yes, 1 vote");
    expect(resultLine({ wear: 0, change: 0 })).toBe("No votes yet");
  });
  it("only knows two votes and random voter ids", () => {
    expect(isVote("wear")).toBe(true);
    expect(isVote("toString")).toBe(false);
    expect(isVoterId(crypto.randomUUID())).toBe(true);
    expect(isVoterId("me")).toBe(false);
  });
});

describe("share input", () => {
  const slots = { top: ID(1), bottom: ID(2), footwear: ID(3), accessories: [ID(4), ID(5), ID(6)] };
  it("cleans the name and caps accessories", () => {
    const result = validateShareInput({ name: "  Night\u202e\n out ", slots });
    expect(result.ok && result.value.name).toBe("Night out");
    expect(result.ok && result.value.slots.accessories).toHaveLength(2);
    expect(result.ok && result.value.showName).toBe(false);
    expect([...cleanName("👟".repeat(90))]).toHaveLength(60);
  });
  it("refuses half an outfit and ids that are not ids", () => {
    expect(validateShareInput({ name: "x", slots: { footwear: ID(3) } }).ok).toBe(false);
    expect(validateShareInput({ name: "x", slots: { ...slots, top: "1; drop" } }).ok).toBe(false);
    expect(validateShareInput(null).ok).toBe(false);
  });
  it("ignores a context it does not know", () => {
    const result = validateShareInput({ name: "x", slots, context: { occasion: "moon", weather: { tempC: "hot" } } });
    expect(result.ok && result.value.context).toEqual({ occasion: undefined, weather: undefined });
  });
  it("wants every piece in its own kind of slot", () => {
    const kinds = new Map([[ID(1), "top"], [ID(2), "bottom"], [ID(3), "footwear"]] as const);
    expect(slotsMatch({ top: ID(1), bottom: ID(2), footwear: ID(3), accessories: [] }, kinds)).toBe(true);
    expect(slotsMatch({ top: ID(2), bottom: ID(1), footwear: ID(3), accessories: [] }, kinds)).toBe(false);
  });
  it("gives out a first name and never an address", () => {
    expect(firstNameOf("Lena Marie Vogt")).toBe("Lena");
    expect(firstNameOf("lena@example.com")).toBeNull();
    expect(firstNameOf("  ")).toBeNull();
  });
});

describe("setType", () => {
  const box = { width: 1000, height: 400, maxLines: 3 };
  it("fills the measure without spilling over", () => {
    for (const name of ["Navy meets olive", "Lights off", "Black leather jacket day", "The one I wore to my sister's wedding and then to the bar ok", "Fit"]) {
      const set = setType(name, box);
      expect(set.height).toBeLessThanOrEqual(400.001);
      expect(set.lines.map((l) => l.text).join(" ")).toBe(name);
      for (const line of set.lines) {
        expect(line.stretch % STRETCH.step).toBe(0);
        const width = (measure(line.text, line.stretch) + (line.spacing + 0.02) * ([...line.text].length - 1)) * set.size;
        expect(width).toBeLessThanOrEqual(1000.5);
      }
    }
  });
  it("survives empty names, one letter, other scripts and a wall of words", () => {
    expect(setType("", box).lines).toEqual([]);
    expect(setType("A", box).size).toBeCloseTo(400 / LEADING);
    expect(Number.isFinite(setType("夏の服", box).size)).toBe(true);
    expect(setType(Array(30).fill("a").join(" "), box).lines.length).toBeGreaterThan(0);
  });
  it("keeps what the typeface can draw", () => {
    expect(printable("Señor Łukasz 🔥 night")).toBe("Señor Lukasz night");
    expect(titleOf("🔥🔥")).toBe("Today's fit");
  });
  it("gives a better score a wider number", () => {
    expect(scoreStretch(97)).toBeGreaterThan(scoreStretch(60));
    expect(scoreStretch(100)).toBeLessThanOrEqual(STRETCH.max);
  });
});

describe("plainWords", () => {
  it("says each word once and leaves out the obvious", () => {
    const [shirt, jeans] = SHOWCASE[0].pieces;
    expect(plainWords(jeans)).toBe("Black straight jeans");
    expect(plainWords({ ...shirt, fit: "regular", pattern: "solid" })).toBe("Rust shirt");
    expect(plainWords({ ...jeans, typeId: "denim-jacket", fit: "regular", color: { name: "Denim blue", hex: "#4c6d9c" } })).toBe("Blue denim jacket");
  });
});

describe("a piece only its owner's catalog can draw", () => {
  it("brings its drawing, so strangers see the same thing", () => {
    const cape = { typeId: "cape", pattern: "solid", color: { hex: "#c8322b" } };
    applyCatalogExtension({ categories: [], types: [], art: { cape: { viewBox: "0 0 10 20", body: '<path fill="var(--icon-fill)" d="M0 0h10v20z"/>' } } });
    const atHome = garmentSvg(lookOf(cape), { id: "a" });
    const drawing = ownDrawing(cape);
    expect(ownDrawing({ typeId: "t-shirt", fit: "boxy" })).toBeUndefined();

    clearCatalogExtension();
    expect(garmentSvg(lookOf(cape), { id: "a" })).not.toBe(atHome);
    expect(garmentSvg(lookOf({ ...cape, drawing }), { id: "a" })).toBe(atHome);
  });
});
