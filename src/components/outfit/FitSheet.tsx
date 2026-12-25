import type { CSSProperties, ReactNode } from "react";

import { Silhouette, silhouetteOf } from "@/components/silhouettes";
import { backdropFor, blocksForSlots, getBackdrop, type Backdrop, type Block, type Category, type OutfitSlots } from "@/domain";
import { cn } from "@/lib/utils";

import { SHEET, layoutFit } from "./layout";

/** Anything drawable: a Block from the closet or a SharedPiece from a link. */
export interface DrawablePiece {
  typeId: string;
  category: Category;
  color: { hex: string };
  secondaryColor?: { hex: string } | null;
  patternColor?: { hex: string } | null;
  fit?: string | null;
  variant?: string | null;
  pattern?: string | null;
  label: string;
}

/** The paper a set of pieces is shown on. Same pieces, same paper, everywhere. */
export function backdropOf(pieces: readonly DrawablePiece[]): Backdrop {
  return backdropFor(
    pieces.filter((p) => p.category !== "accessory").map((p) => p.color.hex),
    pieces.map((p) => p.label).join("|"),
  );
}

/**
 * One outfit on its backdrop: the picture this whole app is about.
 *
 * Scales with its container (4:5), so there are no sizes to pick. `enter`
 * drops the pieces in one after another, for the moment a fit is revealed.
 */
export function FitSheet<T extends DrawablePiece>({
  pieces,
  backdrop,
  enter = false,
  onPieceTap,
  className,
  children,
}: {
  pieces: readonly T[];
  /** Backdrop id. Defaults to the one picked from the colours. */
  backdrop?: string;
  enter?: boolean;
  /** Makes every garment a button, e.g. to swap it. */
  onPieceTap?: (piece: T) => void;
  className?: string;
  /** Overlays (score, name), positioned by the caller. */
  children?: ReactNode;
}) {
  const paper = getBackdrop(backdrop) ?? backdropOf(pieces);
  const placed = layoutFit(pieces);
  return (
    <div
      className={cn("relative isolate aspect-[4/5] w-full overflow-hidden rounded-3xl", className)}
      style={{ backgroundColor: paper.hex, color: paper.ink }}
      role={onPieceTap ? "group" : "img"}
      aria-label={pieces.map((p) => p.label).join(", ")}
    >
      {placed.map(({ piece, key, x, y, w, h, rotate, z }, i) => {
        const style = {
          left: `${(x / SHEET.width) * 100}%`,
          top: `${(y / SHEET.height) * 100}%`,
          width: `${(w / SHEET.width) * 100}%`,
          height: `${(h / SHEET.height) * 100}%`,
          zIndex: z,
          rotate: `${rotate}deg`,
          "--i": i,
        } as CSSProperties;
        const drawing = (
          <Silhouette {...silhouetteOf(piece)} width="100%" height="100%" className="block overflow-hidden" />
        );
        const place = cn("absolute block", enter && "fit-drop");
        // The second shoe is the same piece; one of the pair is enough to tap.
        return onPieceTap && key !== "footwear-2" ? (
          <button
            key={key}
            type="button"
            onClick={() => onPieceTap(piece)}
            aria-label={`Swap the ${piece.label}`}
            className={cn(place, "cursor-pointer")}
            style={style}
          >
            <span className="block size-full transition-transform duration-150 ease-out active:scale-95">{drawing}</span>
          </button>
        ) : (
          <span key={key} className={cn(place, onPieceTap && "pointer-events-none")} style={style}>
            {drawing}
          </span>
        );
      })}
      {children}
    </div>
  );
}

/** The same, from an outfit's slots and the closet they point into. */
export function OutfitSheet({
  blocks,
  slots,
  ...props
}: {
  blocks: readonly Block[];
  slots: OutfitSlots;
  backdrop?: string;
  enter?: boolean;
  onPieceTap?: (piece: Block) => void;
  className?: string;
  children?: ReactNode;
}) {
  const byId = new Map(blocks.map((b) => [b.id, b]));
  return <FitSheet pieces={blocksForSlots(slots, byId)} {...props} />;
}
