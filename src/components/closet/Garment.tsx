import { Silhouette, garmentArt, silhouetteOf } from "@/components/silhouettes";
import { cn } from "@/lib/utils";

/**
 * A piece drawn as large as its box allows, leaving room for the type's larger
 * fits, so an oversized tee is bigger than a fitted one in the same grid. The
 * svg gets the drawing's exact proportions, because anything wider would show
 * art outside the crop.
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
  const [, , w, h] = garmentArt(piece.typeId, piece.variant, piece.fit).tile;
  const aspect = w / h;
  return (
    <span className={cn("flex size-full items-center justify-center [container-type:size]", className)}>
      <span className="block shrink-0" style={{ aspectRatio: aspect, width: `min(100cqw, ${100 * aspect}cqh)` }}>
        <Silhouette {...silhouetteOf(piece)} crop="tile" width="100%" height="100%" title={title} className="block" />
      </span>
    </span>
  );
}
