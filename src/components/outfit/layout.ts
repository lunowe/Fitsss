import { garmentAspect } from "@/components/silhouettes/render";

import { layoutFitWith, type LayoutPiece, type Placed } from "./layout-core";

export { SHEET, type LayoutPiece, type Placed } from "./layout-core";

/** Composes a fit with the real drawings' proportions. See ./layout-core. */
export function layoutFit<T extends LayoutPiece>(pieces: readonly T[]): Placed<T>[] {
  return layoutFitWith(pieces, (piece) => garmentAspect(piece.typeId, piece.variant, piece.fit));
}
