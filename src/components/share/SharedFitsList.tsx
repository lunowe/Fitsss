"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { FitSheet } from "@/components/outfit/FitSheet";
import { InsetGroup, Sheet } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { resultLine, splitOf, totalVotes, votesLabel } from "@/lib/share/votes";
import type { MySharedFit } from "@/server/share-queries";
import { revokeSharedFit } from "@/server/share";

/** The user's live links: the fit, how the votes stand, and a way to take each one down. */
export function SharedFitsList({ fits }: { fits: MySharedFit[] }) {
  const [stopped, setStopped] = useState<string[]>([]);
  const [asking, setAsking] = useState<MySharedFit | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const live = fits.filter((fit) => !stopped.includes(fit.id));

  function stop(fit: MySharedFit) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await revokeSharedFit(fit.id);
        if (!result.ok) {
          setError(result.errors[0]);
          return;
        }
        setStopped((ids) => [...ids, fit.id]);
        setOpen(false);
      } catch {
        setError("That did not go through. The link is still live.");
      }
    });
  }

  if (!live.length) {
    return (
      <InsetGroup>
        <p className="px-4 py-3.5 text-subhead text-label-2">Fits you share show up here, with the votes they get.</p>
      </InsetGroup>
    );
  }

  return (
    <>
      <InsetGroup>
        {live.map((fit) => (
          <div key={fit.id} className="pl-4">
            <div className="flex items-center gap-2 py-3 pr-2">
              <Link href={`/f/${fit.id}`} className="flex min-w-0 flex-1 items-center gap-3 active:opacity-70">
                <FitSheet pieces={fit.pieces} backdrop={fit.backdrop} className="w-16 shrink-0 rounded-[10px]" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-headline">{fit.name}</span>
                  <span className="mt-0.5 block text-subhead text-label-2">{resultLine(fit.votes)}</span>
                  {totalVotes(fit.votes) ? (
                    <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-fill-2" aria-hidden>
                      <span className="block h-full rounded-full bg-ink" style={{ width: `${splitOf(fit.votes).wear}%` }} />
                    </span>
                  ) : null}
                </span>
              </Link>
              <Button
                variant="ghost"
                className="px-3"
                aria-label={`Stop sharing ${fit.name}`}
                onClick={() => {
                  setError(null);
                  setAsking(fit);
                  setOpen(true);
                }}
              >
                Stop
              </Button>
            </div>
          </div>
        ))}
      </InsetGroup>

      <Sheet
        open={open}
        onOpenChange={setOpen}
        title="Stop sharing?"
        description={
          asking
            ? `The link to ${asking.name} stops working${totalVotes(asking.votes) ? `, and its ${votesLabel(totalVotes(asking.votes))} go with it` : ""}. The outfit stays in your closet.`
            : undefined
        }
      >
        <p role="alert" className={error ? "pt-2 text-subhead text-destructive" : "sr-only"}>
          {error}
        </p>
        <div className="grid gap-2 pb-3 pt-3">
          <Button variant="destructive" disabled={pending} onClick={() => asking && stop(asking)}>
            {pending ? "Stopping…" : "Stop sharing"}
          </Button>
          <Button variant="secondary" disabled={pending} onClick={() => setOpen(false)}>
            Keep it
          </Button>
        </div>
      </Sheet>
    </>
  );
}
