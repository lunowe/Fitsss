import type { Metadata } from "next";

import { EntryCard } from "@/components/week/EntryCard";
import { LastWinner } from "@/components/week/LastWinner";
import { Standings } from "@/components/week/Standings";
import { WeekStage } from "@/components/week/WeekStage";
import { MIN_DUELS } from "@/domain";
import { FIRST_DEAL, getWeekPage } from "@/server/week-queries";

export const metadata: Metadata = { title: "Fit of the week" };

export default async function WeekPage() {
  const page = await getWeekPage();
  return (
    <div className={page.lastWeek ? undefined : "pb-[calc(var(--tabbar-h)+env(safe-area-inset-bottom))]"}>
      <WeekStage key={page.week} page={page} firstDeal={FIRST_DEAL} />
      <div id="standings" className="mx-auto w-full max-w-[480px] scroll-mt-4 px-4 py-8">
        {page.mine ? (
          <div className="mb-9">
            <EntryCard week={page.week} themeTitle={page.theme.title.toLowerCase()} mine={page.mine} />
          </div>
        ) : null}
        <h2 className="text-title-1">Standings</h2>
        <Standings standings={page.standings} />
        <p className="mt-5 text-footnote text-label-2">
          Ranks count from {MIN_DUELS} duels. Next Monday’s theme: {page.nextTheme.title.toLowerCase()}. {page.nextTheme.brief}
        </p>
      </div>
      {page.lastWeek ? <LastWinner {...page.lastWeek} /> : null}
    </div>
  );
}
