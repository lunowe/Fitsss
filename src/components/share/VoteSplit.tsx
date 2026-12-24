"use client";

import type { CSSProperties } from "react";

import { VOTES, VOTE_LABELS, splitOf, totalVotes, type Vote, type VoteCounts } from "@/lib/share/votes";
import { cn } from "@/lib/utils";

/**
 * The question's two answers, which become the result: the halves slide to
 * their share of the votes and the numbers wear it, slim to oversized. Drawn
 * in the paper's ink, so it only belongs on a backdrop.
 */
export function VoteSplit({
  votes,
  mine,
  paper,
  pending = false,
  onVote,
}: {
  /** Null while the visitor has not voted: two equal buttons and no numbers. */
  votes: VoteCounts | null;
  mine: Vote | null;
  /** Backdrop hex, for the text on the solid half. */
  paper: string;
  pending?: boolean;
  /** Leave out for a result nobody can change here. */
  onVote?: (vote: Vote) => void;
}) {
  const split = votes ? splitOf(votes) : null;
  const empty = votes !== null && totalVotes(votes) === 0;
  // Before the vote both are solid, so neither looks like the right answer.
  const solid = (vote: Vote) =>
    votes ? (mine ? mine === vote : split![vote] >= split![vote === "wear" ? "change" : "wear"]) && !empty : !mine || mine === vote;

  return (
    <div className="flex h-[84px] gap-1.5 [@media(max-height:700px)]:h-[72px]">
      {VOTES.map((vote) => {
        const share = split?.[vote] ?? 50;
        const style: CSSProperties = {
          flexGrow: empty ? 50 : share,
          ...(solid(vote) ? { backgroundColor: "currentColor" } : { boxShadow: "inset 0 0 0 2px currentColor" }),
        };
        const inner = (
          <span
            className="flex h-full w-full flex-col items-start justify-center px-4 text-left max-[359px]:px-3"
            style={solid(vote) ? { color: paper } : undefined}
          >
            {split ? (
              <>
                <span
                  className="font-display text-[34px] font-black leading-none tabular-nums transition-[font-stretch] duration-500 ease-out motion-reduce:transition-none"
                  style={{ fontStretch: `${empty ? 100 : 50 + share}%` }}
                >
                  {share}%
                </span>
                <span className="mt-1 whitespace-nowrap text-footnote font-semibold">{VOTE_LABELS[vote]}</span>
              </>
            ) : (
              <span className="w-full whitespace-nowrap text-center font-display text-[24px] font-black max-[359px]:text-[20px] leading-none">
                {VOTE_LABELS[vote]}
              </span>
            )}
          </span>
        );
        const className = cn(
          "min-w-0 basis-[92px] overflow-hidden rounded-[24px] transition-[flex-grow,background-color] duration-500 ease-[var(--ease-land)] motion-reduce:transition-none",
        );
        const label = split ? `${VOTE_LABELS[vote]}: ${share}%` : VOTE_LABELS[vote];
        return onVote ? (
          <button
            key={vote}
            type="button"
            className={cn(className, "active:opacity-90")}
            style={style}
            aria-label={label}
            aria-pressed={mine === vote}
            disabled={pending}
            onClick={() => onVote(vote)}
          >
            {inner}
          </button>
        ) : (
          <div key={vote} className={className} style={style} role="img" aria-label={label}>
            {inner}
          </div>
        );
      })}
    </div>
  );
}
