"use client";

import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** 38px pill toggle. Selected chips are ink-filled. */
export function Chip({
  selected = false,
  leading,
  className,
  children,
  ...props
}: ComponentProps<"button"> & { selected?: boolean; leading?: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        // The pseudo-element grows the 38px pill to a 44px+ target.
        "relative inline-flex h-[38px] shrink-0 after:absolute after:-inset-y-1 after:inset-x-0 items-center gap-1.5 rounded-full px-3.5 text-subhead font-medium transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.97] disabled:opacity-40",
        selected ? "bg-ink text-ink-fg" : "bg-fill text-label",
        className,
      )}
      {...props}
    >
      {leading}
      {children}
    </button>
  );
}

/** Horizontally scrolling chip row with edge padding and hidden scrollbar. */
export function ChipRow({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex gap-2 overflow-x-auto px-4 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className,
      )}
      {...props}
    />
  );
}
