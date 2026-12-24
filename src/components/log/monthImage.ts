import { backdropOf, layoutFit, SHEET } from "@/components/outfit";
import { garmentSvg } from "@/components/silhouettes";
import { blocksForSlots, type Block } from "@/domain";
import { monthGrid, type WornFit } from "@/domain/log";

import { monthName } from "./dates";

/**
 * The month as a 9:16 picture, drawn on the device: nothing about the log has
 * to leave the phone until its owner shares it.
 */
const WIDTH = 1080;
const HEIGHT = 1920;
const MARGIN = 48;
const GAP = 8;
const TILE = (WIDTH - MARGIN * 2 - GAP * 6) / 7;
const TILE_HEIGHT = TILE * 1.5;
const RADIUS = 26;

/** Widths the canvas font shorthand can name, widest first. */
const STRETCHES = ["extra-expanded", "expanded", "semi-expanded", "normal", "semi-condensed", "condensed"] as const;

function calendarSvg(month: string, days: Map<string, WornFit[]>, byId: Map<string, Block>, top: number): string {
  let id = 0;
  const cells = monthGrid(month).flatMap((week, row) =>
    week.map((day, column) => {
      if (!day) return "";
      const x = MARGIN + column * (TILE + GAP);
      const y = top + row * (TILE_HEIGHT + GAP);
      const box = `x="${x}" y="${y}" width="${TILE}" height="${TILE_HEIGHT}" rx="${RADIUS}"`;
      const fit = days.get(day)?.[0];
      if (!fit) return `<rect ${box} fill="#ffffff" fill-opacity="0.1"/>`;

      const pieces = blocksForSlots(fit.slots, byId);
      const unit = TILE / SHEET.width;
      const sheetTop = y + (TILE_HEIGHT - SHEET.height * unit) / 2;
      const clothes = layoutFit(pieces).map(({ piece, x: px, y: py, w, h, rotate }) => {
        const [gx, gy, gw, gh] = [x + px * unit, sheetTop + py * unit, w * unit, h * unit];
        const drawing = garmentSvg(
          { ...piece, color: piece.color.hex, secondaryColor: piece.secondaryColor?.hex },
          { id: `m${id++}`, attrs: `x="${gx}" y="${gy}" width="${gw}" height="${gh}"` },
        );
        return `<g transform="rotate(${rotate} ${gx + gw / 2} ${gy + gh / 2})">${drawing}</g>`;
      });
      return `<rect ${box} fill="${backdropOf(pieces).hex}"/>${clothes.join("")}`;
    }),
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">${cells.join("")}</svg>`;
}

/** Draws one line of display type, as wide as it can be worn within `width`. */
function fillLine(ctx: CanvasRenderingContext2D, family: string, text: string, size: number, y: number, width: number) {
  for (const stretch of STRETCHES) {
    ctx.font = `900 ${stretch} ${size}px ${family}`;
    if (ctx.measureText(text).width <= width) break;
  }
  ctx.fillText(text, MARGIN, y, width);
}

/** The name in its three fits, like <Wordmark />. */
function drawWordmark(ctx: CanvasRenderingContext2D, family: string, y: number) {
  let x = MARGIN;
  for (const [letters, stretch] of [["Fit", "normal"], ["s", "extra-condensed"], ["s", "normal"], ["s", "extra-expanded"]] as const) {
    ctx.font = `900 ${stretch} 88px ${family}`;
    ctx.fillText(letters, x, y);
    x += ctx.measureText(letters).width - 2;
  }
}

export async function monthImage(month: string, days: Map<string, WornFit[]>, byId: Map<string, Block>, line: string): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");

  // Only the face itself: loading the metric fallback next to it rejects where that font is missing.
  const face = getComputedStyle(document.documentElement).getPropertyValue("--font-anybody").split(",")[0].trim() || "sans-serif";
  await document.fonts.load(`900 100px ${face}`);

  const rows = monthGrid(month).length;
  const gridHeight = rows * TILE_HEIGHT + (rows - 1) * GAP;
  const top = Math.max(430, (HEIGHT - gridHeight) / 2 + 90);

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const url = URL.createObjectURL(new Blob([calendarSvg(month, days, byId, top)], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    ctx.drawImage(image, 0, 0);
  } finally {
    URL.revokeObjectURL(url);
  }

  const text = "-apple-system, BlinkMacSystemFont, system-ui, sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "alphabetic";
  fillLine(ctx, face, monthName(month).split(" ")[0], 190, top - 128, WIDTH - MARGIN * 2);
  ctx.font = `600 46px ${text}`;
  ctx.fillText(line, MARGIN + 4, top - 48);
  drawWordmark(ctx, face, Math.min(HEIGHT - 80, top + gridHeight + 140));

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("no image");
  return new File([blob], `fitsss-${month}.png`, { type: "image/png" });
}
