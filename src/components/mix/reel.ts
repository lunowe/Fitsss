/**
 * The physics of one reel, with no DOM in it.
 *
 * A reel is an endless rail of pieces. `pos` says which one hangs in the
 * middle (2.5 is halfway between the second and the third) and everything the
 * thumb or the shuffle button does ends in a spring onto a whole number.
 */

export type ReelMode = "rest" | "drag" | "spin" | "spring";

export interface Spring {
  x: number;
  v: number;
  to: number;
}

export const spring = (x: number): Spring => ({ x, v: 0, to: x });

/** One step of a damped spring. `w` is its speed, `z` how much it bounces (1 is not at all). */
export function stepSpring(s: Spring, w: number, z: number, dt: number) {
  s.v += (-w * w * (s.x - s.to) - 2 * z * w * s.v) * dt;
  s.x += s.v * dt;
}

export const isStill = (s: Spring, eps = 0.002) => Math.abs(s.x - s.to) < eps && Math.abs(s.v) < eps * 10;

/** Cells per second at full spin. */
export const SPIN_SPEED = 16;
/** Seconds of leaning back before the spin takes off. */
const WINDUP = 0.07;
/** Distance to the target at which the spring takes over. */
const CATCH = 0.95;
/** How many pieces blur past, over and over, while a reel spins. */
export const POOL = 5;

const mod = (n: number, m: number) => ((n % m) + m) % m;

export class Reel {
  pos = 0;
  vel = 0;
  mode: ReelMode = "rest";
  target = 0;
  /** Clothes hang from the rail, so they lag behind it and keep swinging. Degrees. */
  swing = spring(0);
  /** Cells that show a definite piece. Any other cell shows one out of the pool. */
  mounted = new Map<number, number>();
  /** True until a spinning reel first reaches its piece. */
  spinning = false;
  readonly pool: number[];

  private anchor: { v: number; index: number };
  private dir: 1 | -1 = 1;
  private clock = 0;
  private landed = true;
  private heavy = false;

  constructor(
    readonly count: number,
    start = 0,
  ) {
    this.anchor = { v: 0, index: start };
    this.pool = Array.from({ length: count > 1 ? POOL : 0 }, (_, i) => Math.floor((i * count) / POOL) % count);
    this.mountAround(0);
  }

  /** The piece a cell shows. */
  indexAt(v: number): number {
    return this.mounted.get(v) ?? mod(this.anchor.index + v - this.anchor.v, this.count);
  }

  /** The piece this reel shows, or is about to. */
  get index(): number {
    return this.indexAt(this.mode === "drag" ? Math.round(this.pos) : this.target);
  }

  /** The piece in the middle right now. */
  get passing(): number {
    return this.indexAt(Math.round(this.pos));
  }

  poolSlot(v: number): number {
    return mod(v, POOL);
  }

  /** Keeps the middle piece and its neighbours, forgets the rest. */
  mountAround(center: number, radius = 2) {
    const next = new Map<number, number>();
    for (let v = center - radius; v <= center + radius; v++) next.set(v, this.indexAt(v));
    this.mounted = this.count > 1 ? next : new Map([[center, this.indexAt(center)]]);
  }

  /** Spins past `cells` pieces and lands on `index`. Works mid-spin too. */
  spinTo(index: number, cells: number, dir: 1 | -1) {
    this.leaveFor(index, cells, dir);
    this.heavy = true;
    this.mode = "spin";
    // Already moving that way? Then there is nothing to wind up for.
    this.clock = this.vel * dir > 2 ? WINDUP : 0;
    this.spinning = true;
  }

  /** Rolls to a piece the short way round. */
  glideTo(index: number) {
    const from = Math.round(this.pos);
    const forward = mod(index - this.indexAt(from), this.count);
    const step = forward > this.count / 2 ? forward - this.count : forward;
    if (!this.spinning && Math.abs(step) <= 2) this.settleOn(from + step);
    else {
      this.leaveFor(index, 3, step < 0 ? -1 : 1);
      this.mode = "spring";
      this.heavy = false;
      this.spinning = false;
    }
  }

  /** Springs onto a cell that is close by. */
  settleOn(v: number) {
    const lo = Math.min(v, Math.round(this.pos)) - 2;
    const hi = Math.max(v, Math.round(this.pos)) + 2;
    this.mountAround((lo + hi) / 2, (hi - lo) / 2);
    this.target = v;
    this.mode = "spring";
    this.landed = false;
    this.heavy = false;
    this.spinning = false;
  }

  /** Puts a piece in the middle with no motion at all. */
  jumpTo(index: number) {
    this.anchor = { v: 0, index };
    this.mounted = new Map();
    this.pos = this.target = 0;
    this.vel = 0;
    this.swing = spring(0);
    this.mode = "rest";
    this.landed = true;
    this.spinning = false;
    this.mountAround(0);
  }

  grab() {
    if (this.mode === "spin" || this.spinning) {
      // Caught mid-spin: whatever is under the thumb becomes real.
      const v = Math.round(this.pos);
      const index = this.mounted.get(v) ?? this.pool[this.poolSlot(v)] ?? this.indexAt(v);
      this.anchor = { v, index };
      this.mounted = new Map();
      this.mountAround(v);
    }
    this.mode = "drag";
    this.landed = true;
    this.spinning = false;
    this.vel = 0;
  }

  /** Advances the reel. Returns true on the step where it reaches its piece. */
  step(dt: number): boolean {
    let arrived = false;
    if (this.mode === "spin") {
      this.clock += dt;
      const cruise = this.clock < WINDUP ? -4 : SPIN_SPEED;
      this.vel += (this.dir * cruise - this.vel) * (1 - Math.exp(-dt * 26));
      this.pos += this.vel * dt;
      if ((this.target - this.pos) * this.dir <= CATCH) this.mode = "spring";
    } else if (this.mode === "spring") {
      const before = this.pos - this.target;
      const s = { x: this.pos, v: this.vel, to: this.target };
      // A spin lands heavy; a swipe just finds its place.
      if (this.heavy) stepSpring(s, 19, 0.56, dt);
      else stepSpring(s, 15, 0.78, dt);
      this.pos = s.x;
      this.vel = s.v;
      const after = this.pos - this.target;
      if (!this.landed && (before * after <= 0 || Math.abs(after) < 0.01)) {
        this.landed = true;
        this.spinning = false;
        arrived = true;
      }
      if (this.landed && isStill(s)) {
        this.pos = this.target;
        this.vel = 0;
        this.mode = "rest";
      }
    }
    this.swing.to = Math.max(-11, Math.min(11, -this.vel * 1.1));
    stepSpring(this.swing, 15, 0.3, dt);
    return arrived;
  }

  get still(): boolean {
    return this.mode === "rest" && isStill(this.swing, 0.03);
  }

  private leaveFor(index: number, cells: number, dir: 1 | -1) {
    const near = new Map([...this.mounted].filter(([v]) => Math.abs(v - this.pos) < 2.6));
    this.dir = dir;
    this.target = Math.round(this.pos) + dir * cells;
    this.anchor = { v: this.target, index };
    this.mounted = new Map();
    for (let v = this.target - 1; v <= this.target + 1; v++) near.set(v, this.indexAt(v));
    this.mounted = near;
    this.landed = false;
  }
}
