import Link from "next/link";

import { FitSheet } from "@/components/outfit";
import { SetType } from "@/components/share/SetType";
import { getBackdrop } from "@/domain";
import { setType, titleOf } from "@/lib/share/type";
import { recordOf } from "@/lib/week/words";
import type { WeekPage } from "@/server/week-queries";

import { Crown } from "./Crown";
import { ShareButton } from "./ShareButton";

/** Last week's best fit, as big as it deserves: the whole screen is its paper. */
export function LastWinner({ theme, winner }: NonNullable<WeekPage["lastWeek"]>) {
  const { fit, mine } = winner;
  const paper = getBackdrop(fit.backdrop)!;
  const headline = mine ? "You won it" : fit.byline ? `${titleOf(fit.byline)} won it` : "We have a winner";
  const cta = "mt-1 flex h-[50px] items-center justify-center rounded-full px-5 text-headline transition-transform duration-150 ease-out active:scale-[0.98]";
  const solid = { backgroundColor: paper.ink, color: paper.ink === "#000000" ? "#ffffff" : "#000000" };
  return (
    <section id="last-week" className="scroll-mt-0" style={{ backgroundColor: paper.hex, color: paper.ink }}>
      <div className="mx-auto w-full max-w-[480px] px-4 pb-[calc(var(--tabbar-h)+env(safe-area-inset-bottom)+24px)] pt-10">
        <p className="text-headline">Last week, {theme.title.toLowerCase()}</p>
        <div className="@container mt-3">
          <SetType as="h2" set={setType(headline, { width: 100, height: 58, maxLines: 2 })} per={100} label={headline} />
        </div>
        <div className="mx-auto mt-10 w-[92%]">
          <FitSheet pieces={fit.pieces} backdrop={paper.id} className="overflow-visible rounded-none">
            <Crown pieces={fit.pieces} backdrop={paper.id} />
          </FitSheet>
        </div>
        <p className="mb-3 mt-4 text-center text-body">
          {fit.name}, {recordOf(winner)} duels
        </p>
        {mine ? (
          <ShareButton fit={fit} text="My fit won fit of the week." className={`${cta} w-full`} style={solid}>
            Tell everyone
          </ShareButton>
        ) : (
          <Link href={`/f/${fit.id}`} className={cta} style={solid}>
            See what is in it
          </Link>
        )}
      </div>
    </section>
  );
}
