import type { CSSProperties } from "react";

import { SHEET, layoutFitWith, type Shape } from "@/components/outfit/layout-core";
import { blocksForSlots, type Block, type OutfitSlots } from "@/domain";
import { cn } from "@/lib/utils";

/** One garment out of the sprite. */
export function DemoGarment({ id, className }: { id: string; className?: string }) {
  return (
    <svg className={cn("block size-full", className)} aria-hidden focusable="false">
      <use href={`#${id}`} />
    </svg>
  );
}

/** A demo fit with no paper of its own: it lies directly on the page. */
export function DemoFit({
  closet,
  shapes,
  slots,
  motion,
  className,
}: {
  closet: Block[];
  shapes: Record<string, Shape>;
  slots: OutfitSlots;
  /** "in" drops the pieces on, "out" sweeps them off. */
  motion?: "in" | "out";
  className?: string;
}) {
  const pieces = blocksForSlots(slots, new Map(closet.map((b) => [b.id, b])));
  return (
    <div
      className={cn("relative aspect-[4/5]", className)}
      role={motion === "out" ? "presentation" : "img"}
      aria-label={motion === "out" ? undefined : pieces.map((p) => p.label).join(", ")}
      aria-hidden={motion === "out" || undefined}
    >
      {layoutFitWith(pieces, (p) => shapes[p.id] ?? { aspect: 1 }).map(({ piece, key, x, y, w, h, rotate, z }, i) => (
        <span
          key={key}
          className={cn("absolute block", motion === "in" && "fit-drop", motion === "out" && "fit-sweep")}
          style={
            {
              left: `${(x / SHEET.width) * 100}%`,
              top: `${(y / SHEET.height) * 100}%`,
              width: `${(w / SHEET.width) * 100}%`,
              height: `${(h / SHEET.height) * 100}%`,
              zIndex: z,
              rotate: `${rotate}deg`,
              "--i": i,
            } as CSSProperties
          }
        >
          <DemoGarment id={piece.id} />
        </span>
      ))}
    </div>
  );
}
