import Link from "next/link";

import type { Block, OutfitSlots } from "@/domain";

import { OutfitSheet } from "./FitSheet";

/** One outfit in a two-column grid. Tapping it opens the look's detail page. */
export function OutfitCard({
  blocks,
  slots,
  name,
  meta,
  href,
}: {
  blocks: Block[];
  slots: OutfitSlots;
  name: string;
  /** Quiet second line, e.g. "Everyday, 21°". */
  meta?: string;
  href: string;
}) {
  return (
    <Link href={href} className="block transition-transform duration-150 ease-out active:scale-[0.97]">
      <OutfitSheet blocks={blocks} slots={slots} className="rounded-[20px]" />
      <div className="px-1 pt-2">
        <p className="truncate text-subhead font-semibold text-label">{name}</p>
        {meta ? <p className="mt-0.5 truncate text-footnote text-label-2">{meta}</p> : null}
      </div>
    </Link>
  );
}
