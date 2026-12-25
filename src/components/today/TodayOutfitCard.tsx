"use client";

import { Bookmark, Lightbulb, Send, ThumbsDown, type LucideIcon } from "lucide-react";

import { OutfitSheet, ScoreBadge } from "@/components/outfit";
import type { Block, FitScore, Outfit } from "@/domain";
import { cn } from "@/lib/utils";

/** What the user has already done with one card, kept per outfit id. */
export interface OutfitCardState {
  lookId?: string;
  saved: boolean;
  worn: boolean;
  disliked: boolean;
}

export const EMPTY_CARD_STATE: OutfitCardState = { saved: false, worn: false, disliked: false };

function Action({
  icon: Icon,
  label,
  active = false,
  disabled = false,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className="flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-fill text-subhead font-semibold text-label transition-[background-color,transform] duration-150 ease-out active:scale-[0.97] active:bg-fill-2 disabled:opacity-40"
    >
      <Icon size={18} strokeWidth={2} fill={active ? "currentColor" : "none"} aria-hidden />
      {label}
    </button>
  );
}

/**
 * One fit in the deck: the picture, its name and score, and the quiet actions.
 * Tapping a garment swaps it. The loud action, wearing it, lives in the
 * screen's bottom bar where the thumb already is.
 */
export function TodayOutfitCard({
  outfit,
  blocks,
  score,
  state,
  pending,
  enter,
  onSave,
  onShare,
  onNope,
  onSwapPiece,
  onShowScore,
}: {
  outfit: Outfit;
  blocks: Block[];
  score: FitScore;
  state: OutfitCardState;
  pending: boolean;
  /** Play the drop-in: only for fits the user has not seen yet. */
  enter: boolean;
  onSave: () => void;
  onShare: () => void;
  onNope: () => void;
  onSwapPiece: (block: Block) => void;
  onShowScore: () => void;
}) {
  return (
    <article className={cn("transition-opacity duration-200 ease-out", state.disliked && "opacity-45")}>
      <OutfitSheet blocks={blocks} slots={outfit.slots} enter={enter} onPieceTap={pending ? undefined : onSwapPiece} />

      <div className="mt-3 flex items-center justify-between gap-3 px-1">
        <h2 className="text-display wear-regular min-w-0 text-[24px] leading-[1.02] text-balance">{outfit.name}</h2>
        <button
          type="button"
          onClick={onShowScore}
          className="-my-1 flex shrink-0 flex-col items-end py-1 text-right active:opacity-60"
          aria-label={`Fit score ${score.total}, ${score.verdict}. See why`}
        >
          <ScoreBadge score={score.total} className="text-[34px] leading-none" />
          <span className="mt-1 text-caption font-medium text-label-2">{score.verdict}</span>
        </button>
      </div>

      <div className="mt-3 flex gap-2">
        <Action icon={Bookmark} label={state.saved ? "Saved" : "Save"} active={state.saved} disabled={pending} onClick={onSave} />
        <Action icon={Send} label="Share" onClick={onShare} />
        <Action icon={ThumbsDown} label="Nope" active={state.disliked} disabled={pending} onClick={onNope} />
      </div>

      {outfit.why ? <p className="mt-4 px-1 text-callout text-label-2">{outfit.why}</p> : null}
      {outfit.tip ? (
        <p className="mt-2 flex items-start gap-2 px-1 text-callout text-label">
          <Lightbulb size={18} strokeWidth={1.75} className="mt-px shrink-0" aria-hidden />
          <span>{outfit.tip}</span>
        </p>
      ) : null}
    </article>
  );
}
