"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { createBlocks } from "@/server/blocks";

import { OFFLINE, attempt } from "../attempt";
import { count } from "../labels";
import { saveKeyFor, settleSave } from "../saveKey";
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
  const { lines, keepOnly } = useCart();
  const [pending, setPending] = useState(false);

  async function save() {
    setPending(true);
    let left: CartLine[] = lines;
    let added = 0;
    let problem: string | null = null;

    for (let at = 0; at < lines.length && !problem; at += BATCH) {
      const batch = lines.slice(at, at + BATCH);
      const inputs = cartInputs(batch);
      const result = await attempt(() => createBlocks(inputs, saveKeyFor("cart", inputs)));
      if (!result) {
        problem = OFFLINE;
        break;
      }
      settleSave("cart");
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
