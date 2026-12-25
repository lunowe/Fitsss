"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Loader2, Plus, Share } from "lucide-react";
import { toast } from "sonner";

import { FitSheet, OutfitPieceList, OutfitSheet, backdropOf } from "@/components/outfit";
import { Sheet } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { blocksForSlots, getOccasion, type Block } from "@/domain";
import { distinctFits, fitsByDay, monthGrid, shiftMonth, type Streak, type WornFit } from "@/domain/log";
import { cn } from "@/lib/utils";

import { StreakNumber } from "./StreakNumber";
import { WEEKDAYS, longDay, monthName } from "./dates";

function StreakHeader({ streak, hasLog }: { streak: Streak; hasLog: boolean }) {
  const { current, best, wornToday } = streak;

  if (!hasLog) {
    return (
      <div className="px-4">
        <h2 className="text-title-1 text-balance">Wear a fit, fill a square</h2>
        <p className="mt-1.5 text-callout text-label-2">
          Tap Wear today on any fit. The month fills up with what you actually wore.
        </p>
        <Button className="mt-4 w-full" asChild>
          <Link href="/today">Wear something</Link>
        </Button>
      </div>
    );
  }

  const invite = (rest: string) => (
    <Link href="/today" className="-my-2 block py-2 active:opacity-60">
      <span className="font-semibold text-tint">Wear something</span> {rest}
    </Link>
  );

  let line: ReactNode;
  if (wornToday) line = current >= best ? "Your best run yet." : `Your best run is ${best}.`;
  else if (current === 0) line = invite(`today to start again. Your best run is ${best}.`);
  else line = invite(current >= best ? "today for a new best." : `today to make it ${current + 1}.`);

  return (
    <div className="flex items-end gap-4 px-4">
      <StreakNumber days={current} className="-mb-[3px] -ml-1 text-[clamp(80px,28.7vw,112px)] leading-[0.76]" />
      <div className="min-w-0 flex-1 pb-0.5">
        <p className="text-title-3">{current === 1 ? "day in a row" : "days in a row"}</p>
        <div className="mt-0.5 text-subhead text-label-2">{line}</div>
      </div>
    </div>
  );
}

const tileBase =
  "relative block aspect-[4/6.1] w-full overflow-hidden rounded-[10px] text-left outline-offset-1 transition-transform duration-150 ease-out";
const dayNumber = "absolute left-[5px] top-[3px] z-50 text-[11px] font-semibold leading-[14px] tabular-nums";

/** One day of the month: that day's fit on its own paper. */
function DayTile({
  day,
  today,
  since,
  fits,
  byId,
  index,
  onOpen,
}: {
  day: string;
  today: string;
  /** The first day in the log. Nothing before it was missed. */
  since: string;
  fits: WornFit[];
  byId: Map<string, Block>;
  index: number;
  onOpen: (day: string) => void;
}) {
  const number = Number(day.slice(8));
  const isToday = day === today;

  if (fits.length) {
    const pieces = blocksForSlots(fits[0].slots, byId);
    const paper = backdropOf(pieces);
    return (
      <button
        type="button"
        onClick={() => onOpen(day)}
        aria-label={`${longDay(day)}, ${fits[0].name}`}
        className={cn(
          tileBase,
          "animate-in fade-in zoom-in-75 duration-300 ease-out fill-mode-both motion-reduce:animate-none active:scale-95",
          isToday && "outline-2 outline-label",
        )}
        style={{ backgroundColor: paper.hex, color: paper.ink, animationDelay: `${index * 14}ms` }}
      >
        <span className={dayNumber}>{number}</span>
        {fits.length > 1 ? (
          <span className="absolute right-[5px] top-[3px] z-50 text-[11px] font-semibold leading-[14px]">+{fits.length - 1}</span>
        ) : null}
        <FitSheet pieces={pieces} backdrop={paper.id} className="absolute inset-x-0 bottom-0 rounded-none [&_path]:[stroke-width:0.5px]" />
      </button>
    );
  }

  if (isToday) {
    return (
      <Link href="/today" aria-label="Today, nothing worn yet. Wear something." className={cn(tileBase, "bg-ink text-ink-fg active:scale-95")}>
        <span className={dayNumber}>{number}</span>
        <Plus size={22} strokeWidth={2.5} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/3" aria-hidden />
      </Link>
    );
  }

  const open = day > today || day < since;
  return (
    <div className={cn(tileBase, !open && "bg-fill")}>
      <span className={cn(dayNumber, "font-medium text-label-2")}>{number}</span>
    </div>
  );
}

function NavButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-11 items-center justify-center rounded-full text-label transition-[background-color,opacity] duration-150 active:bg-fill disabled:text-label-3"
    >
      {children}
    </button>
  );
}

/** Every fit worn, as a month of papers. */
export function FitLogView({
  today,
  fits,
  streak,
  blocks,
  lookIds,
}: {
  today: string;
  /** Latest first. */
  fits: WornFit[];
  streak: Streak;
  /** The closet including archived pieces, so old fits stay whole. */
  blocks: Block[];
  /** Looks that still have a page to open. */
  lookIds: string[];
}) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const picture = useRef<{ key: string; file: File } | null>(null);

  const byId = useMemo(() => new Map(blocks.map((block) => [block.id, block])), [blocks]);
  const byDay = useMemo(() => fitsByDay(fits), [fits]);
  const thisMonth = today.slice(0, 7);
  const since = fits.at(-1)?.day ?? today;
  const firstMonth = since.slice(0, 7);

  const inMonth = fits.filter((fit) => fit.day.startsWith(month));
  const daysLogged = new Set(inMonth.map((fit) => fit.day)).size;
  const different = distinctFits(inMonth);
  const summary = `${daysLogged} ${daysLogged === 1 ? "day" : "days"}, ${different} different ${different === 1 ? "fit" : "fits"}`;
  const openFits = openDay ? (byDay.get(openDay) ?? []) : [];

  async function shareMonth() {
    if (drawing) return;
    setDrawing(true);
    try {
      let file = picture.current?.key === `${month} ${summary}` ? picture.current.file : null;
      if (!file) {
        const { monthImage } = await import("./monthImage");
        file = await monthImage(month, byDay, byId, summary);
        picture.current = { key: `${month} ${summary}`, file };
      }
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
      } else {
        const href = URL.createObjectURL(file);
        const link = document.createElement("a");
        link.href = href;
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(href), 10_000);
        toast("Picture saved");
      }
    } catch (cause) {
      const reason = cause instanceof DOMException ? cause.name : "";
      // Drawing took long enough that the browser wants a fresh tap; the picture is kept.
      if (reason === "NotAllowedError") toast("Picture ready. Tap Share once more.");
      // Closing the share sheet is not a failure.
      else if (reason !== "AbortError") toast("Could not make the picture. Try again.");
    } finally {
      setDrawing(false);
    }
  }

  return (
    <div className="pt-5">
      <StreakHeader streak={streak} hasLog={fits.length > 0} />

      <section className="mt-6" aria-label={monthName(month)}>
        <div className="flex items-center justify-between pl-4 pr-1.5">
          <div>
            <h2 className="text-title-2">{monthName(month)}</h2>
            <p className="text-footnote text-label-2">
              {daysLogged === 0 ? "Nothing logged" : summary}
            </p>
          </div>
          <div className="flex">
            <NavButton label="Previous month" disabled={month <= firstMonth} onClick={() => setMonth(shiftMonth(month, -1))}>
              <ChevronLeft size={24} strokeWidth={2.25} aria-hidden />
            </NavButton>
            <NavButton label="Next month" disabled={month >= thisMonth} onClick={() => setMonth(shiftMonth(month, 1))}>
              <ChevronRight size={24} strokeWidth={2.25} aria-hidden />
            </NavButton>
          </div>
        </div>

        <div className="mt-2 px-2">
          <div className="grid grid-cols-7 gap-[3px] pb-1" aria-hidden>
            {WEEKDAYS.map((name) => (
              <span key={name} className="text-center text-caption font-medium text-label-2">
                {name[0]}
              </span>
            ))}
          </div>
          <div key={month} className="grid grid-cols-7 gap-[3px]">
            {monthGrid(month)
              .flat()
              .map((day, index) =>
                day ? (
                  <DayTile
                    key={day}
                    day={day}
                    today={today}
                    since={since}
                    fits={byDay.get(day) ?? []}
                    byId={byId}
                    index={index}
                    onOpen={(next) => {
                      setOpenDay(next);
                      setSheetOpen(true);
                    }}
                  />
                ) : (
                  <span key={`gap-${index}`} aria-hidden />
                ),
              )}
          </div>
        </div>

        {daysLogged ? (
          <div className="px-4 pt-5">
            <Button variant="secondary" className="w-full" onClick={() => void shareMonth()} disabled={drawing}>
              {drawing ? (
                <Loader2 size={20} strokeWidth={2} className="animate-spin motion-reduce:animate-none" aria-hidden />
              ) : (
                <Share size={20} strokeWidth={2} aria-hidden />
              )}
              Share {monthName(month).split(" ")[0]}
            </Button>
          </div>
        ) : null}
      </section>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen} title={openDay ? longDay(openDay) : undefined}>
        <div className="space-y-8 pb-2 pt-1">
          {openFits.map((fit) => {
            const occasion = fit.occasion ? getOccasion(fit.occasion)?.label : undefined;
            return (
              <article key={fit.id}>
                <OutfitSheet blocks={blocks} slots={fit.slots} enter />
                <h3 className="mt-3 text-title-3">{fit.name}</h3>
                {occasion ? <p className="text-subhead text-label-2">{occasion}</p> : null}
                <OutfitPieceList blocks={blocks} slots={fit.slots} className="mt-3 bg-card-2" />
                {fit.lookId && lookIds.includes(fit.lookId) ? (
                  <Button variant="secondary" className="mt-3 w-full" asChild>
                    <Link href={`/looks/${fit.lookId}`}>Open in Looks</Link>
                  </Button>
                ) : null}
              </article>
            );
          })}
        </div>
      </Sheet>
    </div>
  );
}
