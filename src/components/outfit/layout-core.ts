import type { ArtOverride, Category } from "@/domain";

/**
 * Where each piece goes in a fit. Pure numbers on a 100 × 125 sheet, so the
 * app, the share images and the films all compose the same picture.
 *
 * The outfit reads as if someone were wearing it: the outermost upper piece,
 * the bottom tucked under its hem, shoes underneath. Everything worn beneath
 * steps out to the right, and accessories fill the gaps.
 */
export const SHEET = { width: 100, height: 125 } as const;

export interface LayoutPiece {
  typeId: string;
  category: Category;
  variant?: string | null;
  fit?: string | null;
  drawing?: ArtOverride | null;
}

export interface Placed<T> {
  piece: T;
  /** Stable key: category, or category plus index for accessories and the second shoe. */
  key: string;
  /** Box in sheet units. */
  x: number;
  y: number;
  w: number;
  h: number;
  rotate: number;
  z: number;
}

/** What the layout needs to know about a drawing. */
export interface Shape {
  /** Width divided by height. */
  aspect: number;
  /** Height in the garment kit's design units, when the drawing has them. */
  units?: number;
}

/**
 * Sheet units per design unit. Garments are drawn on one scale, so a maxi comes
 * out longer than a mini and an oversized tee bigger than a fitted one.
 */
const SCALE = 0.27;
/** Height of a drawing that is not on that scale: the user's own artwork. */
const DEFAULT_HEIGHT: Record<Category, number> = {
  top: 43,
  layer: 47,
  outerwear: 50,
  bottom: 62,
  fullbody: 80,
  footwear: 13,
  accessory: 15,
};
/** Widest an upper piece may get before it is scaled back. */
const MAX_WIDTH = 64;

/** Accessories have wildly different shapes, so each gets its own longest side. */
const ACCESSORY_SIZE: Record<string, number> = { bag: 28, tote: 28, scarf: 28, belt: 24, watch: 17, sunglasses: 22, cap: 27, beanie: 21 };

function sizeOf(piece: LayoutPiece, { aspect, units }: Shape, scale: number): { w: number; h: number } {
  if (piece.category === "accessory") {
    const side = (ACCESSORY_SIZE[piece.typeId] ?? 17) * scale;
    return aspect >= 1 ? { w: side, h: side / aspect } : { w: side * aspect, h: side };
  }
  if (piece.category === "footwear") {
    const w = 30 * scale;
    return { w, h: w / aspect };
  }
  let h = (units ? units * SCALE : DEFAULT_HEIGHT[piece.category]) * scale;
  let w = h * aspect;
  const max = MAX_WIDTH * scale;
  if (w > max) {
    w = max;
    h = w / aspect;
  }
  return { w, h };
}

/**
 * Takes the drawings' shapes as a function, so a page that ships the art
 * as a sprite can compose without bundling every drawing. In the app, use
 * `layoutFit` from ./layout.
 */
export function layoutFitWith<T extends LayoutPiece>(pieces: readonly T[], shapeOf: (piece: T) => Shape): Placed<T>[] {
  const measure = (piece: T, scale = 1) => sizeOf(piece, shapeOf(piece), scale);
  const of = (c: Category) => pieces.find((p) => p.category === c);
  const outer = of("outerwear");
  const layer = of("layer");
  const top = of("top");
  const full = of("fullbody");
  const bottom = full ? undefined : of("bottom");
  const shoes = of("footwear");
  const extras = pieces.filter((p) => p.category === "accessory").slice(0, 3);

  const uppers = [outer, layer, full ? undefined : top].filter((p): p is T => Boolean(p));
  // A dress is the outfit; anything over it steps aside.
  const lead = full ?? uppers[0];
  const aside = full ? uppers : uppers.slice(1);

  const out: Placed<T>[] = [];
  const put = (piece: T, key: string, cx: number, y: number, z: number, rotate = 0, scale = 1) => {
    const { w, h } = measure(piece, scale);
    out.push({ piece, key, x: cx - w / 2, y, w, h, rotate, z });
    return { w, h, bottom: y + h };
  };

  const busy = aside.length > 0 || extras.length > 0;
  const cx = aside.length ? 34 : busy ? 42 : 50;

  /* Main column, measured first so it can be centred on the sheet. */
  const leadSize = lead ? measure(lead) : { w: 0, h: 0 };
  const bottomSize = bottom ? measure(bottom) : { w: 0, h: 0 };
  const shoeSize = shoes ? measure(shoes) : { w: 0, h: 0 };
  const tuck = lead && bottom ? 6 : 0;
  const gap = shoes ? 2.4 : 0;
  const total = leadSize.h + bottomSize.h - tuck + gap + shoeSize.h;
  const k = Math.min(1, 117 / total);
  let y = (SHEET.height - total * k) / 2;

  if (lead) {
    put(lead, lead.category, cx, y, 30, 0, k);
    y += leadSize.h * k - tuck * k;
  }
  if (bottom) {
    put(bottom, "bottom", cx, y, 20, 0, k);
    y += bottomSize.h * k;
  }
  if (shoes) {
    const w = shoeSize.w * k;
    // A pair: the far shoe sits up and behind.
    put(shoes, "footwear-2", cx + w * 0.38, y + gap * k - 2.6, 24, 0, k * 0.94);
    put(shoes, "footwear", cx - w * 0.22, y + gap * k, 25, 0, k);
  }

  /* What is worn underneath, stepping out to the right. */
  const rail = 77;
  let ry = lead ? out[0].y + 3 : 8;
  aside.forEach((piece, i) => {
    const scale = aside.length > 1 ? 0.76 : 0.84;
    // Wide cuts move in rather than run off the sheet.
    const at = Math.min(rail - i * 1.5, SHEET.width - 2 - measure(piece, scale).w / 2);
    const { bottom: end } = put(piece, piece.category, at, ry, 12 - i, i % 2 ? -4 : 4, scale);
    ry = end + (aside.length > 1 ? 1 : 4);
  });

  /* Accessories below that, or beside the column when there is nothing there. */
  const floor = shoes ? SHEET.height - 8 : SHEET.height - 6;
  let ay = aside.length ? ry + 2 : extras.length > 1 ? 22 : 30;
  const tilt = [-8, 7, -5];
  extras.forEach((piece, i) => {
    const { h } = measure(piece);
    const at = Math.min(ay, floor - h);
    put(piece, `accessory-${i}`, aside.length ? 77 + (i % 2 ? 6 : -1) : 80, at, 40 + i, tilt[i]);
    ay = at + h + 5;
  });

  return out.sort((a, b) => a.z - b.z);
}
