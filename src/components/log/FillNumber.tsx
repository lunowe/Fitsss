import { setType } from "@/lib/share/type";
import { cn } from "@/lib/utils";

const COUNT = new Intl.NumberFormat("en-GB");

/**
 * A number that fills its line the way clothes fill out: a short one is worn
 * oversized, a long one slim.
 */
export function FillNumber({
  value,
  maxSize = 38,
  className,
}: {
  value: number;
  /** Tallest the digits may get, in percent of the line's width. */
  maxSize?: number;
  className?: string;
}) {
  const text = COUNT.format(value);
  const set = setType(text, { width: 100, height: 100, maxLines: 1, maxSize });
  const [line] = set.lines;
  return (
    <span className={cn("@container block w-full", className)}>
      <span
        className="text-display block whitespace-nowrap"
        style={{
          fontSize: `${set.size}cqw`,
          fontStretch: `${line.stretch}%`,
          letterSpacing: `${line.spacing}em`,
          marginLeft: `${line.hang}em`,
          lineHeight: 0.8,
        }}
      >
        {text}
      </span>
    </span>
  );
}
