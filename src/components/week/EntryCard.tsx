"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { FitSheet } from "@/components/outfit";
import { InsetGroup, Row, Sheet } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { MIN_DUELS } from "@/domain";
import { ordinal, recordOf } from "@/lib/week/words";
import { withdrawEntry } from "@/server/week";
import type { MyEntry } from "@/server/week-queries";

import { shareEntry } from "./share";

/** Your own entry: where it stands, and everything you can still do with it. */
export function EntryCard({ week, themeTitle, mine }: { week: string; themeTitle: string; mine: MyEntry }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [pending, startTransition] = useTransition();
  const { fit, rank, wins, duels, hidden, seen } = mine;
  const short = MIN_DUELS - duels;

  function withdraw() {
    startTransition(async () => {
      try {
        const result = await withdrawEntry({ week, final: seen });
        toast(result.ok ? "Withdrawn" : result.errors[0]);
        setAsking(false);
        router.refresh();
      } catch {
        toast("No connection. Your fit is still in.");
      }
    });
  }

  return (
    <section>
      <div className="flex items-center gap-4">
        <div className="w-[104px] shrink-0">
          <FitSheet pieces={fit.pieces} backdrop={fit.backdrop} className="rounded-[20px]" />
        </div>
        <div className="min-w-0">
          <h2 className="text-title-1 text-balance">{hidden ? "Off the board" : rank ? `You're ${ordinal(rank)}` : "You're in"}</h2>
          <p className="mt-1 text-callout text-label-2">
            {hidden
              ? "Several people reported this fit, so nobody sees it. The next theme starts Monday."
              : rank
                ? `${recordOf(mine).replace("won", "Won")} duels.`
                : duels
                  ? `${wins ? `Won ${wins} of ${duels}` : `${duels} ${duels === 1 ? "duel" : "duels"} so far`}. ${short} more and you get a rank.`
                  : `Nobody has judged it yet. It gets a rank after ${MIN_DUELS} duels.`}
          </p>
        </div>
      </div>
      <InsetGroup className="mt-4">
        {hidden ? null : <Row title="Share my fit" onClick={() => void shareEntry(fit, `My fit for ${themeTitle}. Would you wear it?`)} />}
        {seen ? null : <Row title="Swap it for another" href="/week/enter" />}
        <Row title="Withdraw" destructive onClick={() => setAsking(true)} />
      </InsetGroup>

      <Sheet
        open={asking}
        onOpenChange={setAsking}
        title="Withdraw this fit?"
        description={
          seen
            ? "People have already seen it, so you cannot enter again this week. Its link stops working too."
            : "Nobody has judged it yet, so you can enter another one until the week ends."
        }
      >
        {seen ? null : <p className="text-footnote text-label-2">Its link keeps working. You can stop it under You.</p>}
        <div className="flex gap-3 pb-3 pt-4">
          <Button variant="secondary" className="flex-1 text-label" onClick={() => setAsking(false)}>
            Keep it in
          </Button>
          <Button variant="destructive" className="flex-1" onClick={withdraw} disabled={pending}>
            {pending ? "Withdrawing…" : "Withdraw"}
          </Button>
        </div>
      </Sheet>
    </section>
  );
}
