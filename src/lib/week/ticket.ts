import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Proof that the server dealt a pair to a person. Without it anyone could post
 * "my friend beats X" for every X on the board. Tied to the person, the week
 * and the pair, so it is worth nothing anywhere else.
 */
export interface TicketScope {
  userId: string;
  week: string;
  /** `pairKey()` of the two entries. */
  pair: string;
}

const digest = (secret: string, { userId, week, pair }: TicketScope) =>
  createHmac("sha256", secret).update(JSON.stringify(["week-pair", userId, week, pair])).digest();

export function signPair(secret: string, scope: TicketScope): string {
  if (!secret) throw new Error("A secret is needed to sign pairs");
  return digest(secret, scope).toString("base64url");
}

export function isDealt(secret: string, scope: TicketScope, ticket: unknown): boolean {
  if (!secret || typeof ticket !== "string" || ticket.length !== 43) return false;
  const given = Buffer.from(ticket, "base64url");
  const expected = digest(secret, scope);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
