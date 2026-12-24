import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PaperBar } from "@/components/log/PaperBar";
import { shortDay } from "@/components/log/dates";
import { LookActions } from "@/components/looks/LookActions";
import { FitSheet, OutfitPieceList, ScoreBadge, ScoreBreakdown, backdropOf, outfitMeta } from "@/components/outfit";
import { BackButton, Screen } from "@/components/shell";
import { blocksForSlots, isOccasionId, scoreFit } from "@/domain";
import { fitKey } from "@/domain/log";
import { listBlocks } from "@/server/blocks-queries";
import { getFitLog } from "@/server/log-queries";
import { getLook } from "@/server/looks-queries";
import { getStyle } from "@/server/styles-queries";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const look = await getLook(id);
  return { title: look ? look.name : "Look" };
}

export default async function LookDetailPage({ params }: Props) {
  const { id } = await params;
  const look = await getLook(id);
  if (!look) notFound();

  // Archived pieces are included so a look keeps rendering after a piece leaves the closet.
  const [blocks, style, log] = await Promise.all([
    listBlocks({ includeArchived: true }),
    look.styleId ? getStyle(look.styleId) : Promise.resolve(null),
    getFitLog(),
  ]);

  const pieces = blocksForSlots(look.slots, new Map(blocks.map((block) => [block.id, block])));
  const paper = backdropOf(pieces);
  const occasion = look.occasion && isOccasionId(look.occasion) ? look.occasion : undefined;
  const score = scoreFit(pieces, { occasion, weather: look.weather });
  const meta = outfitMeta({ occasion: look.occasion, styleName: style?.name, weather: look.weather });

  const key = fitKey(look.slots);
  const wornDays = [...new Set(log.fits.filter((fit) => fitKey(fit.slots) === key).map((fit) => fit.day))];
  const worn =
    wornDays.length === 0
      ? "Not worn yet."
      : wornDays.length === 1
        ? `Worn once, on ${shortDay(wornDays[0])}.`
        : `Worn on ${wornDays.length} days, last on ${shortDay(wornDays[0])}.`;

  return (
    <Screen hasBottomBar>
      <PaperBar
        title={look.name}
        ink={paper.ink}
        early={150}
        leading={<BackButton href="/looks" label="Looks" className="text-current" />}
      >
        <div
          className="overflow-hidden rounded-b-[28px] pt-[calc(env(safe-area-inset-top)+36px)]"
          style={{ backgroundColor: paper.hex, color: paper.ink }}
        >
          <FitSheet pieces={pieces} backdrop={paper.id} enter className="rounded-none" />
          <div className="flex items-end justify-between gap-4 px-4 pb-5 pt-2">
            <div className="min-w-0">
              <h1 className={look.name.length > 22 ? "text-title-1 text-balance" : "text-large-title text-balance"}>{look.name}</h1>
              {meta ? <p className="mt-1 text-subhead text-pretty">{meta}</p> : null}
            </div>
            <ScoreBadge score={score.total} className="shrink-0 text-[60px] leading-[0.8]" />
          </div>
        </div>
      </PaperBar>

      <div className="space-y-7 pt-5">
        <div className="space-y-2 px-4 text-body">
          {look.why ? <p className="text-pretty">{look.why}</p> : null}
          {look.tip ? <p className="text-label-2">{look.tip}</p> : null}
          <p className="text-label-2">{worn}</p>
        </div>

        <section className="px-4">
          <h2 className="text-title-2">{score.verdict}</h2>
          <ScoreBreakdown score={score} className="mt-3 rounded-xl bg-card p-4" />
        </section>

        <section>
          <h2 className="px-4 text-title-2">Pieces</h2>
          <OutfitPieceList blocks={blocks} slots={look.slots} className="mx-4 mt-3" />
        </section>

        <LookActions look={look} blocks={blocks} streak={log.streak} wornToday={wornDays[0] === log.today} />
      </div>
    </Screen>
  );
}
