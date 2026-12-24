"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { pairKey } from "@/domain";
import { playWeek, type PairRef } from "@/server/week";
import type { Dealt, Fighter, Pair } from "@/server/week-queries";

/** Ask for more while there are still this many to show. */
const LOW = 6;
const BATCH = 8;
const RETRY_MS = 4000;
/** After a run of picks goes quiet, the standings below catch up. */
const QUIET_MS = 2500;
/** Toast id, so the notice goes away with the problem. */
const OFFLINE = "week-offline";

export const keyOf = ({ sides: [a, b] }: Pair) => pairKey(a.id, b.id);
/** How a pair is named to the server: its entries, and the ticket that says it was dealt. */
export const refOf = ({ sides, ticket }: Pair, first: 0 | 1 = 0): PairRef => ({ a: sides[first].id, b: sides[first ? 0 : 1].id, ticket });

interface DuelState {
  /** What is on screen is first. */
  queue: Pair[];
  left: number;
  judged: number;
  capped: boolean;
  /** The server has no further pairs for this person. */
  dry: boolean;
  offline: boolean;
  /** The last fit this person picked. */
  favorite: Fighter | null;
}

/**
 * The endless part of the duel. Picks land on screen at once and travel in
 * batches behind it: one request at a time, each taking every pick made since
 * the last and bringing back the next pairs. Nothing on screen ever waits.
 */
export function useDuel(week: string, first: Dealt, dealt: number) {
  const router = useRouter();
  const [state, setState] = useState<DuelState>(() => ({
    queue: first.pairs,
    left: first.left,
    judged: first.judged,
    capped: first.capped,
    dry: first.pairs.length < dealt,
    offline: false,
    favorite: null,
  }));
  const live = useRef(state);
  const outbox = useRef<PairRef[]>([]);
  const passed = useRef<Pair[]>([]);
  const [skipped, setSkipped] = useState(0);
  const busy = useRef(false);
  const mounted = useRef(true);
  const quiet = useRef<ReturnType<typeof setTimeout>>(undefined);

  const update = useCallback((patch: Partial<DuelState>) => {
    live.current = { ...live.current, ...patch };
    setState(live.current);
  }, []);

  const sync = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      // Goes round again for the picks that were made while the server was answering.
      while (mounted.current) {
        const now = live.current;
        const want = now.queue.length < LOW && !now.capped && !now.dry ? BATCH : 0;
        if (!outbox.current.length && !want) break;
        const votes = outbox.current;
        outbox.current = [];
        let result: Awaited<ReturnType<typeof playWeek>>;
        try {
          result = await playWeek({
            week,
            votes,
            want,
            // Most recent first: past its limit the server lets go of the oldest skips.
            exclude: [...now.queue].reverse().concat([...passed.current].reverse()).map((pair) => refOf(pair)),
          });
        } catch {
          outbox.current = [...votes, ...outbox.current];
          if (!mounted.current) break;
          if (!live.current.offline) toast(votes.length ? "No connection. Your picks are kept." : "No connection. Trying again.", { id: OFFLINE });
          update({ offline: true });
          break;
        }
        if (live.current.offline) toast.dismiss(OFFLINE);
        if (!mounted.current) break;
        if (!result.ok) {
          toast(result.errors[0] ?? "That did not count");
          router.refresh();
          break;
        }
        update({
          queue: [...live.current.queue, ...result.pairs],
          // The server has not seen what was picked while it was answering.
          left: Math.max(0, result.left - outbox.current.length),
          judged: result.judged + outbox.current.length,
          capped: result.capped,
          dry: want > 0 ? result.pairs.length < want : live.current.dry,
          offline: false,
        });
        if (votes.length) {
          clearTimeout(quiet.current);
          quiet.current = setTimeout(() => router.refresh(), QUIET_MS);
        }
      }
    } finally {
      busy.current = false;
    }
  }, [router, update, week]);

  useEffect(() => {
    if (!state.offline) return;
    const timer = setInterval(() => void sync(), RETRY_MS);
    return () => clearInterval(timer);
  }, [state.offline, sync]);

  useEffect(() => {
    mounted.current = true;
    const flush = () => void sync();
    window.addEventListener("online", flush);
    document.addEventListener("visibilitychange", flush);
    return () => {
      mounted.current = false;
      clearTimeout(quiet.current);
      window.removeEventListener("online", flush);
      document.removeEventListener("visibilitychange", flush);
      // The last taps before leaving count too.
      const votes = outbox.current;
      outbox.current = [];
      if (votes.length) void playWeek({ week, votes, want: 0, exclude: [] }).catch(() => {});
    };
  }, [sync, week]);

  /** Judges the pair on screen. Returns it, so the caller can animate it away. */
  const pick = useCallback(
    (side: 0 | 1): Pair | null => {
      const { queue, left, judged } = live.current;
      const pair = queue[0];
      if (!pair) return null;
      outbox.current.push(refOf(pair, side));
      // A skipped pair can come round again. Judged now, it is no longer waiting.
      passed.current = passed.current.filter((other) => keyOf(other) !== keyOf(pair));
      setSkipped(passed.current.length);
      update({ queue: queue.slice(1), left: Math.max(0, left - 1), judged: judged + 1, favorite: pair.sides[side] });
      void sync();
      return pair;
    },
    [sync, update],
  );

  const skip = useCallback((): Pair | null => {
    const [pair, ...queue] = live.current.queue;
    if (!pair) return null;
    if (!passed.current.some((other) => keyOf(other) === keyOf(pair))) passed.current.push(pair);
    setSkipped(passed.current.length);
    update({ queue });
    void sync();
    return pair;
  }, [sync, update]);

  /** Everything with this entry in it leaves the queue. */
  const drop = useCallback(
    (entryId: string) => {
      const keep = (pair: Pair) => pair.sides.every((f) => f.id !== entryId);
      passed.current = passed.current.filter(keep);
      setSkipped(passed.current.length);
      update({ queue: live.current.queue.filter(keep) });
      void sync();
    },
    [sync, update],
  );

  const revisit = useCallback(() => {
    const queue = passed.current;
    passed.current = [];
    setSkipped(0);
    update({ queue: [...live.current.queue, ...queue] });
  }, [update]);

  return { ...state, skipped, pick, skip, drop, revisit, retry: sync };
}
