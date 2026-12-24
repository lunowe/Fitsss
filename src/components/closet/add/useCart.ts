"use client";

import { useMemo, useSyncExternalStore } from "react";

import { cartCount, type CartInput, type CartLine } from "./cart";
import {
  addLines,
  clearCart,
  getServerSnapshot,
  getSnapshot,
  keepOnlyLines,
  subscribe,
  updateQuantity,
} from "./cartStore";

export interface Cart {
  lines: CartLine[];
  /** Total pieces, i.e. the sum of every line's quantity. */
  count: number;
  add: (inputs: CartInput[]) => void;
  setQuantity: (key: string, quantity: number) => void;
  keepOnly: (keys: string[]) => void;
  clear: () => void;
}

/**
 * The pieces waiting to be added. The store is module level and mirrored into
 * sessionStorage, so any screen can read it and a refresh keeps it.
 */
export function useCart(): Cart {
  const lines = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return useMemo(
    () => ({
      lines,
      count: cartCount(lines),
      add: addLines,
      setQuantity: updateQuantity,
      keepOnly: keepOnlyLines,
      clear: clearCart,
    }),
    [lines],
  );
}
