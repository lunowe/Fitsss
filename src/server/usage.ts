import "server-only";

import { lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { usageCounters } from "@/db/schema";
import { isLlmConfigured } from "@/lib/llm/client";

/**
 * Daily ceilings on paid model calls: one per person, and one for everybody
 * together so a wave of sign-ups cannot run up an open-ended bill. Counted per
 * UTC day, before the call; a call that then fails still counts.
 */

export type QuotaKind = "generate" | "vision" | "taste";
export type QuotaResult = { ok: true } | { ok: false; error: string };

const EVERYONE = "*";

const LIMITS: Record<QuotaKind, { perUser: number; global: number; label: string }> = {
  generate: { perUser: 30, global: 3000, label: "outfit ideas" },
  vision: { perUser: 15, global: 1500, label: "picture reads" },
  taste: { perUser: 10, global: 1000, label: "taste updates" },
};

/** LIMIT_GENERATE_PER_USER, LIMIT_GENERATE_GLOBAL and so on. Zero switches a kind off. */
function limitFor(kind: QuotaKind, who: "perUser" | "global"): number {
  const suffix = who === "perUser" ? "PER_USER" : "GLOBAL";
  const raw = process.env[`LIMIT_${kind.toUpperCase()}_${suffix}`]?.trim();
  const parsed = raw ? Number(raw) : NaN;
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : LIMITS[kind][who];
}

/** Adds one, unless the scope is already at its limit. One statement, so parallel calls cannot overshoot. */
async function take(scope: string, kind: QuotaKind, day: string, limit: number): Promise<boolean> {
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

/** Call this right before every paid model call, and do not make the call when it says no. */
export async function consumeQuota(userId: string, kind: QuotaKind): Promise<QuotaResult> {
  if (process.env.LLM_MOCK === "1" || !isLlmConfigured()) return { ok: true };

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
