"use client";

import { useLayoutEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

import styles from "./wall.module.css";

const format = (n: number) => Math.round(n).toLocaleString("en-US");

/** More fits, wider letters: slim at 1, fully oversized in the ten thousands. */
const stretchFor = (n: number) => Math.min(150, Math.round(62 + Math.log10(Math.max(1, n)) * 22));

/**
 * The number this app sells itself with. It rolls to its new value, gets wider
 * as it grows, and says how much the last tap was worth.
 */
export function FitCounter({ value, unit, className }: { value: number; unit: string; className?: string }) {
  const digits = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  // The previous value, tracked in render so the gain appears with the change.
  const [last, setLast] = useState({ value, unit, gain: 0, at: 0 });
  if (last.value !== value || last.unit !== unit) {
    setLast({ value, unit, gain: last.unit === unit ? value - last.value : 0, at: last.at + 1 });
  }

  // Layout effect: the remounted number must never flash its final value first.
  useLayoutEffect(() => {
    const node = digits.current;
    const from = shown.current;
    if (!node || from === value) return;
    const paint = (n: number) => {
      shown.current = n;
      node.textContent = format(n);
      node.style.fontStretch = `${stretchFor(n)}%`;
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      paint(value);
      return;
    }
    paint(from);
    let frame = 0;
    const start = performance.now();
    const duration = Math.min(900, 260 + Math.log10(Math.abs(value - from) + 1) * 160);
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      paint(from + (value - from) * (1 - (1 - t) ** 4));
      if (t < 1) frame = requestAnimationFrame(step);
      else paint(value);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return (
    <div className={cn("flex items-baseline gap-2", className)} aria-hidden>
      <span
        key={last.at}
        ref={digits}
        className={cn("text-display origin-left tabular-nums text-[clamp(44px,15vw,60px)]", last.at > 0 && styles.bump)}
        style={{ fontStretch: `${stretchFor(value)}%` }}
        suppressHydrationWarning
      >
        {format(value)}
      </span>
      <span className="text-title-3">{unit}</span>
      {last.gain > 0 && unit === "fits" ? (
        <span
          key={`gain-${last.at}`}
          className={cn("text-display wear-relaxed self-start pt-1.5 text-[18px] text-tint", styles.gain)}
        >
          +{format(last.gain)}
        </span>
      ) : null}
    </div>
  );
}
