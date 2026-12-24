import { Silhouette, artForType, garmentAspect, silhouetteOf } from "@/components/silhouettes";
import { cn } from "@/lib/utils";

/** Hand-drawn glyphs carry air around the drawing; the artwork is cropped tight. */
const GLYPH_ZOOM: Record<string, number> = { belt: 1.05, sunglasses: 1.05, watch: 1.25 };

/**
 * A piece drawn as large as its box allows. The svg gets the garment's exact
 * proportions, because anything wider would show art outside the crop.
 */
export function Garment({
  piece,
  title,
  className,
}: {
  piece: Parameters<typeof silhouetteOf>[0];
  title?: string;
  className?: string;
}) {
  const glyph = artForType(piece.typeId, piece.variant ?? undefined) === undefined;
  const aspect = garmentAspect(piece.typeId, piece.variant, piece.fit);
  return (
    <span className={cn("flex size-full items-center justify-center [container-type:size]", className)}>
      <span
        className="block shrink-0"
        style={{
          aspectRatio: aspect,
          width: `min(100cqw, ${100 * aspect}cqh)`,
          scale: glyph ? (GLYPH_ZOOM[piece.typeId] ?? 1.4) : undefined,
        }}
      >
        <Silhouette {...silhouetteOf(piece)} width="100%" height="100%" title={title} className="block" />
      </span>
    </span>
  );
}
