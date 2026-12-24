import type { CSSProperties } from "react";

import { LEADING, type SetText } from "@/lib/share/type";
import { cn } from "@/lib/utils";

/**
 * Justified display type in the DOM: every line wears the width that fills the
 * measure. Sizes are fractions of the nearest `@container`, so it scales with
 * it. `per` is the width the text was set for, in the same unit.
 */
export function SetType({
  set,
  per,
  label,
  as: Tag = "p",
  className,
}: {
  set: SetText;
  per: number;
  /** The text as written, for screen readers. */
  label: string;
  as?: "h1" | "h2" | "p";
  className?: string;
}) {
  return (
    <Tag
      className={cn("font-display font-black", className)}
      style={{ fontSize: `${(set.size / per) * 100}cqw`, lineHeight: LEADING } as CSSProperties}
      aria-label={label}
    >
      {set.lines.map((line, i) => (
        <span
          key={i}
          aria-hidden
          className="block whitespace-nowrap"
          style={{ fontStretch: `${line.stretch}%`, letterSpacing: `${line.spacing}em`, marginLeft: `${line.hang}em`, height: `${line.lead}em` }}
        >
          {line.text}
        </span>
      ))}
    </Tag>
  );
}
