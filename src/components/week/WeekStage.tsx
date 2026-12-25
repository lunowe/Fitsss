"use client";

import Link from "next/link";
import { useEffect, type ReactNode } from "react";

import type { DrawablePiece } from "@/components/outfit";
import { SetType } from "@/components/share/SetType";
import { BackButton } from "@/components/shell";
import { getBackdrop } from "@/domain";
import { setType } from "@/lib/share/type";
import { ordinal, recordOf } from "@/lib/week/words";
import type { WeekPage } from "@/server/week-queries";

import { Cutout } from "./Cutout";
import { Duel } from "./Duel";
import { shareEntry } from "./share";
import { useDuel } from "./useDuel";

/**
 * The first screen of the week: the theme on its own paper and, right under
 * it, two fits to choose between. When there is nothing to judge, the paper
 * holds whatever is true instead: your own entry, or what your closet has ready.
 */
export function WeekStage({ page, firstDeal }: { page: WeekPage; firstDeal: number }) {
  const { theme, mine, entries, dealt } = page;
  const paper = getBackdrop(theme.backdrop)!;

  // The page streams in, so on a full load the browser looks for the anchor before it exists.
  useEffect(() => {
    if (window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, []);

  const flip = paper.ink === "#000000" ? "#ffffff" : "#000000";
  const duel = useDuel(page.week, dealt, firstDeal);
  const fighting = duel.queue.length > 0;
  const title = setType(theme.title, fighting ? { width: 100, height: 22, maxLines: 1 } : { width: 100, height: 60, maxLines: 2 });

  const cta = "flex h-[50px] items-center justify-center whitespace-nowrap rounded-full px-5 text-headline transition-transform duration-150 ease-out active:scale-[0.98]";
  const solid = { backgroundColor: paper.ink, color: flip };
  const enter = (
    <Link href="/week/enter" className={cta} style={solid}>
      Enter a fit
    </Link>
  );

  return (
    <section
      aria-label="Fit of the week"
      className="overflow-clip"
      style={{ backgroundColor: paper.hex, color: paper.ink }}
    >
      <div className="mx-auto flex h-[calc(100dvh-var(--tabbar-h)-env(safe-area-inset-bottom))] min-h-[470px] w-full max-w-[480px] flex-col px-4 pb-2 pt-[env(safe-area-inset-top)]">
        <div className="flex h-11 shrink-0 items-center justify-between">
          <BackButton href="/today" className="text-current [&>span]:sr-only" />
          <p className="text-headline">Fit of the week</p>
          <p className="min-w-11 text-right text-subhead font-semibold">{page.left}</p>
        </div>
        <div className="@container shrink-0">
          <SetType as="h1" set={title} per={100} label={theme.title} />
        </div>
        <p className="mt-1.5 shrink-0 text-subhead">{theme.brief}</p>

        {fighting ? (
          <Duel week={page.week} duel={duel} backdrop={paper.id}>
            {mine ? (
              <a href="#standings" className={cta} style={solid}>
                {mine.hidden ? "Off the board" : mine.rank ? `You're ${ordinal(mine.rank)}` : "You're in"}
              </a>
            ) : page.out ? (
              <a href="#standings" className={cta} style={solid}>
                Standings
              </a>
            ) : (
              enter
            )}
          </Duel>
        ) : (
          <Rest page={page} duel={duel} enter={page.out ? null : enter} cta={cta} solid={solid} />
        )}
        <p className="shrink-0 pb-1 text-center text-footnote tabular-nums">
          {fighting ? (
            duel.judged ? (
              <>
                {duel.judged} judged, {duel.left.toLocaleString("en-US")} to go.{" "}
                <a href="#standings" className="-my-3 inline-block py-3 font-semibold underline underline-offset-2">
                  Standings
                </a>
              </>
            ) : (
              "Tap the one you'd rather wear"
            )
          ) : (
            entries > 0 && `${entries} ${entries === 1 ? "fit" : "fits"} in so far`
          )}
        </p>
      </div>
    </section>
  );
}

/** Nothing to judge: say why, and show the clothes that go with it. */
function Rest({
  page,
  duel,
  enter,
  cta,
  solid,
}: {
  page: WeekPage;
  duel: ReturnType<typeof useDuel>;
  enter: ReactNode;
  cta: string;
  solid: { backgroundColor: string; color: string };
}) {
  const { mine, waiting, idea, entries, standings, theme } = page;
  const outline = `${cta} border-2 border-current`;

  if (!duel.dry && !duel.capped) {
    return (
      <Scene title={duel.offline ? "No connection." : "Dealing the next two."} body={duel.offline ? "Your picks are kept. We'll keep trying." : undefined} backdrop={theme.backdrop}>
        {duel.offline ? (
          <button type="button" className={cta} style={solid} onClick={() => void duel.retry()}>
            Try again
          </button>
        ) : null}
      </Scene>
    );
  }

  const share = mine && !mine.hidden ? (
    <button type="button" className={cta} style={solid} onClick={() => void shareEntry(mine.fit, `My fit for ${theme.title}. Would you wear it?`)}>
      Share my fit
    </button>
  ) : null;

  if (duel.judged > 0 || duel.skipped > 0) {
    const leader = standings[0];
    return (
      <Scene
        title={duel.capped ? "Enough for today." : "That's everyone."}
        body={
          duel.capped
            ? `You judged ${duel.judged} pairs this week. More tomorrow.`
            : `You judged ${duel.judged} ${duel.judged === 1 ? "pair" : "pairs"}. New fits show up as people enter.`
        }
        pieces={leader?.fit.pieces ?? duel.favorite?.pieces ?? mine?.fit.pieces}
        backdrop={theme.backdrop}
        caption={leader ? `Leading: ${leader.fit.byline ? `${leader.fit.byline}, ` : ""}${recordOf(leader)}` : duel.favorite ? "Your last pick" : undefined}
      >
        {duel.skipped ? (
          <button type="button" className={outline} onClick={duel.revisit}>
            {duel.skipped === 1 ? "See the one I skipped" : `See the ${duel.skipped} I skipped`}
          </button>
        ) : (
          <a href="#standings" className={outline}>
            Standings
          </a>
        )}
        {share ?? (mine ? null : enter)}
      </Scene>
    );
  }

  if (mine?.hidden) {
    return (
      <Scene title="Off the board." body="Several people reported your fit, so nobody sees it." pieces={mine.fit.pieces} backdrop={theme.backdrop}>
        <a href="#standings" className={cta} style={solid}>
          What now
        </a>
      </Scene>
    );
  }
  if (mine) {
    return (
      <Scene
        title={entries <= 1 ? "First one in." : "One rival so far."}
        body={entries <= 1 ? "Now it needs a rival. Send it to someone with a better closet." : "Duels start for you with the next entry. Know anyone?"}
        pieces={mine.fit.pieces}
        backdrop={theme.backdrop}
      >
        {share}
      </Scene>
    );
  }
  if (page.out) {
    return <Scene title="You're out this week." body="You withdrew a fit people had seen. The next theme starts Monday." backdrop={theme.backdrop} />;
  }
  if (waiting) {
    return (
      <Scene title="One fit, no rival." body="It takes two for a duel. Got something better?" pieces={waiting.pieces} backdrop={theme.backdrop}>
        {enter}
      </Scene>
    );
  }
  return (
    <Scene
      title="Nobody is in yet."
      body={idea ? "Your closet has this one ready. Be the first." : "Be the first."}
      pieces={idea?.pieces}
      backdrop={theme.backdrop}
    >
      {enter}
    </Scene>
  );
}

function Scene({
  title,
  body,
  pieces,
  backdrop,
  caption,
  children,
}: {
  title: string;
  body?: string;
  pieces?: readonly DrawablePiece[] | null;
  backdrop: string;
  caption?: string;
  children?: ReactNode;
}) {
  return (
    <>
      {pieces ? <Cutout pieces={pieces} backdrop={backdrop} enter className="my-3" /> : <div className="flex-1" />}
      {caption ? <p className="shrink-0 text-center text-footnote font-semibold">{caption}</p> : null}
      <div className="shrink-0 pb-3 pt-2 text-center" role="status">
        <h2 className="text-title-2">{title}</h2>
        {body ? <p className="mx-auto mt-0.5 max-w-[34ch] text-balance text-subhead">{body}</p> : null}
      </div>
      <div className="flex shrink-0 gap-3 pb-1 [&>*]:flex-1">{children}</div>
    </>
  );
}
