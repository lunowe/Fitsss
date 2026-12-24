import { describe, expect, it } from "vitest";

import { POOL, Reel } from "./reel";

/** Runs a reel until it hangs still; returns when it first arrived and how far it overshot. */
function run(reel: Reel, from = reel.pos) {
  const dir = Math.sign(reel.target - from) || 1;
  let arrived = 0;
  let over = 0;
  let arrivals = 0;
  for (let i = 1; i < 240 * 8; i++) {
    if (reel.step(1 / 240)) {
      arrivals++;
      arrived = i / 240;
    }
    over = Math.max(over, (reel.pos - reel.target) * dir);
    if (reel.still) return { arrived, arrivals, over, still: i / 240 };
  }
  throw new Error("never came to rest");
}

describe("Reel", () => {
  it.each([
    [1, 7],
    [2, 1],
    [5, 3],
    [200, 143],
  ])("spins a rail of %i onto the piece it was told to", (count, index) => {
    const reel = new Reel(count, 0);
    reel.spinTo(index % count, 8, 1);
    const { arrivals } = run(reel);
    expect(arrivals).toBe(1);
    expect(reel.index).toBe(index % count);
    expect(reel.passing).toBe(index % count);
    expect(reel.pos).toBe(8);
  });

  it("lands fast and heavy: one clear overshoot, then quiet", () => {
    const reel = new Reel(20, 4);
    reel.spinTo(11, 8, 1);
    const { arrived, over, still } = run(reel);
    expect(arrived).toBeGreaterThan(0.4);
    expect(arrived).toBeLessThan(0.75);
    expect(over).toBeGreaterThan(0.05);
    expect(over).toBeLessThan(0.3);
    expect(still - arrived).toBeLessThan(1.6);
  });

  it("stops later the further it has to go", () => {
    const times = [8, 13, 18, 23].map((cells) => {
      const reel = new Reel(20, 0);
      reel.spinTo(3, cells, -1);
      return run(reel).arrived;
    });
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(times[3]).toBeLessThan(1.8);
  });

  it("can be sent somewhere else mid-spin", () => {
    const reel = new Reel(12, 0);
    reel.spinTo(5, 8, 1);
    for (let i = 0; i < 70; i++) reel.step(1 / 240);
    const at = reel.pos;
    reel.spinTo(9, 8, 1);
    expect(reel.pos).toBe(at);
    expect(run(reel, at).arrivals).toBe(1);
    expect(reel.index).toBe(9);
  });

  it("keeps the piece under the thumb when caught mid-spin", () => {
    const reel = new Reel(40, 0);
    reel.spinTo(33, 18, 1);
    for (let i = 0; i < 120; i++) reel.step(1 / 240);
    const v = Math.round(reel.pos);
    const passing = reel.mounted.get(v) ?? reel.pool[reel.poolSlot(v)];
    reel.grab();
    expect(reel.index).toBe(passing);
    expect(reel.spinning).toBe(false);
    reel.settleOn(v);
    run(reel);
    expect(reel.index).toBe(passing);
  });

  it("glides to a neighbour directly and to a far piece in a few steps", () => {
    const reel = new Reel(30, 0);
    reel.glideTo(29);
    expect(reel.target).toBe(-1);
    run(reel);
    reel.glideTo(14);
    expect(Math.abs(reel.target - reel.pos)).toBe(3);
    run(reel);
    expect(reel.index).toBe(14);
  });

  it("never holds more than a handful of pieces, however big the closet", () => {
    const reel = new Reel(500, 0);
    reel.spinTo(321, 23, 1);
    expect(reel.mounted.size + reel.pool.length).toBeLessThanOrEqual(8 + POOL);
  });
});
