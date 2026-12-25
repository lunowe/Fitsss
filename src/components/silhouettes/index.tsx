import { useId, type CSSProperties } from "react";

import { GLYPHS, type Glyph } from "./glyphs";
import { KIT, kitKey } from "./kit";
import { garmentArt, garmentBody, garmentPaint, type GarmentLook } from "./render";

export { GLYPHS, KIT, kitKey };
export { automaticPattern, garmentArt, garmentShape, garmentSvg, lookOf as silhouetteOf, type DrawnPiece, type GarmentLook } from "./render";
export type { Glyph };

export interface SilhouetteProps extends GarmentLook {
  size?: number | string;
  /** Set both to size by box instead of by a square: the garment then fills it, cropped tight. */
  width?: number | string;
  height?: number | string;
  /** How a boxed drawing is cropped. `tile` keeps the fits of a type in proportion to each other. */
  crop?: "tight" | "tile";
  className?: string;
  /** When given, the drawing is exposed to assistive tech with this label. */
  title?: string;
}

const escapeText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * A tinted garment drawing. Pass `{...silhouetteOf(block)}` so its fit, pattern
 * and colours all show.
 */
export function Silhouette({
  typeId,
  variant,
  fit,
  pattern,
  color,
  secondaryColor,
  patternColor,
  drawing,
  size = 48,
  width,
  height,
  crop = "tight",
  className,
  title,
}: SilhouetteProps) {
  // useId output contains characters url(#…) does not like.
  const id = `g${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const art = garmentArt({ typeId, variant, fit, drawing });
  const paint = garmentPaint({ color, secondaryColor, patternColor });
  const boxed = width !== undefined && height !== undefined;
  const view = boxed ? (crop === "tile" ? art.tile : art.box) : art.frame;

  return (
    <svg
      width={width ?? size}
      height={height ?? size}
      viewBox={view.join(" ")}
      preserveAspectRatio="xMidYMid meet"
      className={className}
      style={
        {
          "--icon-fill": paint.fill,
          "--icon-fill-2": paint.trim,
          "--icon-stroke": paint.stroke,
          "--icon-pattern": paint.pattern,
        } as CSSProperties
      }
      focusable="false"
      {...(title ? { role: "img" as const, "aria-label": title } : { "aria-hidden": true })}
      dangerouslySetInnerHTML={{
        __html: (title ? `<title>${escapeText(title)}</title>` : "") + garmentBody(art, pattern, id),
      }}
    />
  );
}
