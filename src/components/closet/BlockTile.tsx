import Link from "next/link";
import type { ReactNode } from "react";

import type { Block } from "@/domain/types";
import { cn } from "@/lib/utils";

import { Garment } from "./Garment";
import { TILE_ASPECT, colorLineOf, headlineOf } from "./labels";

/** A piece in a quiet square well, for pickers and swap sheets. */
export function BlockThumb({
  block,
  size,
  className,
  children,
}: {
  block: Pick<Block, "typeId" | "variant" | "fit" | "pattern" | "color" | "secondaryColor" | "patternColor" | "label">;
  /** Longest side in px. Fills the well when left out. */
  size?: number;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "relative flex aspect-square items-center justify-center overflow-hidden rounded-[10px] bg-card-2",
        className,
      )}
    >
      <span className={cn("block", !size && "size-[84%]")} style={size ? { width: size, height: size } : undefined}>
        <Garment piece={block} title={block.label} />
      </span>
      {children}
    </div>
  );
}

/** One piece in the closet grid: the garment, then two short lines. */
export function BlockTile({ block }: { block: Block }) {
  return (
    <Link
      href={`/closet/${block.id}`}
      className="flex flex-col rounded-[20px] bg-card px-2 pb-2.5 pt-2.5 transition-transform duration-150 ease-out active:scale-[0.97]"
    >
      <span className={cn("relative block w-full", TILE_ASPECT[block.category])}>
        <Garment piece={block} />
        {block.quantity > 1 ? (
          <span className="absolute -right-0.5 -top-0.5 rounded-full bg-ink px-1.5 py-0.5 text-caption font-semibold tabular-nums text-ink-fg">
            ×{block.quantity}
          </span>
        ) : null}
      </span>
      <span className="mt-2 text-center text-footnote font-semibold leading-4 text-label [overflow-wrap:anywhere]">
        {block.nickname ?? headlineOf(block).replace("T-", "T\u2011")}
      </span>
      <span className="mt-0.5 text-center text-caption leading-[15px] text-label-2">{colorLineOf(block)}</span>
    </Link>
  );
}
