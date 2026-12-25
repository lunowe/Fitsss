"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
import { MAX_QUANTITY } from "./cart";

const KEY =
  "flex size-11 items-center justify-center rounded-full text-label transition-transform duration-150 ease-out active:scale-90 disabled:opacity-40";

/**
 * Minus, count, plus. With `removable`, the minus turns into a trash icon at 1
 * and calls back with 0.
 */
export function QuantityStepper({
  quantity,
  onChange,
  label,
  removable = false,
}: {
  quantity: number;
  onChange: (quantity: number) => void;
  /** Accessible name of the thing being counted. */
  label: string;
  removable?: boolean;
}) {
  const atMin = quantity <= 1;
  return (
    <div className="flex h-11 w-fit shrink-0 items-center rounded-full bg-fill">
      <button
        type="button"
        aria-label={atMin && removable ? `Remove ${label}` : `One fewer ${label}`}
        disabled={atMin && !removable}
        onClick={() => onChange(quantity - 1)}
        className={KEY}
      >
        {atMin && removable ? <Trash2 size={17} aria-hidden /> : <Minus size={18} strokeWidth={2.25} aria-hidden />}
      </button>
      <span aria-live="polite" className="min-w-5 text-center text-subhead font-semibold tabular-nums text-label">
        {quantity}
      </span>
      <button
        type="button"
        aria-label={`One more ${label}`}
        disabled={quantity >= MAX_QUANTITY}
        onClick={() => onChange(quantity + 1)}
        className={KEY}
      >
        <Plus size={18} strokeWidth={2.25} aria-hidden />
      </button>
    </div>
  );
}
