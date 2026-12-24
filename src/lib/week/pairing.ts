import { duelScore, hashString, pairKey } from "@/domain";

import type { Contender } from "./board";

/** Entries this close in duels count as equally due; between them the closer rank wins. */
const EQUALLY_DUE = 2;
/** Seeing the same fit twice in a row feels like a stuck record. */
const JUST_SEEN = 3;

export interface DealOptions {
  count: number;
  /** Pair keys not to deal: judged, waiting on the client, or skipped. */
  taken: ReadonlySet<string>;
  /** Entries on screen or next in line. Avoided for the first pair when there is a choice. */
  recent?: readonly string[];
  /**
   * Decides every coin toss. The same seed, board and `taken` always deal the
   * same pairs, so reloading does not bring up different ones.
   */
  seed: string;
}

/**
 * The next head-to-heads. Whoever has been judged least goes first, against an
 * opponent that is also due and close in rank, because that is the duel that
 * says the most. Returns fewer than `count` when the pairs run out.
 */
export function dealPairs<T extends Contender>(pool: readonly T[], { count, taken, recent = [], seed }: DealOptions): [T, T][] {
  const gone = new Set(taken);
  const load = new Map(pool.map((e) => [e.id, e.duels]));
  const dealt: [T, T][] = [];
  let seen = new Set(recent);
  const toss = (key: string) => hashString(`${seed}/${key}`);

  while (dealt.length < count) {
    const due = pool
      .map((entry) => ({ entry, due: load.get(entry.id)! + (seen.has(entry.id) ? JUST_SEEN : 0), tie: toss(entry.id) }))
      .sort((a, b) => a.due - b.due || a.tie - b.tie || (a.entry.id < b.entry.id ? -1 : 1));

    let pair: [T, T] | null = null;
    for (const { entry: first } of due) {
      const rivals = due.filter(({ entry }) => entry.id !== first.id && !gone.has(pairKey(first.id, entry.id)));
      if (!rivals.length) continue;
      const score = duelScore(first.wins, first.duels);
      const distance = (e: T) => Math.abs(duelScore(e.wins, e.duels) - score);
      const rival = rivals
        .filter((r) => r.due <= rivals[0].due + EQUALLY_DUE)
        .reduce((best, r) => (distance(r.entry) < distance(best.entry) ? r : best)).entry;
      // Which side a fit lands on is a coin toss, so no side is the favourite's.
      pair = toss(pairKey(first.id, rival.id)) & 1024 ? [first, rival] : [rival, first];
      break;
    }
    if (!pair) break;

    dealt.push(pair);
    gone.add(pairKey(pair[0].id, pair[1].id));
    seen = new Set(pair.map((e) => e.id));
    for (const e of pair) load.set(e.id, load.get(e.id)! + 1);
  }
  return dealt;
}

/** How many pairs of this pool are still unjudged. */
export function pairsLeft(pool: readonly { id: string }[], judged: Iterable<string>): number {
  const ids = new Set(pool.map((e) => e.id));
  let done = 0;
  for (const pair of judged) if (pair.split(":").every((id) => ids.has(id))) done++;
  return Math.max(0, (ids.size * (ids.size - 1)) / 2 - done);
}
