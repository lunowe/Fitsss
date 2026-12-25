"use server";

import { and, count, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { db } from "@/db";
import { blocks, fitVotes, sharedFits } from "@/db/schema";
import { backdropOf } from "@/components/outfit/FitSheet";
import { ownDrawing } from "@/components/silhouettes/render";
import { blocksForSlots, outfitBlockIds, scoreFit, toSharedPiece, type OutfitSlots, type SharedFit, type SharedPiece } from "@/domain";
import { getSession, requireUser } from "@/lib/session";
import { isFitId, newFitId } from "@/lib/share/slug";
import { firstNameOf, slotsMatch, validateShareInput, type ShareContext } from "@/lib/share/validate";
import { VOTER_COOKIE, VOTER_MAX_AGE, isVote, isVoterId, totalVotes, type Vote, type VoteCounts } from "@/lib/share/votes";
import { rowToBlock } from "@/server/blocks-queries";
import { withCatalog } from "@/server/catalog-queries";
import { countVotes, getSharedFit, getVote, rowToSharedFit } from "@/server/share-queries";
import { allowNewVoter } from "@/server/usage";

type Failed = { ok: false; errors: string[] };
export type ShareFitResult = { ok: true; fit: SharedFit } | Failed;
export type VoteResult = { ok: true; vote: Vote; votes: VoteCounts } | Failed;

/** New links per person in any 24 hours. Stopped ones count too. */
const MAX_PER_DAY = 50;
/** Far past any honest result; it only keeps a script from filling the table. */
const MAX_VOTES_PER_FIT = 20_000;

const NOT_YOURS = ["That outfit uses pieces that are not in your closet"];

/** The outfit as it would be shared, or why it cannot be. Reads only the owner's own blocks. */
async function snapshot(userId: string, slots: OutfitSlots, context: ShareContext = {}) {
  const ids = outfitBlockIds(slots);
  const rows = await db
    .select()
    .from(blocks)
    .where(and(eq(blocks.userId, userId), inArray(blocks.id, ids)));
  const byId = new Map(rows.map((row) => [row.id, rowToBlock(row)]));
  if (byId.size !== ids.length || !slotsMatch(slots, new Map(rows.map((row) => [row.id, byId.get(row.id)!.category])))) return null;

  const worn = blocksForSlots(slots, byId);
  // Strangers do not have this person's catalog, so what the kit cannot draw goes along.
  const pieces = await withCatalog(userId, () =>
    worn.map((block): SharedPiece => {
      const drawing = ownDrawing(block);
      return { ...toSharedPiece(block), ...(drawing ? { drawing } : {}) };
    }),
  );
  return { pieces, backdrop: backdropOf(pieces).id, score: scoreFit(worn, context).total };
}

const samePieces = (userId: string, name: string, pieces: SharedPiece[]) =>
  and(
    eq(sharedFits.userId, userId),
    isNull(sharedFits.revokedAt),
    eq(sharedFits.name, name),
    sql`${sharedFits.pieces} = ${JSON.stringify(pieces)}::jsonb`,
  );

/**
 * Makes a fit public and returns its link. The same fit under the same name
 * keeps its link, so its votes stay in one place.
 */
export async function createSharedFit(input: {
  name: string;
  slots: OutfitSlots;
  showName?: boolean;
  context?: ShareContext;
}): Promise<ShareFitResult> {
  const currentUser = await requireUser();
  const parsed = validateShareInput(input);
  if (!parsed.ok) return parsed;

  const { name, slots, showName, context } = parsed.value;
  const shot = await snapshot(currentUser.id, slots, context);
  if (!shot) return { ok: false, errors: NOT_YOURS };
  const byline = showName ? firstNameOf(currentUser.name) : null;

  const fit = await db.transaction(async (tx) => {
    // One share at a time per person: a double tap must not make two links or slip past the cap.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`share:${currentUser.id}`}))`);

    const [existing] = await tx
      .select()
      .from(sharedFits)
      .where(samePieces(currentUser.id, name, shot.pieces))
      .orderBy(desc(sharedFits.createdAt))
      .limit(1);
    if (existing) {
      if (existing.byline === byline) return existing;
      const [updated] = await tx.update(sharedFits).set({ byline }).where(eq(sharedFits.id, existing.id)).returning();
      return updated;
    }

    const [{ recent }] = await tx
      .select({ recent: count() })
      .from(sharedFits)
      .where(and(eq(sharedFits.userId, currentUser.id), gt(sharedFits.createdAt, sql`now() - interval '24 hours'`)));
    if (recent >= MAX_PER_DAY) return null;

    const [created] = await tx
      .insert(sharedFits)
      .values({ id: newFitId(), userId: currentUser.id, name, byline, ...shot })
      .returning();
    return created;
  });

  if (!fit) return { ok: false, errors: [`That is ${MAX_PER_DAY} links in a day. More tomorrow.`] };

  revalidatePath("/you");
  return { ok: true, fit: rowToSharedFit(fit) };
}

/** What the share sheet needs to know when it opens. Changes nothing. */
export async function getShareState(input: { name: string; slots: OutfitSlots }): Promise<{
  /** Null when there is no name to show. */
  firstName: string | null;
  shared: { fit: SharedFit; votes: VoteCounts } | null;
}> {
  const currentUser = await requireUser();
  const firstName = firstNameOf(currentUser.name);
  const parsed = validateShareInput(input);
  if (!parsed.ok) return { firstName, shared: null };
  const shot = await snapshot(currentUser.id, parsed.value.slots);
  if (!shot) return { firstName, shared: null };

  const [row] = await db
    .select()
    .from(sharedFits)
    .where(samePieces(currentUser.id, parsed.value.name, shot.pieces))
    .orderBy(desc(sharedFits.createdAt))
    .limit(1);
  if (!row) return { firstName, shared: null };
  const votes = await countVotes([row.id]);
  return { firstName, shared: { fit: rowToSharedFit(row), votes: votes.get(row.id)! } };
}

/** Takes a link down. Its page, its pictures and its votes stop being reachable. */
export async function revokeSharedFit(id: string): Promise<{ ok: true } | Failed> {
  const currentUser = await requireUser();
  if (!isFitId(id)) return { ok: false, errors: ["That link is already gone"] };
  const [row] = await db
    .update(sharedFits)
    .set({ revokedAt: new Date() })
    .where(and(eq(sharedFits.id, id), eq(sharedFits.userId, currentUser.id), isNull(sharedFits.revokedAt)))
    .returning({ id: sharedFits.id });
  if (!row) return { ok: false, errors: ["That link is already gone"] };

  revalidatePath("/you");
  revalidatePath(`/f/${id}`);
  return { ok: true };
}

/**
 * A friend's answer. No account: a random id in an http-only cookie, sent to
 * shared fits only, is what makes it one vote each. Voting again changes it.
 */
export async function voteOnFit(id: string, vote: Vote): Promise<VoteResult> {
  if (!isVote(vote)) return { ok: false, errors: ["Pick one of the two"] };
  const shared = await getSharedFit(id);
  if (!shared) return { ok: false, errors: ["This fit is no longer shared"] };
  if ((await getSession())?.user.id === shared.ownerId) return { ok: false, errors: ["This one is yours. Leave it to your friends."] };

  const jar = await cookies();
  const known = jar.get(VOTER_COOKIE)?.value;
  const voterId = isVoterId(known) ? known : crypto.randomUUID();

  if (!(await getVote(id, voterId))) {
    const votes = (await countVotes([id])).get(id)!;
    if (totalVotes(votes) >= MAX_VOTES_PER_FIT) return { ok: false, errors: ["Voting on this fit is closed"] };
    if (!(await allowNewVoter(id))) return { ok: false, errors: ["A lot of votes came from your network today. Try again tomorrow."] };
  }
  await db
    .insert(fitVotes)
    .values({ fitId: id, voterId, vote })
    .onConflictDoUpdate({ target: [fitVotes.fitId, fitVotes.voterId], set: { vote } });

  if (known !== voterId) {
    jar.set(VOTER_COOKIE, voterId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/f",
      maxAge: VOTER_MAX_AGE,
    });
  }
  return { ok: true, vote, votes: (await countVotes([id])).get(id)! };
}
