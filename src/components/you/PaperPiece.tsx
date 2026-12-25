import Link from "next/link";

import { Silhouette, silhouetteOf } from "@/components/silhouettes";
import { backdropFor, type Block } from "@/domain";
import { cn } from "@/lib/utils";

/** What a tile needs of a piece. A Block satisfies it. */
export type PaperPieceBlock = Pick<Block, "id" | "typeId" | "fit" | "variant" | "pattern" | "label"> & {
  color: { hex: string };
  secondaryColor?: { hex: string } | null;
  patternColor?: { hex: string } | null;
};

/** One garment on its own paper, linking somewhere useful. */
export function PaperPiece({
  block,
  href,
  title,
  caption,
  className,
}: {
  block: PaperPieceBlock;
  href: string;
  title: string;
  caption?: string;
  className?: string;
}) {
  const paper = backdropFor([block.color.hex], block.id);
  return (
    <Link
      href={href}
      aria-label={[block.label, caption].filter(Boolean).join(", ")}
      className={cn("block w-32 shrink-0 snap-start transition-transform duration-150 ease-out active:scale-[0.97]", className)}
    >
      <span className="block aspect-[4/5] overflow-hidden rounded-[20px] p-4" style={{ backgroundColor: paper.hex }}>
        <Silhouette {...silhouetteOf(block)} width="100%" height="100%" className="block" />
      </span>
      <span className="mt-2 block truncate px-1 text-subhead font-semibold text-label">{title}</span>
      {caption ? <span className="block truncate px-1 text-footnote text-label-2">{caption}</span> : null}
    </Link>
  );
}

/** Horizontal shelf of tiles, bleeding off both edges of the screen. */
export function PieceShelf({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className,
      )}
      {...props}
    />
  );
}
