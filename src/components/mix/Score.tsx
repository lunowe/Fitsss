"use client";

import { useEffect, useRef, useState } from "react";

import { ScoreBadge } from "@/components/outfit";

/** The score as a counter: it runs to every new value instead of jumping there. */
export function ScoreCounter({ score, className }: { score: number; className?: string }) {
  const [shown, setShown] = useState(score);
  const value = useRef(score);

  useEffect(() => {
    const from = value.current;
    if (from === score) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ms = still ? 0 : score < from ? 240 : Math.min(620, 160 + (score - from) * 7);
    const start = performance.now();
    let raf = requestAnimationFrame(function tick(now) {
      const t = ms ? Math.min(1, Math.max(0, now - start) / ms) : 1;
      const next = Math.round(from + (score - from) * (1 - (1 - t) ** 3));
      if (next !== value.current) {
        value.current = next;
        setShown(next);
      }
      if (t < 1) raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [score]);

  return <ScoreBadge score={shown} className={className} />;
}
