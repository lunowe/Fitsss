"use client";

import { useLayoutEffect, useRef, useState } from "react";

import type { Backdrop } from "@/domain";

export interface PaperSheet {
  backdrop: Backdrop;
  /** Where the new roll comes from. */
  from: "top" | "left" | "right";
}

const START = { top: "translate3d(0,-101%,0)", left: "translate3d(-101%,0,0)", right: "translate3d(101%,0,0)" };

/** Seamless studio paper. A new colour is pulled across the old one. */
export function Paper({ sheet }: { sheet: PaperSheet }) {
  const [{ under, over }, setSheets] = useState<{ under: PaperSheet; over: PaperSheet | null }>({ under: sheet, over: null });
  const current = over ?? under;
  if (current.backdrop.id !== sheet.backdrop.id) setSheets({ under: current, over: sheet });

  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!over || !ref.current) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pull = ref.current.animate([{ transform: START[over.from] }, { transform: "translate3d(0,0,0)" }], {
      duration: still ? 0 : 420,
      easing: "cubic-bezier(0.16, 1, 0.3, 1)",
    });
    pull.onfinish = () => setSheets((s) => (s.over === over ? { under: over, over: null } : s));
    return () => pull.cancel();
  }, [over]);

  return (
    <div aria-hidden className="absolute inset-x-0 bottom-[calc(var(--tabbar-h)+env(safe-area-inset-bottom))] top-0 overflow-clip" style={{ backgroundColor: under.backdrop.hex }}>
      {over ? (
        <div ref={ref} key={over.backdrop.id} className="absolute inset-0 will-change-transform" style={{ backgroundColor: over.backdrop.hex }} />
      ) : null}
    </div>
  );
}
