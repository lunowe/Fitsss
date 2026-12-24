import "server-only";

import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { outfitEvents } from "@/db/schema";
import type { Outfit } from "@/domain";
import { streakOf, type Streak, type WornFit } from "@/domain/log";
import { dayKey } from "@/lib/day";
import { requireUser } from "@/lib/session";
import { getTimeZone } from "@/lib/timezone";

/** Read side of the fit log. Days are resolved in the visitor's time zone. */
export interface FitLog {
  /** Today's day key where the wearer is. */
  today: string;
  /** Every worn event, latest first. */
  fits: WornFit[];
  streak: Streak;
}

/** Old rows may predate today's shape, and one bad snapshot must not sink the log. */
function isSnapshot(value: unknown): value is Outfit {
  if (typeof value !== "object" || value === null) return false;
  const slots = (value as Partial<Outfit>).slots;
  return typeof slots === "object" && slots !== null && typeof slots.footwear === "string";
}

export async function getFitLog(): Promise<FitLog> {
  const [currentUser, timeZone] = await Promise.all([requireUser(), getTimeZone()]);
  const rows = await db
    .select({
      id: outfitEvents.id,
      outfit: outfitEvents.outfit,
      lookId: outfitEvents.lookId,
      occasion: outfitEvents.occasion,
      createdAt: outfitEvents.createdAt,
    })
    .from(outfitEvents)
    .where(and(eq(outfitEvents.userId, currentUser.id), eq(outfitEvents.type, "worn")))
    .orderBy(desc(outfitEvents.createdAt));

  const today = dayKey(new Date(), timeZone);
  const fits = rows.flatMap((row): WornFit[] => {
    if (!isSnapshot(row.outfit)) return [];
    return [
      {
        id: row.id,
        day: dayKey(row.createdAt, timeZone),
        name: row.outfit.name || "Fit",
        slots: { ...row.outfit.slots, accessories: row.outfit.slots.accessories ?? [] },
        lookId: row.lookId,
        occasion: row.occasion,
      },
    ];
  });

  return { today, fits, streak: streakOf(fits.map((fit) => fit.day), today) };
}
