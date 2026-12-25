import { getArtOverride, getPieceType } from "@/domain/catalog";
import type { ArtOverride } from "@/domain/catalog-extension";
import type { Pattern } from "@/domain/types";

import { GLYPHS } from "./glyphs";
import { KIT, composeLayers, drawnBoxOf, extentOf, kitKey, type ArtLayers, type Box } from "./kit";

/**
 * The one place that decides how a garment is drawn: which drawing, how it is
 * cropped, what its pattern looks like, and how it is inked. The React
 * component, the share images and the marketing films all go through here, so a
 * striped oversized tee looks the same everywhere.
 *
 * The drawings come from the garment kit (`./kit`), where every fit is its own
 * cut. The user's own drawing for a type wins over it, and a custom type with
 * no artwork gets a hand-drawn glyph.
 */

/** What a drawing needs to know about a piece. */
export interface GarmentLook {
  typeId: string;
  variant?: string | null;
  fit?: string | null;
  pattern?: Pattern | string | null;
  color: string;
  /** Collars, cuffs and soles. */
  secondaryColor?: string | null;
  /** Stripes, checks, prints and logos. */
  patternColor?: string | null;
  /** The drawing itself, when the piece brings its own (a shared fit with a custom type). */
  drawing?: ArtOverride | null;
}

/** The part of a look that decides which drawing is used. */
export type GarmentCut = Pick<GarmentLook, "typeId" | "variant" | "fit" | "drawing">;

export interface GarmentArt {
  /** Inner markup painted with --icon-fill, --icon-fill-2 and --icon-stroke. */
  body: string;
  /** Kit drawings only: what a pattern is laid into. */
  layers?: ArtLayers;
  /** The garment itself, cropped tight. */
  box: Box;
  /** The same, leaving room for the type's larger fits, so sizes compare in a grid. */
  tile: Box;
  /** The square every client frames it in. */
  frame: Box;
  /**
   * Height in the kit's design units, which all garments share: trousers are
   * longer than a tee by as much as they really are. Undefined for drawings
   * that come from elsewhere.
   */
  units?: number;
}

/** Room for the outline, which straddles the edge of the drawing. */
const EDGE = 1.5;
const padded = ([x, y, w, h]: Box): Box => [x - EDGE, y - EDGE, w + EDGE * 2, h + EDGE * 2];

const parseBox = (viewBox: string): Box => {
  const [x, y, w, h] = viewBox.split(" ").map(Number);
  return [x, y, w, h];
};

/** Seam lines (creases, zips, laces) are open paths: outline only. */
const isSeam = (d: string) => !d.trimEnd().endsWith("Z");
const glyphCache = new Map<string, string>();

/** The hand-drawn glyphs, as the same kind of markup the kit uses. */
function glyphBody(id: keyof typeof GLYPHS): string {
  let body = glyphCache.get(id);
  if (body === undefined) {
    const glyph = GLYPHS[id];
    const line = `stroke="var(--icon-stroke)" stroke-width="1" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"`;
    const draw = (d: string, fill: string) => `<path fill="${isSeam(d) ? "none" : fill}" ${line} d="${d}"/>`;
    body =
      glyph.paths.map((d) => draw(d, "var(--icon-fill)")).join("") +
      (glyph.secondaryPaths ?? []).map((d) => draw(d, "var(--icon-fill-2)")).join("");
    glyphCache.set(id, body);
  }
  return body;
}

export function garmentArt({ typeId, variant, fit, drawing }: GarmentCut): GarmentArt {
  const override = drawing ?? getArtOverride(typeId, variant ?? undefined);
  if (override) {
    const box = parseBox(override.viewBox);
    return { body: override.body, box, tile: box, frame: box };
  }
  const piece = KIT[kitKey(typeId, variant ?? undefined, fit ?? undefined) ?? ""];
  if (piece) {
    const drawn = drawnBoxOf(piece);
    // Shoes share one frame rather than a set of fits: there the tile is the shoe.
    const tile = getPieceType(typeId)?.fitOptions ? extentOf(piece) : drawn;
    return {
      body: piece.body,
      layers: piece.layers,
      box: padded(drawn),
      tile: padded(tile),
      frame: parseBox(piece.viewBox),
      units: drawn[3],
    };
  }
  const icon = getPieceType(typeId)?.icon;
  const id = icon && icon in GLYPHS ? icon : "tee";
  const box = parseBox(GLYPHS[id].viewBox ?? "0 0 64 64");
  return { body: glyphBody(id), box, tile: box, frame: box };
}

/**
 * The drawing to send along when a piece leaves its owner's catalog, where a
 * custom type or an admin's own art is unknown. Undefined when the kit draws it.
 */
export function ownDrawing(cut: GarmentCut): ArtOverride | undefined {
  const { layers, box, body } = garmentArt(cut);
  return layers ? undefined : { viewBox: box.join(" "), body };
}

/** The drawing with its pattern laid in. `id` must be unique in the document. */
export function garmentBody(art: GarmentArt, pattern: string | null | undefined, id: string): string {
  const composed = art.layers && pattern && pattern !== "solid" ? composeLayers(art.layers, pattern, id) : undefined;
  return composed ?? art.body;
}

/** What an outfit's layout needs to know about a drawing. */
export interface GarmentShape {
  /** Width divided by height. */
  aspect: number;
  units?: number;
}

export function garmentShape(cut: GarmentCut): GarmentShape {
  const { box, units } = garmentArt(cut);
  return { aspect: box[2] / box[3], units };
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
function lightnessOf(color: string): number | null {
  const rgb = rgbOf(color);
  return rgb ? (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255 : null;
}

/** Mixes a hex towards black or white. Falls back to CSS for anything else. */
function mix(color: string, towards: "#000000" | "#ffffff", amount: number): string {
  const rgb = rgbOf(color);
  if (!rgb) return `color-mix(in srgb, ${color} ${Math.round((1 - amount) * 100)}%, ${towards})`;
  const target = towards === "#ffffff" ? 255 : 0;
  return `#${rgb.map((v) => Math.round(v + (target - v) * amount).toString(16).padStart(2, "0")).join("")}`;
}

/** Palette ids behind the automatic pattern colour, on light and on dark pieces. */
const PATTERN_ON_LIGHT = { id: "navy", hex: "#1f2a44" } as const;
const PATTERN_ON_DARK = { id: "off-white", hex: "#f4f1ea" } as const;

/**
 * The pattern colour when the piece has none of its own: a deep navy on light
 * pieces, an off-white on dark ones, so a stripe always shows.
 */
export function automaticPattern(color: string): { id: string; hex: string } {
  const lightness = lightnessOf(color);
  return lightness === null || lightness > 0.45 ? PATTERN_ON_LIGHT : PATTERN_ON_DARK;
}

/**
 * Lines contrast with the *garment*, not with the theme: a deep shade of its
 * own colour on light pieces, a pale tint of it on dark ones, so they belong to
 * the cloth. Only a colour we cannot measure (a CSS variable) falls back to the
 * label colour.
 */
export function garmentPaint(look: Pick<GarmentLook, "color" | "secondaryColor" | "patternColor">) {
  const { color } = look;
  const lightness = lightnessOf(color);
  const light = lightness === null || lightness > 0.45;
  return {
    fill: color,
    trim: look.secondaryColor ?? mix(color, light ? "#000000" : "#ffffff", 0.18),
    stroke:
      lightness === null
        ? "color-mix(in srgb, var(--color-label, currentColor) 70%, transparent)"
        : light
          ? mix(color, "#000000", 0.6)
          : mix(color, "#ffffff", 0.68),
    pattern:
      look.patternColor ??
      (lightness === null ? "color-mix(in srgb, currentColor 55%, transparent)" : automaticPattern(color).hex),
  };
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
  options: { id: string; /** In the drawing's own units. */ strokeWidth?: number; attrs?: string },
): string {
  const art = garmentArt(look);
  const paint = garmentPaint(look);
  const painted = garmentBody(art, look.pattern, options.id)
    .replace(/var\(--icon-fill-2[^)]*\)/g, paint.trim)
    .replace(/var\(--icon-fill[^)]*\)/g, paint.fill)
    .replace(/var\(--icon-pattern[^)]*\)/g, paint.pattern)
    .replace(/var\(--icon-stroke[^)]*\)/g, paint.stroke)
    .replace(/ vector-effect="[^"]*"/g, "")
    .replace(/stroke-width="1"/g, `stroke-width="${options.strokeWidth ?? Math.round((Math.max(art.box[2], art.box[3]) / 120) * 100) / 100}"`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${art.box.join(" ")}" ${options.attrs ?? ""}>${painted}</svg>`;
}

/** Anything that can be drawn: a Block, a public snapshot, a piece seen in a picture. */
export interface DrawnPiece extends GarmentCut, Pick<GarmentLook, "pattern"> {
  color: { hex: string };
  secondaryColor?: { hex: string } | null;
  patternColor?: { hex: string } | null;
}

/** The one way from a piece to its drawing, so no caller can forget a field. */
export function lookOf(piece: DrawnPiece): GarmentLook {
  return {
    typeId: piece.typeId,
    variant: piece.variant,
    fit: piece.fit,
    pattern: piece.pattern,
    color: piece.color.hex,
    secondaryColor: piece.secondaryColor?.hex,
    patternColor: piece.patternColor?.hex,
    drawing: piece.drawing,
  };
}
