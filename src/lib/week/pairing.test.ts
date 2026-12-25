import { describe, expect, it } from "vitest";

import { pairKey } from "@/domain";

import type { Contender } from "./board";
import { dealPairs, pairsLeft } from "./pairing";

const entry = (id: string, wins = 0, duels = 0): Contender => ({ id, userId: `u-${id}`, wins, duels, createdAt: 0 });
const keys = (pairs: [Contender, Contender][]) => pairs.map(([a, b]) => pairKey(a.id, b.id));
const none = new Set<string>();

describe("dealPairs", () => {
  it("has nothing to deal with fewer than two entries", () => {
    expect(dealPairs([], { count: 3, taken: none, seed: "s" })).toEqual([]);
    expect(dealPairs([entry("a")], { count: 3, taken: none, seed: "s" })).toEqual([]);
  });

  it("deals every pair exactly once, then stops", () => {
    const pool = ["a", "b", "c", "d", "e"].map((id) => entry(id));
    const dealt = keys(dealPairs(pool, { count: 50, taken: none, seed: "4" }));
    expect(dealt).toHaveLength(10);
    expect(new Set(dealt).size).toBe(10);
  });

  it("never deals a pair that is taken", () => {
    const taken = new Set([pairKey("a", "b"), pairKey("c", "a")]);
    const pool = ["a", "b", "c"].map((id) => entry(id));
    expect(keys(dealPairs(pool, { count: 9, taken, seed: "s" }))).toEqual([pairKey("b", "c")]);
  });

  it("starts with whoever has been judged least", () => {
    const pool = [entry("old", 20, 40), entry("older", 21, 42), entry("new1"), entry("new2")];
    expect(keys(dealPairs(pool, { count: 1, taken: none, seed: "s" }))).toEqual([pairKey("new1", "new2")]);
  });

  it("prefers the closer rank among rivals that are equally due", () => {
    const pool = [entry("a", 9, 10), entry("top", 10, 11), entry("bottom", 0, 11)];
    for (let seed = 0; seed < 10; seed++) {
      expect(keys(dealPairs(pool, { count: 1, taken: none, seed: `${seed}` }))).toEqual([pairKey("a", "top")]);
    }
  });

  it("does not show the same fit twice in a row when it can help it", () => {
    const pool = ["a", "b", "c", "d", "e", "f"].map((id) => entry(id));
    const dealt = dealPairs(pool, { count: 6, taken: none, seed: "9" });
    for (let i = 1; i < dealt.length; i++) {
      const before = dealt[i - 1].map((e) => e.id);
      expect(dealt[i].some((e) => before.includes(e.id))).toBe(false);
    }
    expect(dealPairs(pool, { count: 1, taken: none, recent: ["a", "b"], seed: "s" })[0].some((e) => ["a", "b"].includes(e.id))).toBe(false);
  });
});

describe("dealing the same way twice", () => {
  const pool = ["a", "b", "c", "d", "e", "f", "g"].map((id, i) => entry(id, i % 3, 4 + (i % 2)));

  it("does not depend on when it is asked or how the board arrives", () => {
    const deal = (from: Contender[], seed: string) => dealPairs(from, { count: 6, taken: none, seed }).map((p) => p.map((e) => e.id));
    expect(deal(pool, "ada:W1")).toEqual(deal([...pool].reverse(), "ada:W1"));
    expect(deal(pool, "ada:W1")).not.toEqual(deal(pool, "ben:W1"));
  });

  it("puts fits on either side", () => {
    const lefts = Array.from({ length: 40 }, (_, i) => dealPairs([entry("a"), entry("b")], { count: 1, taken: none, seed: `${i}` })[0][0].id);
    expect(new Set(lefts).size).toBe(2);
  });
});

describe("pairsLeft", () => {
  it("counts only pairs that are still on the board", () => {
    const pool = ["a", "b", "c"].map((id) => ({ id }));
    expect(pairsLeft(pool, [])).toBe(3);
    expect(pairsLeft(pool, [pairKey("a", "b"), pairKey("a", "gone")])).toBe(2);
    expect(pairsLeft([], [])).toBe(0);
  });
});
