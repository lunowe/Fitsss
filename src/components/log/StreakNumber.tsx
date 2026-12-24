import { cn } from "@/lib/utils";

/** The streak as a number that puts on width for every day it grows, up to a month. */
export function StreakNumber({ days, className }: { days: number; className?: string }) {
  const stretch = 60 + (Math.min(30, Math.max(0, days)) / 30) * 90;
  return (
    <span
      className={cn(
        "text-display tabular-nums transition-[font-stretch] duration-700 ease-[var(--ease-land)] motion-reduce:transition-none",
        className,
      )}
      style={{ fontStretch: `${Math.round(stretch)}%` }}
    >
      {days}
    </span>
  );
}
