import type { ElementType } from "react";

import { cn } from "@/lib/utils";

/**
 * A headline justified by fit: every line fills the same measure, short lines
 * in oversized letters and long ones in slim. `size` is the font size in
 * container-query units, so the block scales as one piece.
 */
export function Justified({
  lines,
  size,
  as: Tag = "h2",
  className,
}: {
  /** Text and its font-stretch percentage, tuned by eye against the measure. */
  lines: readonly (readonly [text: string, stretch: number])[];
  size: number;
  as?: ElementType;
  className?: string;
}) {
  return (
    <div className={cn("[container-type:inline-size]", className)}>
      <Tag className="text-display" style={{ fontSize: `${size}cqw`, lineHeight: 0.86 }}>
        {lines.map(([text, stretch]) => (
          <span key={text} className="block whitespace-nowrap" style={{ fontStretch: `${stretch}%`, letterSpacing: stretch < 80 ? "0" : undefined }}>
            {text}{" "}
          </span>
        ))}
      </Tag>
    </div>
  );
}
