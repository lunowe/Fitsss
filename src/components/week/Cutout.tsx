import type { CSSProperties } from "react";

import { FitSheet, layoutFit, type DrawablePiece } from "@/components/outfit";
import { cn } from "@/lib/utils";

import css from "./week.module.css";

/** The part of the sheet that is actually drawn on, in sheet units. */
export function boxOf(pieces: readonly DrawablePiece[]) {
  const placed = layoutFit(pieces);
  const [x, y] = [Math.min(...placed.map((p) => p.x)), Math.min(...placed.map((p) => p.y))];
  const [right, bottom] = [Math.max(...placed.map((p) => p.x + p.w)), Math.max(...placed.map((p) => p.y + p.h))];
  return { x, y, w: right - x, h: bottom - y };
}

/** A fit lying straight on the page's paper. Its parent sets `--u`, the length of one sheet unit. */
export function LooseFit({ pieces, backdrop, enter }: { pieces: readonly DrawablePiece[]; backdrop: string; enter?: boolean }) {
  const { x, y } = boxOf(pieces);
  return (
    <span className={cn(css.fit, "pointer-events-none block")} style={{ "--x": x, "--y": y } as CSSProperties}>
      <FitSheet pieces={pieces} backdrop={backdrop} enter={enter} className="overflow-visible rounded-none !bg-transparent" />
    </span>
  );
}

/** One fit, as large as the room it is given, margins of the sheet not counted. */
export function Cutout({ className, ...fit }: Parameters<typeof LooseFit>[0] & { className?: string }) {
  const { w, h } = boxOf(fit.pieces);
  return (
    <div className={cn(css.arena, "min-h-0 flex-1", className)}>
      <div className={css.cutout} style={{ "--w": w, "--h": h } as CSSProperties}>
        <LooseFit {...fit} />
      </div>
    </div>
  );
}
