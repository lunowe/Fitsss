import type { Metadata } from "next";
import Link from "next/link";
import { LayoutGrid } from "lucide-react";

import { InspoGrid } from "@/components/inspo/InspoGrid";
import { FitLogView } from "@/components/log/FitLogView";
import { LooksTabs, type LooksTab } from "@/components/looks/LooksTabs";
import { OutfitCard, outfitMeta } from "@/components/outfit";
import { EmptyState, Screen } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { listBlocks } from "@/server/blocks-queries";
import { listInspos } from "@/server/inspo-queries";
import { getFitLog } from "@/server/log-queries";
import { listLooks } from "@/server/looks-queries";
import { listStyles } from "@/server/styles-queries";

export const metadata: Metadata = {
  title: "Looks",
};

type Props = { searchParams: Promise<{ tab?: string | string[] }> };

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default async function LooksPage({ searchParams }: Props) {
  const { tab } = await searchParams;
  const initialTab: LooksTab = tab === "log" || tab === "inspo" ? tab : "saved";

  // Archived pieces are included so a look keeps rendering after a piece leaves the closet.
  const [looks, inspos, styles, log, blocks] = await Promise.all([
    listLooks(),
    listInspos(),
    listStyles(),
    getFitLog(),
    listBlocks({ includeArchived: true }),
  ]);
  const daysLogged = new Set(log.fits.map((fit) => fit.day)).size;

  const saved =
    looks.length === 0 ? (
      <EmptyState
        icon={LayoutGrid}
        title="No saved looks"
        body="Fits you save or wear from Today land here."
        action={
          <Button className="w-full" asChild>
            <Link href="/today">Find a fit</Link>
          </Button>
        }
      />
    ) : (
      <div className="grid grid-cols-2 gap-x-3 gap-y-5 px-4 pt-2">
        {looks.map((look) => (
          <OutfitCard
            key={look.id}
            blocks={blocks}
            slots={look.slots}
            name={look.name}
            meta={outfitMeta({ occasion: look.occasion, weather: look.weather })}
            href={`/looks/${look.id}`}
          />
        ))}
      </div>
    );

  return (
    <Screen>
      <LooksTabs
        key={initialTab}
        initialTab={initialTab}
        subtitles={{
          saved: looks.length ? count(looks.length, "fit saved", "fits saved") : "Nothing saved yet",
          log: daysLogged ? count(daysLogged, "day logged", "days logged") : "What you wore, day by day",
          inspo: inspos.length ? count(inspos.length, "picture", "pictures") : "Pictures to dress like",
        }}
        saved={saved}
        log={
          <FitLogView
            today={log.today}
            fits={log.fits}
            streak={log.streak}
            blocks={blocks}
            lookIds={looks.map((look) => look.id)}
          />
        }
        inspo={<InspoGrid inspos={inspos} styles={styles.map((style) => ({ id: style.id, name: style.name }))} />}
      />
    </Screen>
  );
}
