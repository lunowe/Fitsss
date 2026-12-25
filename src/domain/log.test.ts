import { describe, expect, it } from "vitest";

import { daysBetween } from "./days";
import type { OutfitSlots } from "./outfit";
import type { Block, Category } from "./types";
import {
  closetPalette,
  distinctFits,
  fitsByDay,
  logFacts,
  missingForFirstFit,
  monthGrid,
  mostWorn,
  restingPieces,
  shiftMonth,
  shortLabel,
  streakAfterToday,
  streakOf,
  wearsPerPiece,
  type WornFit,
} from "./log";

const block = (id: string, category: Category, extra: Partial<Block> = {}): Block => ({
  id,
  userId: "u",
  typeId: "t-shirt",
  category,
  color: { name: "White", hex: "#ffffff", family: "neutral" },
  pattern: "solid",
  effectiveWeight: "mid",
  quantity: 1,
  warmth: 2,
  formality: 2,
  seasons: ["spring"],
  label: id,
  createdAt: new Date("2026-01-01T12:00:00Z"),
  updatedAt: new Date("2026-01-01T12:00:00Z"),
  archivedAt: null,
  ...extra,
});

const fit = (day: string, slots: Partial<OutfitSlots>, id = day): WornFit => ({
  id,
  day,
  name: "Fit",
  slots: { footwear: "shoes", accessories: [], ...slots },
  lookId: null,
  occasion: null,
});

const toDay = (date: Date) => date.toISOString().slice(0, 10);

describe("days", () => {
  it("counts across months, years and daylight saving", () => {
    expect(daysBetween("2026-03-28", "2026-03-30")).toBe(2);
    expect(daysBetween("2026-12-31", "2027-01-01")).toBe(1);
    expect(daysBetween("2026-05-02", "2026-05-01")).toBe(-1);
  });

  it("shifts months over a year boundary", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });

  it("lays a month out Monday first", () => {
    // 1 December 2026 is a Tuesday.
    const weeks = monthGrid("2026-12");
    expect(weeks[0].slice(0, 2)).toEqual([null, "2026-12-01"]);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks.flat().filter(Boolean)).toHaveLength(31);
    expect(monthGrid("2028-02").flat().filter(Boolean)).toHaveLength(29);
  });
});

describe("streakOf", () => {
  it("is empty without a log", () => {
    expect(streakOf([], "2026-05-10")).toEqual({ current: 0, best: 0, wornToday: false });
  });

  it("stays alive while today is still open", () => {
    expect(streakOf(["2026-05-08", "2026-05-09"], "2026-05-10")).toEqual({ current: 2, best: 2, wornToday: false });
  });

  it("counts today once it is worn, and a day once however many fits it has", () => {
    const days = ["2026-05-10", "2026-05-09", "2026-05-10"];
    expect(streakOf(days, "2026-05-10")).toEqual({ current: 2, best: 2, wornToday: true });
  });

  it("breaks after a missed day but remembers the best run", () => {
    const days = ["2026-05-01", "2026-05-02", "2026-05-03", "2026-05-08"];
    expect(streakOf(days, "2026-05-10")).toEqual({ current: 0, best: 3, wornToday: false });
    expect(streakOf(days, "2026-05-09")).toMatchObject({ current: 1, best: 3 });
  });

  it("ignores days that have not happened here yet", () => {
    expect(streakOf(["2026-05-09", "2026-05-11"], "2026-05-10")).toEqual({ current: 1, best: 1, wornToday: false });
  });

  it("bumps by one, once a day", () => {
    const bumped = streakAfterToday({ current: 3, best: 3, wornToday: false });
    expect(bumped).toEqual({ current: 4, best: 4, wornToday: true });
    expect(streakAfterToday(bumped)).toEqual(bumped);
    expect(streakAfterToday({ current: 0, best: 9, wornToday: false })).toMatchObject({ current: 1, best: 9 });
  });
});

describe("fits", () => {
  it("knows the same pieces are the same fit", () => {
    const fits = [
      fit("2026-05-01", { top: "a", bottom: "b", accessories: ["x", "y"] }),
      fit("2026-05-02", { top: "a", bottom: "b", accessories: ["y", "x"] }),
      fit("2026-05-03", { top: "a", bottom: "c" }),
    ];
    expect(distinctFits(fits)).toBe(2);
  });

  it("groups by day and drops a double tap", () => {
    const days = fitsByDay([
      fit("2026-05-01", { top: "a" }, "1"),
      fit("2026-05-01", { top: "a" }, "2"),
      fit("2026-05-01", { top: "b" }, "3"),
    ]);
    expect(days.get("2026-05-01")?.map((f) => f.id)).toEqual(["1", "3"]);
  });
});

describe("pieces", () => {
  it("counts wears in days", () => {
    const wears = wearsPerPiece([
      fit("2026-05-01", { top: "a" }, "1"),
      fit("2026-05-01", { top: "b" }, "2"),
      fit("2026-05-03", { top: "a" }, "3"),
    ]);
    expect(wears.get("shoes")).toEqual({ days: 2, lastDay: "2026-05-03" });
    expect(wears.get("b")).toEqual({ days: 1, lastDay: "2026-05-01" });
  });

  it("finds the most worn piece still in the closet", () => {
    const wears = wearsPerPiece([
      fit("2026-05-01", { top: "a", bottom: "gone" }),
      fit("2026-05-02", { top: "a", bottom: "gone" }),
      fit("2026-05-03", { top: "b", bottom: "gone" }),
    ]);
    const blocks = [block("a", "top"), block("b", "top"), block("gone", "bottom", { archivedAt: new Date() })];
    expect(mostWorn(blocks, wears)).toMatchObject({ block: { id: "a" }, wear: { days: 2 } });
    expect(mostWorn(blocks, new Map())).toBeNull();
  });

  it("lists what has been resting, and gives new pieces time", () => {
    const blocks = [
      block("worn", "top"),
      block("stale", "top"),
      block("never", "top"),
      block("new", "top", { createdAt: new Date("2026-05-20T12:00:00Z") }),
      block("archived", "top", { archivedAt: new Date() }),
    ];
    const wears = wearsPerPiece([
      fit("2026-02-01", { top: "stale", footwear: "worn" }),
      fit("2026-06-01", { top: "worn", footwear: "worn" }),
    ]);
    const resting = restingPieces(blocks, wears, "2026-06-10", toDay);
    expect(resting.map((r) => [r.block.id, r.lastDay, r.idleDays])).toEqual([
      ["never", null, 160],
      ["stale", "2026-02-01", 129],
    ]);
  });

  it("starts resting on day 60 and claims nothing without a log", () => {
    const blocks = [block("a", "top")];
    const wears = wearsPerPiece([fit("2026-04-01", { top: "a", footwear: "a" })]);
    expect(restingPieces(blocks, wears, "2026-05-30", toDay)).toHaveLength(0);
    expect(restingPieces(blocks, wears, "2026-05-31", toDay)).toHaveLength(1);
    expect(restingPieces(blocks, new Map(), "2026-12-31", toDay)).toEqual([]);
  });
});

describe("closetPalette", () => {
  it("shares add up to the closet, by quantity, without archived pieces", () => {
    const black = { name: "Black", hex: "#111111", family: "neutral" as const };
    const palette = closetPalette([
      block("a", "top", { quantity: 3 }),
      block("b", "bottom", { color: black }),
      block("c", "bottom", { color: black, archivedAt: new Date() }),
    ]);
    expect(palette.map((c) => [c.name, c.pieces, c.share])).toEqual([
      ["White", 3, 0.75],
      ["Black", 1, 0.25],
    ]);
    expect(closetPalette([])).toEqual([]);
  });
});

describe("shortLabel", () => {
  it("does not say denim twice", () => {
    const denim = { name: "Denim blue", hex: "#4c6d9c", family: "blue" as const };
    expect(shortLabel({ typeId: "denim-jacket", color: denim })).toBe("denim jacket");
    expect(shortLabel({ typeId: "jeans", color: denim })).toBe("denim blue jeans");
  });
});

describe("logFacts", () => {
  const days = (n: number, slots: (i: number) => Partial<OutfitSlots>) =>
    Array.from({ length: n }, (_, i) => fit(`2026-05-${String(i + 1).padStart(2, "0")}`, slots(i)));

  it("says nothing about a handful of days", () => {
    expect(logFacts([block("a", "top")], days(4, () => ({ top: "a" })))).toEqual([]);
  });

  it("only names a workhorse that beats the rest combined", () => {
    const blocks = [block("shoes", "footwear", { typeId: "sneakers" }), block("s2", "footwear"), block("s3", "footwear")];
    const clear = logFacts(blocks, days(9, (i) => ({ footwear: i < 5 ? "shoes" : i < 7 ? "s2" : "s3" })));
    expect(clear.find((f) => f.id === "workhorse")).toMatchObject({
      figure: 5,
      text: "days in your white sneakers. That beats your other 2 pairs of shoes put together.",
    });
    const tied = logFacts(blocks, days(8, (i) => ({ footwear: i < 4 ? "shoes" : i < 6 ? "s2" : "s3" })));
    expect(tied.find((f) => f.id === "workhorse")).toBeUndefined();
  });

  it("counts a colour in days worn, not pieces", () => {
    const black = { name: "Black", hex: "#111111", family: "neutral" as const };
    const blocks = [block("t", "top", { color: black }), block("b", "bottom", { color: black }), block("shoes", "footwear")];
    const facts = logFacts(blocks, days(6, (i) => ({ top: "t", bottom: "b", footwear: i < 3 ? "shoes" : "other" })));
    expect(facts.find((f) => f.id === "color")).toMatchObject({ figure: 6, text: "of 6 logged days had black in them." });
  });

  it("reports repeats honestly", () => {
    const same = logFacts([], days(6, (i) => ({ top: i % 2 ? "a" : "b" })));
    expect(same.find((f) => f.id === "variety")).toMatchObject({ figure: 2, text: "different fits across 6 logged days." });
    const fresh = logFacts([], days(6, (i) => ({ top: `t${i}` })));
    expect(fresh.find((f) => f.id === "variety")).toMatchObject({ figure: 6, text: "days logged and never the same fit twice." });
  });
});

describe("missingForFirstFit", () => {
  it("asks for one thing at a time", () => {
    expect(missingForFirstFit([])).toBe("top");
    expect(missingForFirstFit([block("a", "top")])).toBe("bottom");
    expect(missingForFirstFit([block("a", "fullbody")])).toBe("footwear");
    expect(missingForFirstFit([block("a", "top"), block("b", "bottom"), block("c", "footwear")])).toBeNull();
  });
});
