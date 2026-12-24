/** How friends answer "Would you wear it?". Pure, so the maths is unit tested. */

export const VOTES = ["wear", "change"] as const;
export type Vote = (typeof VOTES)[number];

export type VoteCounts = Record<Vote, number>;

export const VOTE_LABELS: Record<Vote, string> = { wear: "Wear it", change: "Change it" };

export const NO_VOTES: VoteCounts = { wear: 0, change: 0 };

export function isVote(value: unknown): value is Vote {
  return VOTES.includes(value as Vote);
}

export function totalVotes(counts: VoteCounts): number {
  return counts.wear + counts.change;
}

/** Whole percentages that always add up to 100. Nobody voted: 0 and 0. */
export function splitOf(counts: VoteCounts): VoteCounts {
  const total = totalVotes(counts);
  if (!total) return { wear: 0, change: 0 };
  const wear = Math.round((counts.wear / total) * 100);
  return { wear, change: 100 - wear };
}

/** "1 vote", "12 votes". */
export function votesLabel(total: number): string {
  if (!total) return "No votes yet";
  return total === 1 ? "1 vote" : `${total.toLocaleString("en-US")} votes`;
}

/** One line that says how it went, for lists. */
export function resultLine(counts: VoteCounts): string {
  const total = totalVotes(counts);
  if (!total) return "No votes yet";
  return `${splitOf(counts).wear}% would wear it, ${votesLabel(total)}`;
}

export const VOTER_COOKIE = "fitsss_voter";
/** A year, in seconds. */
export const VOTER_MAX_AGE = 60 * 60 * 24 * 365;

const VOTER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function isVoterId(value: unknown): value is string {
  return typeof value === "string" && VOTER_ID.test(value);
}
