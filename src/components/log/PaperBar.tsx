"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * The nav bar for screens that open on full-bleed paper: invisible over the
 * paper, then the usual blurred bar with an inline title once `children` (the
 * paper) has scrolled away. `leading` and `trailing` take the paper's ink while
 * they sit on it.
 */
export function PaperBar({
  title,
  ink,
  leading,
  trailing,
  early = 0,
  children,
}: {
  title: string;
  /** The paper's text colour. */
  ink: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  /** Collapse this many pixels before the paper ends, so its text never runs under the bar. */
  early?: number;
  children: ReactNode;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const target = end.current;
    const row = bar.current;
    if (!target || !row) return;
    const io = new IntersectionObserver(
      ([entry]) => setCollapsed(!entry.isIntersecting && entry.boundingClientRect.top < window.innerHeight / 2),
      { rootMargin: `-${Math.round(row.getBoundingClientRect().height)}px 0px 0px 0px` },
    );
    io.observe(target);
    return () => io.disconnect();
  }, []);

  return (
    <>
      <div
        ref={bar}
        className={cn(
          "fixed inset-x-0 top-0 z-40 border-b pt-[env(safe-area-inset-top)] transition-colors duration-200",
          collapsed ? "border-separator bg-bg/80 text-tint backdrop-blur-xl" : "pointer-events-none border-transparent",
        )}
        style={collapsed ? undefined : { color: ink }}
      >
        <div className="mx-auto flex h-11 w-full max-w-[480px] items-center px-4">
          <div className="pointer-events-auto flex min-w-11 items-center justify-start">{leading}</div>
          {/* The page's own h1 is the accessible title. */}
          <div
            aria-hidden
            className={cn(
              "flex-1 truncate px-2 text-center text-headline text-label transition-opacity duration-200",
              collapsed ? "opacity-100" : "opacity-0",
            )}
          >
            {title}
          </div>
          <div className="pointer-events-auto flex min-w-11 items-center justify-end">{trailing}</div>
        </div>
      </div>
      <div className="relative">
        {children}
        <div ref={end} aria-hidden className="pointer-events-none absolute h-px w-px" style={{ bottom: early }} />
      </div>
    </>
  );
}
