import { getPieceType } from "@/domain/catalog";
import type { Pattern } from "@/domain/types";

import { ART } from "./art";
import { GLYPHS } from "./glyphs";
import { artForType } from "./mapping";

/**
 * The one place that decides how a garment is drawn: which art, how its fit
 * stretches it, what its pattern looks like, and how it is outlined. The
 * React component, the share images and the marketing films all go through
 * here, so a striped oversized tee looks the same everywhere.
 */

/** What a drawing needs to know about a piece. A Block satisfies it. */
export interface GarmentLook {
  typeId: string;
  variant?: string | null;
  fit?: string | null;
  pattern?: Pattern | string | null;
  color: string;
  secondaryColor?: string | null;
}

/** [width, height] multipliers: how each fit changes the shape on the page. */
const FIT_SCALE: Record<string, readonly [number, number]> = {
  fitted: [0.93, 1],
  relaxed: [1.05, 1],
  oversized: [1.13, 1.02],
  boxy: [1.12, 0.94],
  skinny: [0.8, 1],
  slim: [0.89, 1],
  baggy: [1.16, 1],
  wide: [1.2, 1],
  mini: [1, 0.78],
  maxi: [1, 1.25],
};

export interface GarmentArt {
  /** Inner markup using --icon-fill, --icon-fill-2 and --icon-stroke. */
  body: string;
  width: number;
  height: number;
  scale: readonly [number, number];
}

const isSeam = (d: string) => !d.trimEnd().endsWith("Z");
const glyphCache = new Map<string, string>();

/** The hand-drawn glyphs, as the same kind of markup the art uses. */
function glyphBody(id: string): string {
  let body = glyphCache.get(id);
  if (body === undefined) {
    const glyph = GLYPHS[id as keyof typeof GLYPHS] ?? GLYPHS.tee;
    const line = `stroke="var(--icon-stroke, #000)" stroke-width="1" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"`;
    const draw = (d: string, fill: string) => `<path fill="${isSeam(d) ? "none" : fill}" ${line} d="${d}"/>`;
    body =
      glyph.paths.map((d) => draw(d, "var(--icon-fill, #b3b3b3)")).join("") +
      (glyph.secondaryPaths ?? []).map((d) => draw(d, "var(--icon-fill-2, #b3b3b3)")).join("");
    glyphCache.set(id, body);
  }
  return body;
}

export function garmentArt(typeId: string, variant?: string | null, fit?: string | null): GarmentArt {
  const scale = (fit && FIT_SCALE[fit]) || ([1, 1] as const);
  const art = ART[artForType(typeId, variant ?? undefined) ?? ""];
  if (art) {
    const [, , width, height] = art.viewBox.split(" ").map(Number);
    return { body: art.body, width, height, scale };
  }
  const id = getPieceType(typeId)?.icon ?? "tee";
  const glyph = GLYPHS[id] ?? GLYPHS.tee;
  const [, , width, height] = (glyph.viewBox ?? "0 0 64 64").split(" ").map(Number);
  return { body: glyphBody(id), width, height, scale };
}

/** Width divided by height, after the fit has stretched it. */
export function garmentAspect(typeId: string, variant?: string | null, fit?: string | null): number {
  const { width, height, scale } = garmentArt(typeId, variant, fit);
  return (width * scale[0]) / (height * scale[1]);
}

/* ------------------------------------------------------------------ */
/* Ink                                                                 */
/* ------------------------------------------------------------------ */

function rgbOf(color: string): [number, number, number] | null {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (!match) return null;
  const hex = match[1].length === 3 ? [...match[1]].map((c) => c + c).join("") : match[1];
  return [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16)) as [number, number, number];
}

/** Perceived lightness of a hex colour, or null if the colour is not a hex. */
export function lightnessOf(color: string): number | null {
  const rgb = rgbOf(color);
  return rgb ? (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255 : null;
}

/** Mixes a hex towards black or white. Falls back to CSS for anything else. */
export function mix(color: string, towards: "#000000" | "#ffffff", amount: number): string {
  const rgb = rgbOf(color);
  if (!rgb) return `color-mix(in srgb, ${color} ${Math.round((1 - amount) * 100)}%, ${towards})`;
  const target = towards === "#ffffff" ? 255 : 0;
  return `#${rgb.map((v) => Math.round(v + (target - v) * amount).toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Outlines contrast with the *garment*, not with the theme: a white piece
 * needs dark lines on any background and a black piece needs light ones. Only
 * a colour we cannot measure (a CSS variable) falls back to the label colour.
 */
export function garmentInk(color: string, secondary?: string | null) {
  const l = lightnessOf(color);
  const light = l === null || l > 0.45;
  return {
    stroke:
      l === null
        ? "color-mix(in srgb, var(--color-label, currentColor) 70%, transparent)"
        : light
          ? "rgba(0,0,0,0.62)"
          : "rgba(255,255,255,0.6)",
    /** Collars, soles and cuffs when the piece has no second colour. */
    trim: secondary ?? mix(color, light ? "#000000" : "#ffffff", 0.18),
    /** What a stripe or a print is drawn in. */
    motif: secondary ?? (light ? mix(color, "#000000", l !== null && l > 0.85 ? 0.78 : 0.42) : mix(color, "#ffffff", 0.72)),
  };
}

/* ------------------------------------------------------------------ */
/* Pattern                                                             */
/* ------------------------------------------------------------------ */

/** A `<pattern>` that tiles in art units, or null when the piece is plain. */
export function patternDef(id: string, pattern: string | null | undefined, base: string, motif: string, height: number): string | null {
  const wrap = (w: number, h: number, inner: string, extra = "") =>
    `<pattern id="${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse"${extra}><rect width="${w}" height="${h}" fill="${base}"/>${inner}</pattern>`;
  switch (pattern) {
    case "stripe":
      return wrap(20, 11, `<rect y="3" width="20" height="3.6" fill="${motif}"/>`);
    case "check":
      return wrap(
        16,
        16,
        `<rect width="6" height="16" fill="${motif}" opacity="0.45"/><rect width="16" height="6" fill="${motif}" opacity="0.45"/><rect x="10.4" width="1" height="16" fill="${motif}" opacity="0.7"/><rect y="10.4" width="16" height="1" fill="${motif}" opacity="0.7"/>`,
      );
    case "textured":
      return wrap(5, 5, `<path d="M0 1.6 2.5 3.6 5 1.6" fill="none" stroke="${motif}" stroke-width="0.8" opacity="0.45"/>`);
    case "print":
      return wrap(
        22,
        22,
        `<g fill="${motif}"><ellipse cx="5" cy="6" rx="3.6" ry="1.9" transform="rotate(-35 5 6)"/><ellipse cx="9.4" cy="3.6" rx="2.6" ry="1.5" transform="rotate(30 9.4 3.6)"/><ellipse cx="16" cy="16.6" rx="3.6" ry="1.9" transform="rotate(35 16 16.6)"/><ellipse cx="12" cy="19" rx="2.4" ry="1.4" transform="rotate(-30 12 19)"/><circle cx="17.5" cy="6.5" r="1.5"/><circle cx="4.5" cy="16.5" r="1.5"/></g>`,
      );
    case "colorblock":
      return `<pattern id="${id}" width="200" height="${height}" patternUnits="userSpaceOnUse"><rect width="200" height="${height}" fill="${base}"/><rect y="${height * 0.56}" width="200" height="${height}" fill="${motif}"/></pattern>`;
    default:
      return null;
  }
}

/** The chest graphic or logo, drawn over the garment in art units. */
export function motifOverlay(pattern: string | null | undefined, typeId: string, motif: string, width: number, height: number): string {
  if (pattern !== "graphic" && pattern !== "logo") return "";
  const category = getPieceType(typeId)?.category;
  if (category === "footwear") return "";
  const upper = category === "top" || category === "layer" || category === "outerwear" || category === "fullbody";
  if (pattern === "logo") {
    const x = upper ? width * 0.62 : width * 0.3;
    const y = upper ? height * 0.36 : height * 0.2;
    return `<circle cx="${x}" cy="${y}" r="3.4" fill="${motif}"/>`;
  }
  const x = width / 2;
  const y = upper ? height * 0.47 : height * 0.35;
  const r = upper ? Math.min(width, height) * 0.13 : 5;
  // A rising sun over a wave: reads as "graphic tee" at 40px and at 400px.
  return (
    `<g fill="${motif}"><circle cx="${x}" cy="${y - r * 0.25}" r="${r}"/>` +
    `<path fill="none" stroke="${motif}" stroke-width="${r * 0.26}" stroke-linecap="round" d="M${x - r * 1.25} ${y + r * 1.2}q${r * 0.42}-${r * 0.45} ${r * 0.84} 0t${r * 0.83} 0t${r * 0.83} 0"/></g>`
  );
}

/* ------------------------------------------------------------------ */
/* Sticker edge                                                        */
/* ------------------------------------------------------------------ */

const outlineCache = new Map<string, string>();

/** The garment's filled shapes alone, unpainted: the base of a die-cut edge. */
export function outlineBody(body: string): string {
  let out = outlineCache.get(body);
  if (out === undefined) {
    out = body
      .replace(/<path\b[^>]*fill="none"[^>]*\/>/g, "")
      .replace(/ (?:fill|stroke|stroke-width|stroke-linejoin|stroke-linecap|vector-effect|class)="[^"]*"/g, "");
    outlineCache.set(body, out);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Standalone markup                                                   */
/* ------------------------------------------------------------------ */

/**
 * A complete `<svg>` string with every colour resolved, for places CSS
 * variables do not reach: share images, canvases, films.
 */
export function garmentSvg(
  look: GarmentLook,
  options: { id: string; sticker?: number; strokeWidth?: number; attrs?: string } = { id: "g" },
): string {
  const { body, width, height, scale } = garmentArt(look.typeId, look.variant, look.fit);
  const ink = garmentInk(look.color, look.secondaryColor);
  const def = patternDef(options.id, look.pattern, look.color, ink.motif, height);
  const fill = def ? `url(#${options.id})` : look.color;
  const painted = body
    .replace(/var\(--icon-fill-2[^)]*\)/g, ink.trim)
    .replace(/var\(--icon-fill[^)]*\)/g, fill)
    .replace(/var\(--icon-stroke[^)]*\)/g, ink.stroke)
    .replace(/ vector-effect="[^"]*"/g, "")
    .replace(/stroke-width="1"/g, `stroke-width="${options.strokeWidth ?? 0.9}"`);
  const pad = options.sticker ?? 0;
  const w = width * scale[0];
  const h = height * scale[1];
  const edge = pad
    ? `<g fill="#fff" stroke="#fff" stroke-width="${pad * 2}" stroke-linejoin="round">${outlineBody(body)}</g>`
    : "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${w + pad * 2} ${h + pad * 2}" ${options.attrs ?? ""}>` +
    (def ? `<defs>${def}</defs>` : "") +
    `<g transform="scale(${scale[0]} ${scale[1]})">${edge}${painted}${motifOverlay(look.pattern, look.typeId, ink.motif, width, height)}</g></svg>`
  );
}
