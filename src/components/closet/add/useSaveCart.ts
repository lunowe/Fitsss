"use client";

import { useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";

import { OFFLINE } from "../attempt";
import { count } from "../labels";
import { sendPieces, settlePending } from "../pendingSave";
import { cartInputs, type CartLine } from "./cart";
import { useCart } from "./useCart";

/** The server takes this many lines at once. */
const BATCH = 60;

/**
 * One save at a time, whichever sheet started it: two would both send what is
 * waiting. Shared, so every sheet shows that one is running.
 */
let saving = false;
const watchers = new Set<() => void>();

function setSaving(next: boolean) {
  saving = next;
  for (const watcher of watchers) watcher();
}

function watch(watcher: () => void) {
  watchers.add(watcher);
  return () => {
    watchers.delete(watcher);
  };
}

/**
 * Writes the waiting pieces to the closet. Whatever does not make it stays
 * waiting, so a dropped connection never costs anyone their picks.
 */
export function useSaveCart(onSaved?: () => void) {
  const router = useRouter();
  const { lines, setQuantity } = useCart();
  const pending = useSyncExternalStore(
    watch,
    () => saving,
    () => false,
  );

  async function save() {
    if (saving) return;
    setSaving(true);
    try {
      await saveWaiting();
    } finally {
      setSaving(false);
    }
  }

  async function saveWaiting() {
    let added = 0;
    let problem: string | null = null;

    const stored = await settlePending("cart");
    if (!stored) {
      toast.error(OFFLINE);
      return;
    }
    const waiting: CartLine[] = [];
    for (const line of lines) {
      const done = Math.min(stored.get(line.key) ?? 0, line.quantity);
      added += done;
      if (done) setQuantity(line.key, line.quantity - done);
      if (done < line.quantity) waiting.push({ ...line, quantity: line.quantity - done });
    }

    for (let at = 0; at < waiting.length && !problem; at += BATCH) {
      const batch = waiting.slice(at, at + BATCH);
      const inputs = cartInputs(batch);
      const result = await sendPieces("cart", batch.map((line, i) => ({ id: line.key, input: inputs[i] })));
      if (!result) {
        problem = OFFLINE;
        break;
      }
      const refused = new Set(result.failed.map((f) => batch[f.index]?.key));
      // Only what was sent leaves the cart, not what was picked in the meantime.
      for (const line of batch) if (!refused.has(line.key)) setQuantity(line.key, 0);
      added += result.created.reduce((sum, block) => sum + block.quantity, 0);
      problem = result.failed[0] ? (result.failed[0].errors[0] ?? "Some pieces were not saved. Try again.") : null;
    }

    if (problem) {
      toast.error(added ? `${count(added, "piece")} added. ${problem}` : problem);
      if (added) router.refresh();
      return;
    }
    onSaved?.();
    toast.success(`${count(added, "piece")} added`);
    router.push("/closet");
    router.refresh();
  }

  return { save, pending };
}
