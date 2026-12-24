import Link from "next/link";

import { FillNumber } from "@/components/log/FillNumber";
import { StreakNumber } from "@/components/log/StreakNumber";
import { Silhouette, silhouetteOf } from "@/components/silhouettes";
import { backdropFor, countFits, type Block } from "@/domain";
import {
  closetPalette,
  missingForFirstFit,
  missingPieceWords,
  shortLabel,
  type PaletteShare,
  type PieceWear,
  type Streak,
} from "@/domain/log";
import { sentenceCase } from "@/components/closet/labels";

/** The closet's colours, each as wide as the number of pieces wearing it. */
function PaletteStrip({ palette }: { palette: PaletteShare[] }) {
  const lead = palette.slice(0, 3).map((color) => color.name.toLowerCase());
  return (
    <div className="flex h-14 w-full" role="img" aria-label={`Closet colors, mostly ${lead.join(", ")}`}>
      {palette.map((color) => (
        <span key={color.hex} style={{ flexGrow: color.pieces, backgroundColor: color.hex }} />
      ))}
    </div>
  );
}

/** A few garments for a closet that has none yet. */
const STARTER_DRAWINGS = [
  { typeId: "t-shirt", fit: "relaxed", color: "#ffffff" },
  { typeId: "jeans", fit: "straight", color: "#4c6d9c" },
  { typeId: "sneakers", variant: "high-top", color: "#c8322b" },
];

/**
 * The closet as a poster, built to be screenshotted: what it can do, what works
 * hardest in it, and what colour it is. Every figure is counted, and any part
 * without data behind it leaves the page.
 */
export function ClosetPoster({
  firstName,
  blocks,
  top,
  streak,
}: {
  firstName: string;
  /** Active pieces only. */
  blocks: Block[];
  top: { block: Block; wear: PieceWear } | null;
  streak: Streak;
}) {
  const palette = closetPalette(blocks);
  const pieces = blocks.reduce((sum, block) => sum + Math.max(1, block.quantity), 0);
  const fits = countFits(blocks);
  const missing = missingForFirstFit(blocks);
  const hero = top?.block ?? blocks.find((block) => block.category !== "accessory") ?? blocks[0];
  const paper = hero
    ? backdropFor([hero.color.hex, ...palette.slice(0, 2).map((color) => color.hex)], hero.id)
    : backdropFor(STARTER_DRAWINGS.map((drawing) => drawing.color));
  const title = firstName ? `${firstName}’s closet` : "Your closet";
  const inverse = paper.ink === "#000000" ? "#ffffff" : "#000000";

  return (
    <section
      className="overflow-hidden rounded-b-[28px] pt-[calc(env(safe-area-inset-top)+20px)]"
      style={{ backgroundColor: paper.hex, color: paper.ink }}
    >
      <h1 className="px-4 text-title-1 text-balance [overflow-wrap:anywhere]">{title}</h1>

      {!hero ? (
        <div className="px-4 pb-6 pt-3">
          <p className="max-w-[30ch] text-body">
            Add a top, a bottom and some shoes, and this fills up with what they can do.
          </p>
          <div className="my-8 flex h-44 items-center justify-between gap-3" aria-hidden>
            {STARTER_DRAWINGS.map((drawing) => (
              <Silhouette key={drawing.typeId} {...drawing} width="31%" height="100%" />
            ))}
          </div>
          <Link
            href="/closet/add"
            className="flex h-[50px] items-center justify-center rounded-full text-headline transition-transform duration-150 ease-out active:scale-[0.98]"
            style={{ backgroundColor: paper.ink, color: inverse }}
          >
            Add your first pieces
          </Link>
        </div>
      ) : (
        <>
          {fits > 0 ? (
            <div className="px-4 pt-4">
              <p className="text-headline">
                {pieces} {pieces === 1 ? "piece makes" : "pieces make"}
              </p>
              <FillNumber value={fits} maxSize={36} className="mt-2" />
              <p className="mt-2.5 text-headline">different {fits === 1 ? "fit" : "fits"}</p>
            </div>
          ) : (
            <div className="px-4 pt-3">
              <p className="text-title-3">
                {pieces} {pieces === 1 ? "piece" : "pieces"} so far
              </p>
              {missing ? (
                <Link href="/closet/add" className="mt-1 inline-block py-2 text-body underline underline-offset-4">
                  Add {missingPieceWords(missing)} to make a fit
                </Link>
              ) : null}
            </div>
          )}

          <div className="flex h-[272px] items-center justify-center px-6 py-4">
            <span className="block h-full w-full -rotate-6">
              <Silhouette {...silhouetteOf(hero)} width="100%" height="100%" title={hero.label} className="block" />
            </span>
          </div>

          {top || streak.current > 0 ? (
            <div className="flex items-end justify-between gap-4 px-4 pb-5">
              {top ? (
                <div className="min-w-0">
                  <p className="text-subhead">Most worn</p>
                  <p className="text-title-3">{top.block.nickname ?? sentenceCase(shortLabel(top.block))}</p>
                  <p className="text-subhead">
                    {top.wear.days} {top.wear.days === 1 ? "day" : "days"} out
                  </p>
                </div>
              ) : null}
              {streak.current > 0 ? (
                <Link href="/looks?tab=log" className="shrink-0 text-right active:opacity-70">
                  <StreakNumber days={streak.current} className="block text-[56px] leading-[0.8]" />
                  <span className="mt-2 block text-subhead">{streak.current === 1 ? "day in a row" : "days in a row"}</span>
                </Link>
              ) : null}
            </div>
          ) : (
            <p className="px-4 pb-5 text-subhead">Wear a few fits and your hardest-working piece takes this spot.</p>
          )}

          <PaletteStrip palette={palette} />
        </>
      )}
    </section>
  );
}
