import type { Block } from "@/domain";

import { BODY, OPEN_BY, drawingOf, figureOf, opensAtFront, worn, type Figure } from "./figure";
import { REELS, piecesOf, type Mix, type Rails, type ReelId } from "./pick";
import { Reel, isStill, spring, stepSpring, type Spring } from "./reel";

/**
 * Runs the reels and draws them. React renders which pieces exist; from there
 * on every frame is transforms written straight to the DOM, and nothing runs
 * once the clothes hang still.
 */

export interface CellInfo {
  key: string;
  index: number;
  /** A blurred extra for spins, never the piece that is worn. */
  pool: boolean;
}

export type Cells = Record<ReelId, CellInfo[]>;

export interface EngineEvents {
  /** A reel hit its piece. `left` reels are still spinning. */
  onLand: (reel: ReelId, left: number) => void;
  /** A thumb is moving pieces: this is what is in the middle now. */
  onPass: (mix: Mix) => void;
  /** Everything came to a stop on this fit. */
  onCommit: (mix: Mix) => void;
}

/** Distance between two neighbours: [sheet units, share of the stage], whichever is less. */
const PITCH: Record<ReelId, readonly [number, number]> = {
  jacket: [51, 0.6],
  upper: [51, 0.6],
  bottom: [44, 0.54],
  shoes: [49, 0.6],
};
/** Cells each reel spins past, in the order they stop. */
const SPIN_CELLS = [8, 13, 18, 23];
const AWAY = 96;

type Row = { y: Spring; delay: number };

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export class MixEngine {
  readonly reels: Record<ReelId, Reel>;
  jacketOn: boolean;
  held = new Set<ReelId>();
  reduced = false;

  private rows: Record<ReelId, Row>;
  private solo: Record<ReelId, Spring>;
  private scale = spring(1);
  private show = spring(1);
  private under = spring(1);
  /** Lifts the jacket out of the way while the piece beneath it is being picked. */
  private peek = spring(0);
  private figure: Figure;

  private width = 0;
  private height = 0;
  private u = 4;

  private stageEl: HTMLElement | null = null;
  private figureEl: HTMLElement | null = null;
  private rowEls = new Map<ReelId, HTMLElement>();
  private zoneEls = new Map<ReelId, HTMLElement>();
  private lockEls = new Map<ReelId, HTMLElement>();
  private cellEls: Record<ReelId, Map<string, HTMLElement>> = {
    jacket: new Map(),
    upper: new Map(),
    bottom: new Map(),
    shoes: new Map(),
  };

  private longest?: Block;
  private cells: Cells;
  private listeners = new Set<() => void>();
  private raf = 0;
  private last = 0;
  private entered = false;
  private drag: { reel: ReelId; x: number; from: number; t: number } | null = null;

  constructor(
    readonly rails: Rails,
    mix: Mix,
    private events: EngineEvents,
  ) {
    this.jacketOn = mix.jacketOn;
    this.reels = {
      jacket: new Reel(rails.jacket.length, mix.jacket),
      upper: new Reel(rails.upper.length, mix.upper),
      bottom: new Reel(rails.bottom.length, mix.bottom),
      shoes: new Reel(rails.shoes.length, mix.shoes),
    };
    this.longest = [...rails.bottom].sort((a, b) => worn(drawingOf(b)) - worn(drawingOf(a)))[0];
    const lone = (id: ReelId) => spring(rails[id].length < 2 ? 1 : 0);
    this.solo = { jacket: lone("jacket"), upper: lone("upper"), bottom: lone("bottom"), shoes: lone("shoes") };
    this.figure = this.measureFigure();
    const row = (y: number): Row => ({ y: spring(y), delay: 0 });
    this.rows = {
      jacket: row(this.jacketOn ? this.figure.jacket : -AWAY),
      upper: row(this.figure.upper),
      bottom: row(this.figure.bottom),
      shoes: row(this.figure.shoes),
    };
    this.show = spring(this.dressed ? 0 : 1);
    this.under = spring(this.figure.under);
    this.cells = this.listCells();
  }

  setEvents(events: EngineEvents) {
    this.events = events;
  }

  /* ---------------------------------------------------------------- */
  /* React side                                                        */
  /* ---------------------------------------------------------------- */

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  getCells = () => this.cells;

  setRow = (id: ReelId, el: HTMLElement | null) => void (el ? this.rowEls.set(id, el) : this.rowEls.delete(id));
  setZone = (id: ReelId, el: HTMLElement | null) => void (el ? this.zoneEls.set(id, el) : this.zoneEls.delete(id));
  setLock = (id: ReelId, el: HTMLElement | null) => void (el ? this.lockEls.set(id, el) : this.lockEls.delete(id));
  setCell = (id: ReelId, key: string, el: HTMLElement | null) =>
    void (el ? this.cellEls[id].set(key, el) : this.cellEls[id].delete(key));

  attach(stage: HTMLElement, figure: HTMLElement) {
    this.stageEl = stage;
    this.figureEl = figure;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotion = () => (this.reduced = motion.matches);
    onMotion();
    motion.addEventListener("change", onMotion);
    const observer = new ResizeObserver(() => this.resize());
    observer.observe(stage);
    this.resize();
    if (!this.entered) this.enter();
    figure.style.visibility = "visible";
    return () => {
      motion.removeEventListener("change", onMotion);
      observer.disconnect();
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    };
  }

  private resize() {
    if (!this.stageEl || !this.figureEl) return;
    this.width = this.stageEl.clientWidth;
    this.height = this.stageEl.clientHeight;
    this.u = Math.min(this.height / BODY, this.width / 62);
    this.figureEl.style.setProperty("--u", `${this.u}px`);
    this.arrange(true);
    this.paint();
    this.wake();
  }

  /** The clothes drop in, one after another. */
  private enter() {
    this.entered = true;
    if (this.reduced) return;
    (["shoes", "bottom", "upper", "jacket"] as const).forEach((id, i) => {
      if (id === "jacket" && !this.jacketOn) return;
      const row = this.rows[id];
      row.delay = 0.05 + i * 0.09;
      row.y.x = row.y.to - 150;
    });
    this.paint();
    this.wake();
  }

  /* ---------------------------------------------------------------- */
  /* What is worn                                                      */
  /* ---------------------------------------------------------------- */

  get mix(): Mix {
    return {
      jacket: this.reels.jacket.count ? this.reels.jacket.index : 0,
      upper: this.reels.upper.index,
      bottom: this.reels.bottom.count ? this.reels.bottom.index : 0,
      shoes: this.reels.shoes.index,
      jacketOn: this.jacketOn,
    };
  }

  private get dressed(): boolean {
    // Trousers keep rolling until the dress has actually landed.
    return !this.reels.upper.spinning && this.rails.upper[this.reels.upper.index].category === "fullbody";
  }

  get spinning(): boolean {
    return REELS.some((id) => this.reels[id].spinning);
  }

  /* ---------------------------------------------------------------- */
  /* Controls                                                          */
  /* ---------------------------------------------------------------- */

  /** Spins every reel that is not held onto `mix`, one stop after another. Returns how many move. */
  spin(mix: Mix): number {
    const order = REELS.filter(
      (id) =>
        !this.held.has(id) &&
        this.reels[id].count > 1 &&
        this.drag?.reel !== id &&
        (id !== "jacket" || this.jacketOn) &&
        // A dress leaves nothing to see on the trouser rail.
        (id !== "bottom" || !this.dressed || this.rails.upper[mix.upper].category !== "fullbody"),
    );
    if (!order.length) return 0;
    if (this.reduced) {
      for (const id of order) this.reels[id].jumpTo(mix[id]);
      this.arrange(true);
      this.refresh();
      this.events.onCommit(this.mix);
      return order.length;
    }
    order.forEach((id, i) => {
      // Neighbouring rails run against each other.
      this.reels[id].spinTo(mix[id], SPIN_CELLS[i], REELS.indexOf(id) % 2 ? 1 : -1);
    });
    this.arrange();
    this.refresh();
    this.wake();
    return order.length;
  }

  /** Rolls straight to a fit: undo, and adding a jacket. */
  goTo(mix: Mix) {
    if (mix.jacketOn !== this.jacketOn) this.setJacket(mix.jacketOn, mix.jacket);
    for (const id of REELS) {
      const reel = this.reels[id];
      if (!reel.count || (id === "jacket" && !mix.jacketOn)) continue;
      if (reel.index === mix[id] && !reel.spinning) continue;
      if (this.reduced) reel.jumpTo(mix[id]);
      else reel.glideTo(mix[id]);
    }
    this.arrange(this.reduced);
    this.refresh();
    this.wake();
  }

  setJacket(on: boolean, index = this.reels.jacket.index) {
    if (on && !this.jacketOn) this.reels.jacket.jumpTo(index);
    this.jacketOn = on;
    this.arrange(this.reduced);
    this.refresh();
    this.wake();
  }

  setHeld(held: ReadonlySet<ReelId>) {
    this.held = new Set(held);
    for (const id of REELS) this.solo[id].to = this.held.has(id) || this.rails[id].length < 2 ? 1 : 0;
    if (this.reduced) for (const id of REELS) this.solo[id].x = this.solo[id].to;
    this.wake();
  }

  /** Moves one reel by hand, from the keyboard or a tap on a neighbour. */
  nudge(id: ReelId, by: number) {
    const reel = this.reels[id];
    if (reel.count < 2 || this.held.has(id)) return this.shake(id);
    if (this.reduced) {
      reel.jumpTo(reel.indexAt(by));
      this.arrange(true);
      this.refresh();
      this.events.onCommit(this.mix);
      return;
    }
    if (reel.spinning) reel.grab();
    reel.settleOn((reel.mode === "spring" ? reel.target : Math.round(reel.pos)) + by);
    this.arrange();
    this.refresh();
    this.wake();
    this.events.onPass(this.mix);
  }

  /** A held piece says no. */
  shake(id: ReelId) {
    if (this.reduced) return;
    this.reels[id].swing.v += 130;
    this.wake();
  }

  /** A small jump, for a tap, a save, or a great score. */
  hop(ids: readonly ReelId[] = REELS, strength = 70) {
    if (this.reduced) return;
    for (const id of ids) {
      // Head to toe, with the jacket and what is under it moving as one.
      const turn = Math.max(0, REELS.indexOf(id) - 1);
      setTimeout(() => {
        this.rows[id].y.v -= strength;
        this.wake();
      }, ids.length > 1 ? turn * 60 : 0);
    }
  }

  grab(id: ReelId, x: number, t: number) {
    const reel = this.reels[id];
    reel.grab();
    this.drag = { reel: id, x, from: reel.pos, t };
    if (id === "upper" && this.jacketOn) this.peek.to = 1;
    this.refresh();
    this.wake();
  }

  move(x: number, t: number) {
    const { drag } = this;
    if (!drag) return;
    const reel = this.reels[drag.reel];
    const cells = -(x - drag.x) / (this.pitch(drag.reel) * this.scale.x);
    const stuck = reel.count < 2 || this.held.has(drag.reel);
    const pos = drag.from + (stuck ? Math.tanh(cells * 1.2) * 0.12 : cells);
    const dt = Math.max(0.004, (t - drag.t) / 1000);
    const was = Math.round(reel.pos);
    reel.vel = reel.vel * 0.5 + ((pos - reel.pos) / dt) * 0.5;
    reel.pos = pos;
    drag.t = t;
    if (Math.round(pos) !== was) {
      reel.mountAround(Math.round(pos), 2);
      this.arrange();
      this.refresh();
      if (!this.spinning) this.events.onPass(this.mix);
    }
    this.wake();
  }

  release(t: number) {
    const { drag } = this;
    if (!drag) return;
    this.drag = null;
    this.peek.to = 0;
    const reel = this.reels[drag.reel];
    if (t - drag.t > 80) reel.vel = 0;
    const flick = Math.max(-2.4, Math.min(2.4, reel.vel * 0.13));
    const stuck = reel.count < 2 || this.held.has(drag.reel);
    reel.settleOn(stuck ? Math.round(drag.from) : Math.round(reel.pos + flick));
    if (this.reduced) {
      reel.pos = reel.target;
      reel.vel = 0;
    }
    this.arrange();
    this.refresh();
    if (!this.spinning) this.events.onPass(this.mix);
    this.wake();
  }

  /* ---------------------------------------------------------------- */
  /* Layout                                                            */
  /* ---------------------------------------------------------------- */

  /** Pixels between two pieces on a rail. Zoomed-in fits keep their neighbours in the picture. */
  private pitch(id: ReelId) {
    return Math.min(this.u * PITCH[id][0], this.width * PITCH[id][1]) / Math.max(1, this.scale.x) ** 0.6;
  }

  private measureFigure(): Figure {
    const { jacket, upper, bottom, shoes } = piecesOf(this.rails, this.mix);
    const rolling = (id: ReelId) => this.reels[id].spinning;
    if (!rolling("bottom") && !rolling("upper")) return figureOf({ jacket, upper, bottom, shoes });
    // Rolling trousers get room for their longest leg; what they turn out to be stays a surprise.
    const tops = this.rails.upper.filter((b) => b.category !== "fullbody");
    return figureOf({
      jacket,
      upper: rolling("upper") && upper.category === "fullbody" && tops.length ? tops[0] : upper,
      bottom: rolling("bottom") ? this.longest : bottom ?? (rolling("upper") ? this.rails.bottom[this.reels.bottom.index] : undefined),
      shoes,
    });
  }

  /** Re-stacks the body for the pieces that are worn now. */
  private arrange(snap = false) {
    const figure = (this.figure = this.measureFigure());
    this.scale.to = Math.min(1.16, this.height / this.u / figure.height, (this.width * 0.92) / this.u / figure.width);
    const air = (this.height / this.u / this.scale.to - figure.height) / 2;
    this.rows.jacket.y.to = this.jacketOn ? figure.jacket + air : -AWAY;
    this.rows.upper.y.to = figure.upper + air;
    this.rows.bottom.y.to = figure.bottom + air;
    this.rows.shoes.y.to = figure.shoes + air;
    this.show.to = this.dressed ? 0 : 1;
    this.under.to = figure.under;
    if (snap) {
      for (const s of [this.scale, this.show, this.under, ...REELS.map((id) => this.rows[id].y)]) {
        s.x = s.to;
        s.v = 0;
      }
    }
    this.placeControls(figure, air);
  }

  /** Touch zones and locks follow the figure, on layout changes only. */
  private placeControls(figure: Figure, air: number) {
    const px = this.scale.to * this.u;
    const waist = this.dressed ? figure.height - 12 : figure.bottom + 4;
    const shoes = figure.height - 14;
    const split = this.jacketOn ? waist * 0.5 : 0;
    const bands: Record<ReelId, [number, number]> = {
      jacket: [0, split],
      upper: [split, waist],
      bottom: [waist, shoes],
      shoes: [shoes, figure.height],
    };
    for (const id of REELS) {
      const [from, to] = bands[id];
      const first = id === (this.jacketOn ? "jacket" : "upper");
      const top = first ? 0 : (from + air) * px;
      const end = id === "shoes" ? this.height : (to + air) * px;
      const zone = this.zoneEls.get(id);
      if (zone) {
        zone.style.top = `${top}px`;
        zone.style.height = `${Math.max(0, end - top)}px`;
      }
      const lock = this.lockEls.get(id);
      if (lock) lock.style.transform = `translate3d(0, ${(((from + to) / 2 + air) * px).toFixed(1)}px, 0)`;
    }
  }

  /* ---------------------------------------------------------------- */
  /* Cells                                                             */
  /* ---------------------------------------------------------------- */

  private listCells(): Cells {
    const list = (id: ReelId): CellInfo[] => {
      const reel = this.reels[id];
      if (!reel.count) return [];
      if (id === "jacket" && !this.jacketOn && this.rows.jacket.y.x < -AWAY + 6) return [];
      return [
        ...[...reel.mounted].map(([v, index]) => ({ key: `v${v}`, index, pool: false })),
        ...reel.pool.map((index, i) => ({ key: `p${i}`, index, pool: true })),
      ];
    };
    return { jacket: list("jacket"), upper: list("upper"), bottom: list("bottom"), shoes: list("shoes") };
  }

  /** Tells React which pieces to have ready. */
  private refresh() {
    const next = this.listCells();
    const same = REELS.every(
      (id) =>
        next[id].length === this.cells[id].length &&
        next[id].every((c, i) => c.key === this.cells[id][i].key && c.index === this.cells[id][i].index),
    );
    if (same) return;
    this.cells = next;
    for (const listener of this.listeners) listener();
  }

  /* ---------------------------------------------------------------- */
  /* Frames                                                            */
  /* ---------------------------------------------------------------- */

  private wake() {
    if (this.raf || !this.stageEl) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (now: number) => {
    // A background tab comes back with a huge gap; pretend it was one frame.
    let left = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const landed: ReelId[] = [];
    while (left > 0) {
      const dt = Math.min(1 / 240, left);
      left -= dt;
      this.step(dt, landed);
    }
    this.paint();
    this.raf = 0;
    if (landed.length) this.onLanded(landed);
    if (this.idle) this.settle();
    else {
      this.raf = requestAnimationFrame(this.frame);
    }
  };

  private step(dt: number, landed: ReelId[]) {
    for (const id of REELS) {
      const reel = this.reels[id];
      const heavy = reel.spinning;
      if (reel.count && reel.step(dt)) {
        landed.push(id);
        // The thump of a reel hitting its stop, felt by the whole body.
        if (heavy) for (const row of REELS) this.rows[row].y.v += row === id ? 78 : 22;
      }
      const row = this.rows[id];
      if (row.delay > 0) row.delay -= dt;
      else stepSpring(row.y, 17, 0.58, dt);
      stepSpring(this.solo[id], 20, 0.8, dt);
    }
    stepSpring(this.scale, 14, 0.85, dt);
    stepSpring(this.show, 17, 0.75, dt);
    stepSpring(this.under, 16, 0.8, dt);
    stepSpring(this.peek, 16, 0.75, dt);
  }

  private onLanded(ids: ReelId[]) {
    this.arrange();
    const left = REELS.filter((id) => this.reels[id].spinning).length;
    for (const id of ids) this.events.onLand(id, left);
    if (!left && !this.drag) this.events.onCommit(this.mix);
  }

  private get idle(): boolean {
    return (
      !this.drag &&
      REELS.every((id) => (!this.reels[id].count || this.reels[id].still) && isStill(this.rows[id].y, 0.02) && isStill(this.solo[id])) &&
      [this.scale, this.show, this.under, this.peek].every((s) => isStill(s))
    );
  }

  /** Everything hangs still: drop the pieces nobody can see. */
  private settle() {
    for (const id of REELS) if (this.reels[id].count) this.reels[id].mountAround(this.reels[id].target);
    this.refresh();
  }

  /** Writes the current state to the DOM. Transforms only. */
  paint = () => {
    if (!this.figureEl || !this.width) return;
    this.figureEl.style.transform = `scale(${this.scale.x.toFixed(4)})`;
    const lift = this.peek.x * 30;
    for (const id of REELS) {
      const y = (this.rows[id].y.x - (id === "jacket" ? lift : 0)) * this.u;
      const row = this.rowEls.get(id);
      if (row) row.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
      this.paintReel(id);
    }
  };

  private paintReel(id: ReelId) {
    const reel = this.reels[id];
    const els = this.cellEls[id];
    if (!reel.count || !els.size) return;
    const { pos } = reel;
    const pitch = this.pitch(id);
    const lo = Math.ceil(pos - 2.5);
    const hi = Math.floor(pos + 2.5);
    const shown = new Set<string>();
    const fade = id === "bottom" ? clamp01(this.show.x) : 1;
    for (let v = lo; v <= hi; v++) {
      let key = `v${v}`;
      if (!els.has(key) && reel.pool.length) key = `p${reel.poolSlot(v)}`;
      const el = els.get(key);
      if (!el || shown.has(key)) continue;
      const d = v - pos;
      const near = Math.min(1, Math.abs(d));
      const far = Math.max(0, Math.abs(d) - 1);
      let s = (1 - 0.24 * near - 0.2 * far) * fade * (1 - clamp01(this.solo[id].x) * Math.min(1, near * 1.6));
      if (id === "upper") {
        s *= this.under.x;
        // A dress waits small beside the tees and grows as it arrives.
        if (this.rails.upper[reel.indexAt(v)]?.category === "fullbody") s *= 1 - 0.42 * near;
      }
      if (s < 0.03) continue;
      shown.add(key);
      const turn = id === "shoes" ? reel.swing.x * 0.35 : reel.swing.x;
      const hop = id === "shoes" ? -Math.abs(reel.swing.x) * 0.12 * this.u : 0;
      el.style.transform = `translate3d(${(d * pitch).toFixed(2)}px, ${hop.toFixed(2)}px, 0) rotate(${turn.toFixed(2)}deg) scale(${s.toFixed(4)})`;
      if (id === "jacket" && el.childElementCount === 2 && opensAtFront(this.rails.jacket[reel.indexAt(v)])) {
        const open = (1 - Math.min(1, near * 1.3)) * OPEN_BY * this.u * (1 + this.peek.x * 0.6);
        const flare = Math.min(1, open / (OPEN_BY * this.u)) * 1.6;
        (el.firstElementChild as HTMLElement).style.transform = `translate3d(${(-open).toFixed(2)}px, 0, 0) rotate(${flare.toFixed(2)}deg)`;
        (el.lastElementChild as HTMLElement).style.transform = `translate3d(${open.toFixed(2)}px, 0, 0) rotate(${(-flare).toFixed(2)}deg)`;
      }
    }
    for (const [key, el] of els) {
      const parked = el.dataset.parked === "1";
      if (shown.has(key) === !parked) continue;
      if (parked) delete el.dataset.parked;
      else {
        el.dataset.parked = "1";
        el.style.transform = "translate3d(-300vw, 0, 0)";
      }
    }
  }
}

