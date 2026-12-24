import { layoutFit } from "@/components/outfit/layout";
import { artForType } from "@/components/silhouettes/mapping";
import type { Block } from "@/domain";

/**
 * Where each piece sits on the body, in sheet units (the same ones `layoutFit`
 * uses, so clothes keep their relative sizes across the app). Pure numbers.
 */

/** Height the stage is measured in: a tee, full-length trousers and shoes. */
export const BODY = 119;

export interface Drawing {
  /** Box of the drawing. */
  w: number;
  h: number;
  /** Empty space inside the box above and below the garment. */
  top: number;
  bottom: number;
  /** One part, or two for a pair of shoes. */
  parts: { x: number; y: number; w: number; h: number }[];
}

/**
 * The hand-drawn glyphs float in a square, so they are sized by the garment
 * inside it: [drawn height, share of air above, share of air below].
 */
const GLYPH: Record<string, readonly [number, number, number]> = {
  skirt: [44, 0.184, 0.112],
  dress: [76, 0.18, 0.07],
  jumpsuit: [90, 0.18, 0.09],
};

export function drawingOf(block: Block): Drawing {
  const placed = layoutFit([block]);
  const glyph = artForType(block.typeId, block.variant) ? undefined : GLYPH[block.typeId];
  if (glyph && placed.length === 1) {
    const [drawn, above, below] = glyph;
    const h = drawn / (1 - above - below) / (block.fit === "mini" ? 1.25 : block.fit === "maxi" ? 0.85 : 1);
    const w = h * (placed[0].w / placed[0].h);
    return { w, h, top: h * above, bottom: h * below, parts: [{ x: 0, y: 0, w, h }] };
  }
  const x0 = Math.min(...placed.map((p) => p.x));
  const y0 = Math.min(...placed.map((p) => p.y));
  const w = Math.max(...placed.map((p) => p.x + p.w)) - x0;
  const h = Math.max(...placed.map((p) => p.y + p.h)) - y0;
  return {
    w,
    h,
    top: 0,
    bottom: block.typeId === "sandals" ? h * 0.22 : 0,
    parts: placed.map((p) => ({ x: p.x - x0, y: p.y - y0, w: p.w, h: p.h })),
  };
}

/** Height of the garment itself. */
export const worn = (d: Drawing) => d.h - d.top - d.bottom;

/** How far each half of an open jacket moves out. */
export const OPEN_BY = 8;

/** Layers that go on over the head. Everything else hangs open at the front. */
const PULLOVERS = new Set(["crewneck-sweater", "hoodie", "sweatshirt", "turtleneck", "quarter-zip"]);

export const opensAtFront = (block: Block) => !PULLOVERS.has(block.typeId);

export interface Figure {
  /** Top edge of each row; the ground line for the shoes. */
  jacket: number;
  upper: number;
  bottom: number;
  shoes: number;
  height: number;
  /** The widest thing in the middle, so nothing worn gets cut off. */
  width: number;
  /** The piece worn under a jacket gives up a little width. */
  under: number;
}

/** Stacks one outfit as if somebody were wearing it. */
export function figureOf(fit: { upper: Block; bottom?: Block; shoes: Block; jacket?: Block }): Figure {
  const upper = drawingOf(fit.upper);
  const shoes = drawingOf(fit.shoes);
  const over = fit.jacket && !opensAtFront(fit.jacket);
  const under = over ? Math.min(0.8, 37 / upper.w) : fit.jacket ? 0.9 : 1;
  const upperH = worn(upper) * under;
  // Sleeves hang lower than the hem.
  const pullover = over ? worn(drawingOf(fit.jacket!)) * 0.91 : 0;
  // Under a pullover the hem of the shirt still shows.
  const upperY = pullover && fit.bottom ? Math.max(0, pullover + 3.5 - upperH) : 0;

  let ground: number;
  let waist = upperY + upperH;
  if (fit.bottom) {
    waist = (pullover ? pullover + 1 : waist) - 6;
    ground = waist + worn(drawingOf(fit.bottom)) + 2.4;
  } else ground = upperH + 1.5;
  const height = ground + worn(shoes);
  const width = Math.max(
    fit.bottom || !(fit.upper.typeId in GLYPH) ? upper.w * under : 56,
    fit.jacket ? drawingOf(fit.jacket).w + (opensAtFront(fit.jacket) ? OPEN_BY * 2 : 0) : 0,
    shoes.w,
  );
  return { jacket: -1, upper: upperY, bottom: waist, shoes: height, height, width, under };
}
