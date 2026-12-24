"use client";

import { useState } from "react";

import { totalVotes, votesLabel, type VoteCounts } from "@/lib/share/votes";

import { VoteSplit } from "./VoteSplit";
import { copyText } from "./actions";

/** What the owner sees in place of the question: the answers, right away. */
export function OwnerPanel({ url, name, paper, score, votes }: { url: string; name: string; paper: string; score: React.ReactNode; votes: VoteCounts }) {
  const [copied, setCopied] = useState(false);
  const total = totalVotes(votes);

  async function send() {
    if (navigator.share) {
      try {
        await navigator.share({ title: name, text: "Would you wear it?", url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    if (await copyText(url)) setCopied(true);
  }

  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0 pb-0.5">
          <h2 className="text-title-2 max-[359px]:text-headline">{total ? "Would they wear it?" : "Ask your friends"}</h2>
          <p className="mt-0.5 text-subhead" role="status">
            {total ? votesLabel(total) : "Their votes land right here"}
          </p>
        </div>
        {score}
      </div>
      {total ? (
        <>
          <div className="mt-4">
            <VoteSplit votes={votes} mine={null} paper={paper} />
          </div>
          <button
            type="button"
            onClick={send}
            className="mt-2 flex h-[50px] w-full items-center justify-center rounded-full text-headline underline decoration-2 underline-offset-4 active:opacity-70"
          >
            {copied ? "Link copied" : "Ask someone else"}
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={send}
          className="mt-4 mb-4 h-[84px] w-full rounded-[24px] bg-current font-display text-[24px] font-black leading-none transition-transform duration-150 ease-out active:scale-[0.98]"
        >
          <span style={{ color: paper }}>{copied ? "Link copied" : "Send it"}</span>
        </button>
      )}
    </div>
  );
}
