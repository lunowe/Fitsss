import type { FitScore } from "@/domain";
import { cn } from "@/lib/utils";

/**
 * The fit score, set in the display face. The number itself is the graphic: it
 * wears wider letters the better the fit is.
 */
export function ScoreBadge({ score, className }: { score: number; className?: string }) {
  const stretch = Math.round(60 + (Math.min(100, Math.max(40, score)) - 40) * 1.5);
  return (
    <span
      className={cn("text-display tabular-nums transition-[font-stretch] duration-300 ease-out", className)}
      style={{ fontStretch: `${stretch}%` }}
      aria-label={`Fit score ${score} out of 100`}
      role="img"
    >
      {score}
    </span>
  );
}

/** What the score is made of: one bar and one sentence per part. */
export function ScoreBreakdown({ score, className }: { score: FitScore; className?: string }) {
  return (
    <ul className={cn("space-y-4", className)}>
      {score.parts.map((part) => (
        <li key={part.id}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-headline">{part.label}</span>
            <span className="text-headline tabular-nums">{part.value}</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-fill" aria-hidden>
            <div className="h-full rounded-full bg-ink" style={{ width: `${part.value}%` }} />
          </div>
          <p className="mt-1.5 text-subhead text-label-2">{part.note}</p>
        </li>
      ))}
    </ul>
  );
}
