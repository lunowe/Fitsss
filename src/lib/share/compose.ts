import { layoutFit, type LayoutPiece } from "@/components/outfit/layout";

import { setType, titleOf, type SetText } from "./type";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where a 100 × 125 sheet goes: its corner, and pixels per sheet unit. */
export interface SheetPlacement {
  x: number;
  y: number;
  scale: number;
}

/**
 * The composition the app draws, scaled up until the clothes fill a box. The
 * app leaves room for the paper; a poster does not have to.
 */
export function fitInto(pieces: readonly LayoutPiece[], box: Box): SheetPlacement {
  const placed = layoutFit(pieces);
  if (!placed.length) return { x: box.x, y: box.y, scale: 0 };
  const left = Math.min(...placed.map((p) => p.x));
  const top = Math.min(...placed.map((p) => p.y));
  const width = Math.max(...placed.map((p) => p.x + p.w)) - left;
  const height = Math.max(...placed.map((p) => p.y + p.h)) - top;
  const scale = Math.min(box.w / width, box.h / height);
  return {
    scale,
    x: box.x + (box.w - width * scale) / 2 - left * scale,
    y: box.y + (box.h - height * scale) / 2 - top * scale,
  };
}

export interface StoryPlan {
  title: SetText;
  titleY: number;
  sheet: SheetPlacement;
}

/** 9:16, the size of a Story and a TikTok. */
export const STORY = { width: 1080, height: 1920, margin: 64 } as const;

/**
 * Where everything sits on the story card. The apps cover the top 200 px and
 * the bottom 300 px of a story with their own buttons, so nothing you have to
 * read is out there.
 */
export function planStory(name: string, pieces: readonly LayoutPiece[]): StoryPlan {
  const title = setType(titleOf(name), { width: STORY.width - STORY.margin * 2, height: 364, maxLines: 2, maxSize: 250 });
  const titleY = 190;
  const top = titleY + title.height + (title.lines.length ? 36 : 0);
  return { title, titleY, sheet: fitInto(pieces, { x: 48, y: top, w: STORY.width - 96, h: 1580 - top }) };
}
