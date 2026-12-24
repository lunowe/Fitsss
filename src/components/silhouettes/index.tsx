import { useId, type CSSProperties } from "react";

import { getPieceType } from "@/domain/catalog";
import { SILHOUETTE_IDS, type SilhouetteId } from "@/domain/types";

import { ART } from "./art";
import { GLYPHS, type Glyph } from "./glyphs";
import { ART_FOR_TYPE, artForType } from "./mapping";
import { garmentArt, garmentInk, motifOverlay, outlineBody, patternDef } from "./render";

export { ART, ART_FOR_TYPE, artForType, GLYPHS, SILHOUETTE_IDS };
export { garmentAspect, garmentSvg, type GarmentLook } from "./render";
export type { Glyph, SilhouetteId };

/** The glyph a catalog piece type renders with. */
export function silhouetteForType(typeId: string): SilhouetteId {
  const icon = getPieceType(typeId)?.icon;
  return icon && icon in GLYPHS ? icon : "tee";
}

export interface SilhouetteProps {
  typeId: string;
  variant?: string | null;
  /** Stretches the drawing: an oversized tee is visibly wider than a fitted one. */
  fit?: string | null;
  /** Drawn onto the garment: stripes, checks, a chest graphic. */
  pattern?: string | null;
  /** Garment color. A hex string, or any CSS color including a var(). */
  color: string;
  /** Optional second color for collars, cuffs, soles and pattern motifs. */
  secondaryColor?: string | null;
  size?: number | string;
  /** Set both to size by box instead of by a square. */
  width?: number | string;
  height?: number | string;
  /** Adds a white die-cut edge, in art units. Used on backdrops. */
  sticker?: number;
  className?: string;
  /** When given, the drawing is exposed to assistive tech with this label. */
  title?: string;
}

const escapeText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * A tinted garment drawing. `typeId` (plus `variant`) picks the technical-flat
 * illustration; the few types with no artwork fall back to a drawn glyph.
 */
export function Silhouette({
  typeId,
  variant,
  fit,
  pattern,
  color,
  secondaryColor,
  size = 48,
  width: boxWidth,
  height: boxHeight,
  sticker = 0,
  className,
  title,
}: SilhouetteProps) {
  // useId output contains characters url(#…) does not like.
  const id = `g${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const { body, width, height, scale } = garmentArt(typeId, variant, fit);
  const ink = garmentInk(color, secondaryColor);
  const def = patternDef(id, pattern, color, ink.motif, height);

  const vars = {
    "--icon-fill": def ? `url(#${id})` : color,
    "--icon-fill-2": ink.trim,
    "--icon-stroke": ink.stroke,
  } as CSSProperties;

  const edge = sticker
    ? `<g fill="#fff" stroke="#fff" stroke-width="${sticker * 2}" stroke-linejoin="round">${outlineBody(body)}</g>`
    : "";
  const markup =
    (title ? `<title>${escapeText(title)}</title>` : "") +
    (def ? `<defs>${def}</defs>` : "") +
    `<g transform="scale(${scale[0]} ${scale[1]})">${edge}${body}${motifOverlay(pattern, typeId, ink.motif, width, height)}</g>`;

  return (
    <svg
      width={boxWidth ?? size}
      height={boxHeight ?? size}
      viewBox={`${-sticker} ${-sticker} ${width * scale[0] + sticker * 2} ${height * scale[1] + sticker * 2}`}
      preserveAspectRatio="xMidYMid meet"
      className={className}
      style={vars}
      focusable="false"
      {...(title ? { role: "img" as const, "aria-label": title } : { "aria-hidden": true })}
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}

/** Props for drawing a piece, straight from a block or a public snapshot. */
export function silhouetteOf(block: {
  typeId: string;
  variant?: string | null;
  fit?: string | null;
  pattern?: string | null;
  color: { hex: string };
  secondaryColor?: { hex: string } | null;
}) {
  return {
    typeId: block.typeId,
    variant: block.variant,
    fit: block.fit,
    pattern: block.pattern,
    color: block.color.hex,
    secondaryColor: block.secondaryColor?.hex,
  };
}
