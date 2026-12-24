"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { ChevronsRight, Flag } from "lucide-react";
import { toast } from "sonner";

import { FitSheet } from "@/components/outfit";
import { Sheet } from "@/components/shell";
import { MIN_DUELS, getBackdrop } from "@/domain";
import { cn } from "@/lib/utils";
import { reportEntry } from "@/server/week";
import type { Fighter, Pair } from "@/server/week-queries";

import { LooseFit, boxOf } from "./Cutout";
import { keyOf, refOf, type useDuel } from "./useDuel";
import css from "./week.module.css";

/** A second tap this soon was meant for the pair that just left. */
const SETTLE_MS = 260;
/** How long the outgoing pair has the paper to itself. The winner's corner takes a little longer to clear. */
const CLEAR_MS = 220;
const WINNER_CLEAR_MS = 330;
/** Until the last trace of it, the winner's record, is gone. */
const GONE_MS = 900;

const buzz = (pattern: number | number[]) => {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Not every browser allows it, and nothing depends on it.
  }
};

interface Leaving {
  key: string;
  pair: Pair;
  /** The side that was picked, or null when the pair was skipped. */
  won: 0 | 1 | null;
}

/** Everything the arena needs to size a pair, as custom properties. */
function fieldOf(pair: Pair) {
  const [a, b] = pair.sides.map((fighter) => boxOf(fighter.pieces));
  return { "--w1": a.w, "--h1": a.h, "--w2": b.w, "--h2": b.h } as CSSProperties;
}

const labelOf = (fighter: Fighter) => fighter.pieces.map((p) => p.label).join(", ");

/** How the winner has been doing, this pick included. Never shown before the pick. */
function resultOf({ wins, duels }: Fighter): { big: string; small: string; stretch: number } {
  const [won, of] = [wins + 1, duels + 1];
  if (of < MIN_DUELS) return { big: `${won}`, small: won === 1 ? "first win" : "wins so far", stretch: 118 };
  const rate = Math.round((won / of) * 100);
  return { big: `${rate}%`, small: `won ${won} of ${of}`, stretch: 58 + rate * 0.8 };
}

/**
 * Two fits on this week's paper. Tap the one you would rather wear: it grows,
 * the other falls off, and the next two are already landing.
 */
export function Duel({ week, duel, backdrop, children }: { week: string; duel: ReturnType<typeof useDuel>; backdrop: string; children: ReactNode }) {
  const { pick, skip, drop } = duel;
  const pair = duel.queue[0];
  const [leaving, setLeaving] = useState<Leaving | null>(null);
  const [reporting, setReporting] = useState(false);
  const last = useRef(0);
  const field = useRef<HTMLDivElement>(null);

  const leave = useCallback((gone: Pair | null, won: 0 | 1 | null) => {
    if (!gone) return;
    last.current = performance.now();
    setLeaving({ key: keyOf(gone), pair: gone, won });
  }, []);
  const settled = () => performance.now() - last.current > SETTLE_MS;

  const choose = useCallback(
    (side: 0 | 1) => {
      if (!settled()) return;
      buzz(12);
      leave(pick(side), side);
    },
    [leave, pick],
  );
  /** A tap between the two still means one of them: the nearer one. */
  function chooseNearest(e: MouseEvent) {
    const away = [...(field.current?.children ?? [])].map((el) => {
      const box = el.getBoundingClientRect();
      const [dx, dy] = [Math.max(box.left - e.clientX, 0, e.clientX - box.right), Math.max(box.top - e.clientY, 0, e.clientY - box.bottom)];
      return Math.hypot(dx, dy);
    });
    choose(away[1] < away[0] ? 1 : 0);
  }
  const pass = useCallback(() => {
    if (settled()) leave(skip(), null);
  }, [leave, skip]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || e.repeat) return;
      if ((e.target as HTMLElement).closest("input, textarea, select, [role=dialog]")) return;
      const side = ({ ArrowLeft: 0, ArrowRight: 1, "1": 0, "2": 1 } as const)[e.key];
      if (side !== undefined) choose(side);
      else if (e.key === "s") pass();
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choose, pass]);

  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setLeaving(null), GONE_MS);
    return () => clearTimeout(timer);
  }, [leaving]);

  async function report(fighter: Fighter) {
    setReporting(false);
    const ref = refOf(pair);
    leave(pair, null);
    drop(fighter.id);
    toast("Reported. You will not see it again.");
    try {
      const result = await reportEntry({ week, entryId: fighter.id, pair: ref });
      if (!result.ok) toast(result.errors[0]);
    } catch {
      toast("No connection. The report was not sent.");
    }
  }

  if (!pair) return null;
  return (
    <>
      <div className={cn(css.arena, "min-h-0 flex-1 cursor-pointer touch-manipulation")} onClick={chooseNearest}>
        <div ref={field} className={css.field} style={fieldOf(pair)}>
          {([0, 1] as const).map((side) => (
            <button
              key={side}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                choose(side);
              }}
              aria-label={`Wear this one: ${labelOf(pair.sides[side])}`}
              className={cn(side ? css.second : css.first, "cursor-pointer rounded-2xl outline-offset-4 focus-visible:outline-current")}
            >
              <span
                key={keyOf(pair)}
                className={cn(css.land, "absolute inset-0 block transition-transform duration-150 ease-out [button:active>&]:scale-[0.96]")}
                style={{ "--wait": leaving ? `${leaving.won === side ? WINNER_CLEAR_MS : CLEAR_MS}ms` : `${side * 90}ms` } as CSSProperties}
              >
                <LooseFit pieces={pair.sides[side].pieces} backdrop={backdrop} enter />
              </span>
            </button>
          ))}
        </div>
        {leaving ? <Outgoing key={leaving.key} pair={leaving.pair} won={leaving.won} backdrop={backdrop} /> : null}
      </div>

      <div className="relative z-10 flex shrink-0 items-center justify-between gap-3">
        <button
          type="button"
          onClick={pass}
          className="flex h-[50px] min-w-[64px] items-center gap-1 text-subhead font-semibold transition-transform duration-150 ease-out active:scale-95"
        >
          <ChevronsRight size={20} strokeWidth={2.2} aria-hidden />
          Skip
        </button>
        {children}
        <button
          type="button"
          onClick={() => setReporting(true)}
          aria-label="Report one of these"
          className="flex h-[50px] min-w-[64px] items-center justify-end pr-1 transition-transform duration-150 ease-out active:scale-95"
        >
          <Flag size={20} strokeWidth={2.2} aria-hidden />
        </button>
      </div>

      <p className="sr-only" aria-live="polite">
        {`${duel.judged} judged. First: ${labelOf(pair.sides[0])}. Second: ${labelOf(pair.sides[1])}.`}
      </p>

      <Sheet open={reporting} onOpenChange={setReporting} title="Which one does not belong here?" description="If enough people agree, it comes off the board.">
        <div className="grid grid-cols-2 gap-3 pb-4 pt-2">
          {pair.sides.map((fighter) => (
            <button
              key={fighter.id}
              type="button"
              onClick={() => void report(fighter)}
              aria-label={`Report: ${labelOf(fighter)}`}
              className="transition-transform duration-150 ease-out active:scale-[0.97]"
            >
              <FitSheet pieces={fighter.pieces} backdrop={backdrop} className="rounded-[20px]" />
            </button>
          ))}
        </div>
      </Sheet>
    </>
  );
}

/** The pair that was just judged, on its way out over the one coming in. */
function Outgoing({ pair, won, backdrop }: Omit<Leaving, "key"> & { backdrop: string }) {
  const result = won === null ? null : resultOf(pair.sides[won]);
  const paper = getBackdrop(backdrop)!;
  return (
    <div aria-hidden className={cn(css.field, "pointer-events-none")} style={{ ...fieldOf(pair), "--ink": paper.ink, "--on-ink": paper.hex } as CSSProperties}>
      {([0, 1] as const).map((side) => (
        <div
          key={side}
          className={cn(side ? css.second : css.first, won === null ? css.passed : side === won ? css.winner : css.loser)}
          style={{ "--to": side ? "60%" : "-60%" } as CSSProperties}
        >
          <LooseFit pieces={pair.sides[side].pieces} backdrop={backdrop} />
        </div>
      ))}
      {result ? (
        <p className={css.result} data-side={won}>
          <span className={cn(css.big, "text-display block text-[64px] leading-[0.8] tabular-nums")} style={{ fontStretch: `${result.stretch}%` }}>
            {result.big}
          </span>
          <span className={cn(css.small, "mt-1.5 block text-subhead font-semibold")}>{result.small}</span>
        </p>
      ) : null}
    </div>
  );
}
