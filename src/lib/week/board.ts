import { MIN_DUELS, duelScore } from "@/domain";

/** One entry as the rules see it: who it belongs to and how it has done. */
export interface Contender {
  id: string;
  userId: string;
  wins: number;
  duels: number;
  /** Epoch milliseconds. */
  createdAt: number;
}

/** Best record first. Every tie is broken the same way every time: more wins, then who was in first. */
export function compareRecords(a: Contender, b: Contender): number {
  return (
    duelScore(b.wins, b.duels) - duelScore(a.wins, a.duels) ||
    b.wins - a.wins ||
    a.createdAt - b.createdAt ||
    (a.id < b.id ? -1 : 1)
  );
}

/** Entries judged often enough to have a rank, in order. The index plus one is the rank. */
export function rankBoard<T extends Contender>(entries: readonly T[]): T[] {
  return entries.filter((e) => e.duels >= MIN_DUELS).sort(compareRecords);
}

/** 1-based rank, or null while an entry has too few duels to have one. */
export function rankOf(ranked: readonly Contender[], id: string): number | null {
  const at = ranked.findIndex((e) => e.id === id);
  return at < 0 ? null : at + 1;
}

/** Reports from this many people, and from this share of everyone who judged it, hide an entry. */
export const REPORTS_TO_HIDE = 3;
export const REPORT_SHARE = 0.1;

/**
 * Whether reports take an entry off the board. Three is enough for something
 * few have seen; a favourite needs a real part of its audience to agree, so
 * three friends of a rival cannot remove it.
 */
export function isHidden({ reports, duels }: { reports: number; duels: number }): boolean {
  return reports >= REPORTS_TO_HIDE && reports >= duels * REPORT_SHARE;
}
