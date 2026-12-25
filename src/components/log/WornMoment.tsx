"use client";

import { Dialog } from "radix-ui";
import { useEffect, useState } from "react";
import Link from "next/link";

import { FitSheet, backdropOf, type DrawablePiece } from "@/components/outfit";
import type { Streak } from "@/domain/log";

import { StreakNumber } from "./StreakNumber";

function lineFor({ current, best }: Streak): string {
  if (current === 1) return best > 1 ? `Day one again. Your best run is ${best} days.` : "Day one. Same time tomorrow?";
  if (current >= best) return "Your best run yet.";
  const left = best - current;
  return `${left} more ${left === 1 ? "day" : "days"} to match your best run.`;
}

/**
 * The reward for wearing something: the whole screen turns into that fit's
 * paper, the clothes land on it, and the streak ticks up and fills out.
 */
export function WornMoment({
  open,
  onOpenChange,
  pieces,
  streak,
  onUndo,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pieces: readonly DrawablePiece[];
  /** The streak including today. */
  streak: Streak;
  /** Takes the wear back. The caller closes the moment. */
  onUndo?: () => void;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Content
          className="fixed inset-0 z-[60] outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out data-[state=open]:animate-in data-[state=open]:fade-in motion-reduce:!animate-none"
          style={{ backgroundColor: backdropOf(pieces).hex, color: backdropOf(pieces).ink }}
        >
          <Moment pieces={pieces} streak={streak} onUndo={onUndo} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Moment({ pieces, streak, onUndo }: { pieces: readonly DrawablePiece[]; streak: Streak; onUndo?: () => void }) {
  const paper = backdropOf(pieces);
  const { current } = streak;
  const [days, setDays] = useState(Math.max(0, current - 1));

  // Yesterday's number first, then today's lands once the clothes have.
  useEffect(() => {
    const timer = setTimeout(() => setDays(current), 750);
    return () => clearTimeout(timer);
  }, [current]);

  return (
    <div className="mx-auto flex h-full w-full max-w-[480px] flex-col px-6 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-[calc(env(safe-area-inset-top)+28px)]">
      {onUndo ? (
        <button
          type="button"
          onClick={onUndo}
          className="absolute right-3 top-[calc(env(safe-area-inset-top)+8px)] flex h-11 items-center px-3 text-headline active:opacity-60"
        >
          Undo
        </button>
      ) : null}
      <Dialog.Title className="flex flex-col">
        <span className="sr-only">{`Logged. ${streak.current} ${streak.current === 1 ? "day" : "days"} in a row.`}</span>
        <span aria-hidden className="contents">
          <StreakNumber days={days} className="-ml-1.5 text-[min(38vw,180px,21vh)] leading-[0.8]" />
          <span className="mt-4 text-title-2">{streak.current === 1 ? "day in a row" : "days in a row"}</span>
        </span>
      </Dialog.Title>
      <Dialog.Description className="mt-0.5 text-body">{lineFor(streak)}</Dialog.Description>

      {/* Sized by whatever height is left, so it never pushes the buttons off. */}
      <div className="my-4 flex min-h-0 flex-1 items-center justify-center [container-type:size]">
        <div className="w-[min(100cqw,80cqh)]">
          <FitSheet pieces={pieces} backdrop={paper.id} enter className="overflow-visible rounded-none" />
        </div>
      </div>

      <div className="flex gap-3">
        <Link
          href="/looks?tab=log"
          className="flex h-[50px] flex-1 items-center justify-center rounded-full border-2 border-current text-headline transition-transform duration-150 ease-out active:scale-[0.98]"
        >
          See the log
        </Link>
        <Dialog.Close
          className="flex h-[50px] flex-1 items-center justify-center rounded-full text-headline transition-transform duration-150 ease-out active:scale-[0.98]"
          style={{ backgroundColor: paper.ink, color: paper.ink === "#000000" ? "#ffffff" : "#000000" }}
        >
          Done
        </Dialog.Close>
      </div>
    </div>
  );
}
