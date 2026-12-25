import { describe, expect, it } from "vitest";

import { MIN_DUELS } from "@/domain";

import { isHidden, rankBoard, rankOf, type Contender } from "./board";

const entry = (id: string, wins: number, duels: number, createdAt = 0): Contender => ({ id, userId: `u-${id}`, wins, duels, createdAt });

describe("rankBoard", () => {
  it("leaves out entries without enough duels", () => {
    const board = rankBoard([entry("a", MIN_DUELS - 1, MIN_DUELS - 1), entry("b", 0, MIN_DUELS)]);
    expect(board.map((e) => e.id)).toEqual(["b"]);
    expect(rankOf(board, "a")).toBeNull();
    expect(rankOf(board, "b")).toBe(1);
  });

  it("puts a proven record above a short lucky one", () => {
    expect(rankBoard([entry("lucky", 5, 5), entry("proven", 45, 50)])[0].id).toBe("proven");
  });

  it("breaks ties by who was in first, whatever order they arrive in", () => {
    const [late, early, twin] = [entry("a", 4, 8, 200), entry("b", 4, 8, 100), entry("c", 4, 8, 100)];
    expect(rankBoard([late, twin, early]).map((e) => e.id)).toEqual(["b", "c", "a"]);
    expect(rankBoard([early, late, twin]).map((e) => e.id)).toEqual(["b", "c", "a"]);
  });
});

describe("isHidden", () => {
  it("takes three reports", () => {
    expect(isHidden({ reports: 2, duels: 0 })).toBe(false);
    expect(isHidden({ reports: 3, duels: 0 })).toBe(true);
  });

  it("takes a tenth of the duels as well", () => {
    expect(isHidden({ reports: 3, duels: 30 })).toBe(true);
    expect(isHidden({ reports: 3, duels: 31 })).toBe(false);
    expect(isHidden({ reports: 20, duels: 200 })).toBe(true);
  });
});
