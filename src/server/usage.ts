import "server-only";

import { createHmac } from "node:crypto";
import { and, eq, lt, sql } from "drizzle-orm";
import { getIP } from "better-auth/api";
import { headers } from "next/headers";
import { db } from "@/db";
import { usageCounters } from "@/db/schema";
import { auth } from "@/lib/auth";

/**
 * Daily ceilings on paid model calls: one per person, and one for everybody
 * together so a wave of sign-ups cannot run up an open-ended bill. Counted per
 * UTC day, before the call; a call that then fails still counts.
 */

export type QuotaKind = "generate" | "vision" | "taste" | "trip" | "test";
export type QuotaResult = { ok: true } | { ok: false; error: string };

const EVERYONE = "*";

const LIMITS: Record<QuotaKind, { perUser: number; global: number; label: string }> = {
  generate: { perUser: 30, global: 3000, label: "outfit ideas" },
  vision: { perUser: 15, global: 1500, label: "picture reads" },
  taste: { perUser: 10, global: 1000, label: "taste updates" },
  trip: { perUser: 10, global: 500, label: "packing runs" },
  test: { perUser: 20, global: 300, label: "model tests" },
};

/** LIMIT_GENERATE_PER_USER, LIMIT_GENERATE_GLOBAL and so on. Zero switches a kind off. */
function limitFor(kind: QuotaKind, who: "perUser" | "global"): number {
  const suffix = who === "perUser" ? "PER_USER" : "GLOBAL";
  const raw = process.env[`LIMIT_${kind.toUpperCase()}_${suffix}`]?.trim();
  const parsed = raw ? Number(raw) : NaN;
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : LIMITS[kind][who];
}

/** Adds one, unless the scope is already at its limit. One statement, so parallel calls cannot overshoot. */
async function take(scope: string, kind: QuotaKind | "vote", day: string, limit: number): Promise<boolean> {
  if (limit <= 0) return false;
  const rows = await db
    .insert(usageCounters)
    .values({ scope, kind, day, count: 1 })
    .onConflictDoUpdate({
      target: [usageCounters.scope, usageCounters.kind, usageCounters.day],
      set: { count: sql`${usageCounters.count} + 1` },
      setWhere: lt(usageCounters.count, limit),
    })
    .returning({ count: usageCounters.count });
  return rows.length > 0;
}

/**
 * Call this right before every paid model call, and do not make the call when
 * it says no. The mock provider costs nothing, so it never gets here.
 */
export async function consumeQuota(userId: string, kind: QuotaKind): Promise<QuotaResult> {
  const day = new Date().toISOString().slice(0, 10);
  const { label } = LIMITS[kind];

  if (!(await take(userId, kind, day, limitFor(kind, "perUser")))) {
    return { ok: false, error: `That is all the ${label} for today. More tomorrow.` };
  }
  if (!(await take(EVERYONE, kind, day, limitFor(kind, "global")))) {
    return { ok: false, error: `Fitsss is very busy today and is out of ${label}. Try again tomorrow.` };
  }
  return { ok: true };
}

/** New voters one network may add to one fit per day. A party or an office shares one address. */
const VOTERS_PER_NETWORK = 40;

/**
 * Votes on shared fits need no account, so the address is what slows a script
 * down. Only a keyed hash of it is stored, and only until the next day.
 */
export async function allowNewVoter(fitId: string): Promise<boolean> {
  const ip = getIP(await headers(), auth.options);
  if (!ip) return true;
  const day = new Date().toISOString().slice(0, 10);
  const scope = createHmac("sha256", process.env.BETTER_AUTH_SECRET ?? "").update(`${day}:${fitId}:${ip}`).digest("base64url");
  const allowed = await take(scope, "vote", day, VOTERS_PER_NETWORK);
  await db.delete(usageCounters).where(and(eq(usageCounters.kind, "vote"), lt(usageCounters.day, day)));
  return allowed;
}
