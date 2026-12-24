import type { Metadata } from "next";
import Link from "next/link";
import { Sun } from "lucide-react";

import { EmptyState, LargeTitleHeader, Screen } from "@/components/shell";
import { TodayScreen } from "@/components/today/TodayScreen";
import { Button } from "@/components/ui/button";
import { seasonalWeather } from "@/domain";
import { dayKey } from "@/lib/day";
import { getTimeZone } from "@/lib/timezone";
import { listBlocks } from "@/server/blocks-queries";
import { getFitLog } from "@/server/log-queries";
import { getLatestGeneration } from "@/server/generations-queries";
import { listStyles } from "@/server/styles-queries";
import { getTasteCounts } from "@/server/taste-queries";
import { getWeekBanner } from "@/server/week-queries";

export const metadata: Metadata = {
  title: "Today",
};

type Props = { searchParams: Promise<{ pin?: string | string[] }> };

/** "Tuesday 2 September", in the user's own time zone. */
function dateInWords(now: Date, timeZone: string): string {
  return now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone });
}

export default async function TodayPage({ searchParams }: Props) {
  const { pin } = await searchParams;
  const [blocks, styles, latest, timeZone, log, week] = await Promise.all([
    listBlocks(),
    listStyles(),
    getLatestGeneration(),
    getTimeZone(),
    getFitLog(),
    getWeekBanner(),
  ]);
  const now = new Date();
  const fresh = latest !== null && dayKey(new Date(latest.createdAt), timeZone) === dayKey(now, timeZone);

  // A pin is only honoured when it is a piece the user still owns.
  const pinId = Array.isArray(pin) ? pin[0] : pin;
  const pinnedBlock = pinId ? (blocks.find((block) => block.id === pinId) ?? null) : null;

  const taste = await getTasteCounts(null);

  // Nothing can be generated without shoes and either a top and a bottom or a
  // full-body piece — the same floor the generator enforces.
  const has = (category: string) => blocks.some((block) => block.category === category);
  const wearable = has("footwear") && ((has("top") && has("bottom")) || has("fullbody"));

  return (
    <Screen hasBottomBar={wearable}>
      <LargeTitleHeader title="Today" subtitle={dateInWords(now, timeZone)} />

      {wearable ? (
        <TodayScreen
          blocks={blocks}
          styles={styles.map((style) => ({ id: style.id, name: style.name }))}
          latest={latest}
          fresh={fresh}
          season={seasonalWeather(now, timeZone)}
          pinnedBlock={pinnedBlock}
          tasteEvents={taste.events}
          streak={log.streak}
          week={week}
        />
      ) : (
        <EmptyState
          icon={Sun}
          title="Your closet comes first"
          body="Add a top, a bottom and a pair of shoes, and there will be a fit here every morning."
          action={
            <Button className="w-full" asChild>
              <Link href={blocks.length ? "/closet/add" : "/welcome"}>{blocks.length ? "Add pieces" : "Fill my closet"}</Link>
            </Button>
          }
        />
      )}
    </Screen>
  );
}
