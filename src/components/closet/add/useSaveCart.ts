"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { OFFLINE } from "../attempt";
import { count } from "../labels";
import { sendPieces, settlePending } from "../pendingSave";
import { cartInputs, type CartLine } from "./cart";
import { useCart } from "./useCart";

/** The server takes this many lines at once. */
const BATCH = 60;

/**
 * Writes the waiting pieces to the closet. Whatever does not make it stays
 * waiting, so a dropped connection never costs anyone their picks.
 */
export function useSaveCart(onSaved?: () => void) {
  const router = useRouter();
  const { lines, keepOnly, setQuantity } = useCart();
  const [pending, setPending] = useState(false);

  async function save() {
    setPending(true);
    let added = 0;
    let problem: string | null = null;

    const stored = await settlePending("cart");
    if (!stored) {
      setPending(false);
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
    let left = waiting;

    for (let at = 0; at < waiting.length && !problem; at += BATCH) {
      const batch = waiting.slice(at, at + BATCH);
      const inputs = cartInputs(batch);
      const result = await sendPieces("cart", batch.map((line, i) => ({ id: line.key, input: inputs[i] })));
      if (!result) {
        problem = OFFLINE;
        break;
      }
      const refused = new Set(result.failed.map((f) => batch[f.index]?.key));
      left = left.filter((line) => refused.has(line.key) || !batch.includes(line));
      keepOnly(left.map((line) => line.key));
      added += result.created.reduce((sum, block) => sum + block.quantity, 0);
      problem = result.failed[0] ? (result.failed[0].errors[0] ?? "Some pieces were not saved. Try again.") : null;
    }

    setPending(false);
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
