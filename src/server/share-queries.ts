import "server-only";

import { and, count, desc, eq, inArray, isNull } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { fitVotes, sharedFits } from "@/db/schema";
import type { SharedFit, SharedPiece } from "@/domain";
import { isFitId } from "@/lib/share/slug";
import { NO_VOTES, isVote, type Vote, type VoteCounts } from "@/lib/share/votes";
import { requireUser } from "@/lib/session";

type SharedFitRow = typeof sharedFits.$inferSelect;

/** A shared fit with its votes, as the owner sees it in You. */
export interface MySharedFit extends SharedFit {
  votes: VoteCounts;
}

export function rowToSharedFit(row: SharedFitRow): SharedFit {
  return {
    id: row.id,
    name: row.name,
    pieces: row.pieces as SharedPiece[],
    backdrop: row.backdrop,
    score: row.score,
    byline: row.byline,
    createdAt: row.createdAt.toISOString(),
  };
}

/** A live shared fit and who owns it, or null when it is gone. Public: no session needed. */
export const getSharedFit = cache(async (id: string): Promise<{ fit: SharedFit; ownerId: string } | null> => {
  if (!isFitId(id)) return null;
  const [row] = await db
    .select()
    .from(sharedFits)
    .where(and(eq(sharedFits.id, id), isNull(sharedFits.revokedAt)))
    .limit(1);
  return row ? { fit: rowToSharedFit(row), ownerId: row.userId } : null;
});

/** Votes per fit id. Fits nobody voted on come back as zeroes. */
export async function countVotes(ids: string[]): Promise<Map<string, VoteCounts>> {
  const counts = new Map<string, VoteCounts>(ids.map((id) => [id, { ...NO_VOTES }]));
  if (!ids.length) return counts;
  const rows = await db
    .select({ fitId: fitVotes.fitId, vote: fitVotes.vote, n: count() })
    .from(fitVotes)
    .where(inArray(fitVotes.fitId, ids))
    .groupBy(fitVotes.fitId, fitVotes.vote);
  for (const row of rows) if (isVote(row.vote)) counts.get(row.fitId)![row.vote] = row.n;
  return counts;
}

/** What this visitor said before, if anything. */
export async function getVote(fitId: string, voterId: string | null): Promise<Vote | null> {
  if (!voterId) return null;
  const [row] = await db
    .select({ vote: fitVotes.vote })
    .from(fitVotes)
    .where(and(eq(fitVotes.fitId, fitId), eq(fitVotes.voterId, voterId)))
    .limit(1);
  return row && isVote(row.vote) ? row.vote : null;
}

/** The signed-in user's live shared fits, newest first, with their votes. */
export async function listMySharedFits(): Promise<MySharedFit[]> {
  const currentUser = await requireUser();
  const rows = await db
    .select()
    .from(sharedFits)
    .where(and(eq(sharedFits.userId, currentUser.id), isNull(sharedFits.revokedAt)))
    .orderBy(desc(sharedFits.createdAt));
  const votes = await countVotes(rows.map((row) => row.id));
  return rows.map((row) => ({ ...rowToSharedFit(row), votes: votes.get(row.id)! }));
}
