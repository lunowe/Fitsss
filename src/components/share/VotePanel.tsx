"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { votesLabel, totalVotes, type Vote, type VoteCounts } from "@/lib/share/votes";
import { voteOnFit } from "@/server/share";

import { VoteSplit } from "./VoteSplit";

/** The question under a shared fit, its answer, and where to go next. */
export function VotePanel({
  id,
  paper,
  ink,
  score,
  initialVote,
  initialVotes,
  total,
  next,
}: {
  id: string;
  paper: string;
  ink: string;
  /** The score, drawn by the server. */
  score: React.ReactNode;
  initialVote: Vote | null;
  /** Only sent once the visitor has voted. */
  initialVotes: VoteCounts | null;
  /** How many voted, which is no spoiler. */
  total: number;
  next: { href: string; label: string };
}) {
  const [mine, setMine] = useState(initialVote);
  const [votes, setVotes] = useState(initialVotes);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function answer(vote: Vote) {
    if (vote === mine && votes) return;
    const before = mine;
    setMine(vote);
    setError(null);
    startTransition(async () => {
      try {
        const result = await voteOnFit(id, vote);
        if (result.ok) {
          setVotes(result.votes);
          return;
        }
        setError(result.errors[0]);
      } catch {
        setError("That did not go through. Try again.");
      }
      setMine(before);
    });
  }

  const count = votes ? totalVotes(votes) : total;
  const line = error
    ? error
    : votes
      ? count === 1
        ? "You are the first to vote"
        : `${votesLabel(count)}. Tap to change yours`
      : count
        ? `${votesLabel(count)} so far. Vote to see ${count === 1 ? "it" : "them"}.`
        : "No votes yet. Go first.";

  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0 pb-0.5">
          <h2 className="text-title-2 max-[359px]:text-headline">Would you wear it?</h2>
          <p className="mt-0.5 text-subhead" role="status">
            {line}
          </p>
        </div>
        {score}
      </div>
      <div className="mt-4 [@media(max-height:700px)]:mt-3">
        <VoteSplit votes={votes} mine={mine} paper={paper} pending={pending} onVote={answer} />
      </div>
      <div className="mt-2 h-[50px] [@media(max-height:700px)]:mt-0">
        {votes ? (
          <Link
            href={next.href}
            className="flex h-full animate-in items-center justify-center whitespace-nowrap rounded-full text-headline underline decoration-2 underline-offset-4 fade-in slide-in-from-bottom-2 duration-300 active:opacity-70 motion-reduce:animate-none"
            style={{ color: ink }}
          >
            {next.label}
          </Link>
        ) : null}
      </div>
    </div>
  );
}
