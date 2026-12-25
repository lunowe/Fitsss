"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { getTimeZone } from "@/lib/timezone";
import {
  archiveLookForUser,
  markWornForUser,
  renameLookForUser,
  saveLookForUser,
  undoWornForUser,
  type LookActionResult,
  type LookResult,
} from "@/server/looks-core";

/**
 * The looks' writes as server actions. The work lives in `looks-core.ts`,
 * which the `/api/v1` handlers share; these add the session, the visitor's
 * time zone and the cache invalidation the web app needs.
 */

function revalidateLook(id: string) {
  revalidatePath("/looks");
  revalidatePath(`/looks/${id}`);
}

export async function saveLook(input: unknown): Promise<LookResult> {
  const currentUser = await requireUser();
  const result = await saveLookForUser(currentUser.id, input);
  if (result.ok) revalidatePath("/looks");
  return result;
}

export async function renameLook(id: string, name: unknown): Promise<LookResult> {
  const currentUser = await requireUser();
  const result = await renameLookForUser(currentUser.id, id, name);
  if (result.ok) revalidateLook(id);
  return result;
}

/** Removes a look from the grid and records an "unsaved" event. */
export async function archiveLook(id: string): Promise<LookActionResult> {
  const currentUser = await requireUser();
  const result = await archiveLookForUser(currentUser.id, id);
  if (result.ok) revalidateLook(id);
  return result;
}

/**
 * Marks a look as worn today: bumps the count and records a "worn" event. Once
 * per calendar day where the person is; again on the same day changes nothing.
 */
export async function markWorn(id: string): Promise<LookResult> {
  const currentUser = await requireUser();
  const result = await markWornForUser(currentUser.id, id, { timeZone: await getTimeZone() });
  if (result.ok) revalidateLook(id);
  return result;
}

/** Takes back today's "worn" on a look, for the tap that was a mistake. */
export async function undoWorn(id: string): Promise<LookResult> {
  const currentUser = await requireUser();
  const result = await undoWornForUser(currentUser.id, id, { timeZone: await getTimeZone() });
  if (result.ok) revalidateLook(id);
  return result;
}
