import { cn } from "@/lib/utils";

/**
 * The name, wearing its three fits: slim, regular, oversized. Size it with a
 * font-size class or style; colour is inherited.
 */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span role="img" aria-label="Fitsss" className={cn("text-display inline-flex items-baseline whitespace-nowrap", className)}>
      <span aria-hidden>Fit</span>
      <span aria-hidden className="wear-slim">s</span>
      <span aria-hidden>s</span>
      <span aria-hidden className="wear-oversized">s</span>
    </span>
  );
}
