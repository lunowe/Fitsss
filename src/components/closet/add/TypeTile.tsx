import Link from "next/link";

import type { BlockInput } from "@/domain";
import { cn } from "@/lib/utils";

import { Garment } from "../Garment";

/** A kind of piece to add: a big drawing and its name. */
export function TypeTile({
  href,
  label,
  piece,
  aspect = "aspect-square",
  className,
}: {
  href: string;
  label: string;
  piece: BlockInput;
  aspect?: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex h-full flex-col rounded-[20px] bg-card px-2.5 pb-2.5 pt-2.5 transition-transform duration-150 ease-out active:scale-[0.96]",
        className,
      )}
    >
      <span className={cn("block w-full", aspect)}>
        <Garment piece={piece} />
      </span>
      <span className="mt-2 flex flex-1 items-center justify-center text-center text-footnote font-medium leading-4">
        {label}
      </span>
    </Link>
  );
}
