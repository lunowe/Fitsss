import type { ReactNode } from "react";

import { BackButton } from "@/components/shell";
import { backdropFor } from "@/domain/backdrops";
import { cn } from "@/lib/utils";

import { Garment } from "./Garment";

type Piece = Parameters<typeof Garment>[0]["piece"];

/** Where each of one, two or three garments stands. Later ones stand in front. */
const POSES = [
  [{ left: 5, width: 90, top: 0, rotate: 0 }],
  [
    { left: 0, width: 56, top: 0, rotate: -5 },
    { left: 44, width: 56, top: 6, rotate: 4 },
  ],
  [
    { left: -5, width: 48, top: 2, rotate: -8 },
    { left: 57, width: 48, top: 2, rotate: 8 },
    { left: 24, width: 52, top: 0, rotate: 0 },
  ],
] as const;

/**
 * Pieces at full size on their paper, edge to edge. Leads the piece page and
 * the configurator. The paper follows the garments' colours.
 */
export function PaperStage({
  pieces,
  paperKey,
  back,
  trailing,
  caption,
  className,
}: {
  /** One to three; the last one is in front. */
  pieces: readonly Piece[];
  paperKey: string;
  back: { href: string; label: string };
  /** Top right corner. */
  trailing?: ReactNode;
  caption?: ReactNode;
  className?: string;
}) {
  const paper = backdropFor(
    pieces.map((p) => p.color.hex),
    paperKey,
  );
  const poses = POSES[Math.min(pieces.length, 3) - 1] ?? POSES[0];
  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden rounded-b-[28px] pt-[env(safe-area-inset-top)] transition-colors duration-300",
        className,
      )}
      style={{ backgroundColor: paper.hex, color: paper.ink }}
    >
      <div className="flex h-11 shrink-0 items-center justify-between px-4">
        <BackButton href={back.href} label={back.label} className="text-current" />
        {trailing}
      </div>
      <div className="relative mx-4 my-1 min-h-0 flex-1">
        {pieces.slice(-3).map((piece, i) => {
          const pose = poses[i];
          return (
            <div
              // Position is identity here: the garment changes, its spot does not.
              key={i}
              className="absolute inset-y-0 transition-[left,width,rotate,top] duration-300 ease-out motion-reduce:transition-none"
              style={{ left: `${pose.left}%`, width: `${pose.width}%`, top: `${pose.top}%`, rotate: `${pose.rotate}deg` }}
            >
              <Garment piece={piece} />
            </div>
          );
        })}
      </div>
      {caption ? <div className="shrink-0 px-4 pb-4 pt-2">{caption}</div> : <div className="h-4 shrink-0" />}
    </div>
  );
}

/** The same shape while a piece is on its way, so nothing jumps when it lands. */
export function StageSkeleton({ className }: { className?: string }) {
  return (
    <div role="status" aria-label="Loading" className="animate-pulse motion-reduce:animate-none">
      <div className={cn("rounded-b-[28px] bg-fill", className)} />
      <div className="mx-4 mt-5 h-56 rounded-xl bg-card" />
    </div>
  );
}
