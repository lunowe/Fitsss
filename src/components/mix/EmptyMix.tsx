import Link from "next/link";

import { FitSheet, type DrawablePiece } from "@/components/outfit";
import { Button } from "@/components/ui/button";
import { getBackdrop } from "@/domain";

import type { Missing } from "./pick";

const WORDS: Record<Missing, string> = { top: "a top", bottom: "a bottom", shoes: "a pair of shoes" };
const FIGURE: { id: Missing; typeId: string; category: DrawablePiece["category"] }[] = [
  { id: "top", typeId: "t-shirt", category: "top" },
  { id: "bottom", typeId: "jeans", category: "bottom" },
  { id: "shoes", typeId: "sneakers", category: "footwear" },
];

const list = new Intl.ListFormat("en", { type: "conjunction" });

/** Nothing to spin yet: says exactly which pieces are missing. */
export function EmptyMix({ missing }: { missing: Missing[] }) {
  const paper = getBackdrop("butter")!;
  const single = missing.length === 1;
  return (
    <div className="pb-[calc(var(--tabbar-h)+env(safe-area-inset-bottom))]">
      <div style={{ backgroundColor: paper.hex, color: paper.ink }}>
        <div className="mx-auto flex h-[calc(100dvh-var(--tabbar-h)-env(safe-area-inset-bottom))] min-h-[480px] max-w-[480px] flex-col items-center px-6 pb-6 pt-[calc(env(safe-area-inset-top)+16px)] text-center">
          {/* The missing pieces are blanks, the ones already owned are inked in. */}
          <div aria-hidden className="grid min-h-0 w-full flex-1 place-items-center [container-type:size]">
            <FitSheet
              backdrop={paper.id}
              className="w-[min(100cqw,80cqh)] rounded-none"
              pieces={FIGURE.map(({ id, typeId, category }) => ({
                typeId,
                category,
                color: { hex: missing.includes(id) ? "#ffffff" : "#111111" },
                label: WORDS[id],
              }))}
            />
          </div>
          <h1 className="mt-4 text-display wear-relaxed text-[30px]">
            Almost ready
            <br />
            to spin
          </h1>
          <p className="mt-3 max-w-[30ch] text-body">
            Mix still needs {list.format(missing.map((m) => WORDS[m]))}. Add {single ? "it" : "them"} to your closet and
            start shuffling.
          </p>
          <Button asChild className="mt-5 w-full max-w-[280px] bg-black text-white">
            <Link href="/closet/add">Add {single ? WORDS[missing[0]] : "pieces"}</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
