import type { CreateBlocksResult } from "@/server/blocks-core";
import { createBlocks, settleBlocks } from "@/server/blocks";

import { attempt } from "./attempt";

/**
 * Saving pieces when the answer can get lost. "Couldn't reach the server" does
 * not say whether the pieces were stored, so the save is remembered, across a
 * reload too, and settled before the next one: whatever it stored is not sent
 * again, however the picks have changed in the meantime.
 */

/** Where pieces are saved from. Each has its own picks, and so its own save to settle; the starter wall per user. */
type Screen = "cart" | `starter:${string}`;

/** One line of a save. The id is the screen's own name for it. */
interface Piece {
  id: string;
  input: { quantity?: number };
}

interface Pending {
  key: string;
  pieces: { id: string; quantity: number }[];
}

const pending = new Map<Screen, Pending>();
const storageKey = (screen: Screen) => `fitsss-save-${screen}`;
/** Kept exactly as long as the picks it is about: the cart lasts as long as its tab, the starter wall longer. */
const storageOf = (screen: Screen) => (screen === "cart" ? window.sessionStorage : window.localStorage);

function remember(screen: Screen, save: Pending | null): void {
  if (save) pending.set(screen, save);
  else pending.delete(screen);
  try {
    if (save) storageOf(screen).setItem(storageKey(screen), JSON.stringify(save));
    else storageOf(screen).removeItem(storageKey(screen));
  } catch {
    // Storage may be unavailable (private mode); a save is still remembered until a reload.
  }
}

function recall(screen: Screen): Pending | null {
  const save = pending.get(screen);
  if (save) return save;
  try {
    return JSON.parse(storageOf(screen).getItem(storageKey(screen)) ?? "null") as Pending | null;
  } catch {
    return null;
  }
}

/**
 * How many of each piece an unanswered save turned out to have stored. Null
 * when the server still cannot be reached.
 */
export async function settlePending(screen: Screen): Promise<Map<string, number> | null> {
  const save = recall(screen);
  if (!save) return new Map();
  const stored = await attempt(() => settleBlocks(save.key));
  if (!stored) return null;
  remember(screen, null);
  return new Map(save.pieces.filter((_, index) => stored.includes(index)).map((piece) => [piece.id, piece.quantity]));
}

/** Saves pieces. Null when no answer came; `settlePending` finds out what became of them. */
export async function sendPieces(screen: Screen, pieces: readonly Piece[]): Promise<CreateBlocksResult | null> {
  const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, "0")).join("");
  remember(screen, { key, pieces: pieces.map(({ id, input }) => ({ id, quantity: input.quantity ?? 1 })) });
  const result = await attempt(() => createBlocks(pieces.map((piece) => piece.input), key));
  if (result) remember(screen, null);
  return result;
}
