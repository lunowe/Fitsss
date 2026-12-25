"use client";

import { memo, useState, type CSSProperties, type MouseEvent } from "react";

import { Garment } from "@/components/closet/Garment";
import { sentenceCase } from "@/components/closet/labels";
import { backdropFor } from "@/domain/backdrops";
import { getPaletteColor } from "@/domain/colors";
import { starterInput, type StarterPreset } from "@/domain/starter";
import { cn } from "@/lib/utils";

import { cycle, toggle } from "./starterStore";
import styles from "./wall.module.css";

/**
 * One piece on the wall. Tapping it says "I own this": paper floods in from
 * under the finger and the garment jumps. The dot is the next colour along.
 */
export const StarterTile = memo(function StarterTile({
  preset,
  picked,
  paperKey,
  className,
}: {
  preset: StarterPreset;
  /** Colour index when owned, undefined when not. */
  picked: number | undefined;
  /** Seeds the choice of paper, so neighbours differ. */
  paperKey: string;
  /** Sets the aspect ratio. */
  className?: string;
}) {
  // Counts touches, so only a tile the user touched ever animates.
  const [touches, setTouches] = useState(0);
  const [origin, setOrigin] = useState<CSSProperties>();
  const owned = picked !== undefined;
  const input = starterInput(preset, picked);
  const name = `${input.color.name} ${preset.noun}`;
  const paper = backdropFor([input.color.hex], paperKey);
  const next = getPaletteColor(preset.colors[((picked ?? 0) + 1) % preset.colors.length]);

  function tap(event: MouseEvent<HTMLButtonElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    // A keyboard press has no pointer position; the flood then starts in the middle.
    if (event.detail > 0) {
      setOrigin({
        "--x": `${((event.clientX - box.left) / box.width) * 100}%`,
        "--y": `${((event.clientY - box.top) / box.height) * 100}%`,
      } as CSSProperties);
    }
    setTouches(touches + 1);
    navigator.vibrate?.(8);
    toggle(preset.id);
  }

  return (
    <li className={cn("relative", owned && styles.owned)}>
      <button
        type="button"
        aria-pressed={owned}
        aria-label={name}
        onClick={tap}
        className={cn(
          "relative isolate block w-full touch-manipulation overflow-hidden rounded-[20px] bg-card transition-transform duration-150 ease-out active:scale-[0.95]",
          className,
        )}
        style={origin}
      >
        <span
          aria-hidden
          className={cn("absolute inset-0 -z-10 transition-colors duration-200", styles.paper)}
          style={{ backgroundColor: paper.hex }}
        />
        <span aria-hidden className={cn("absolute inset-x-[9%] bottom-[26px] top-[7%]", styles.garment)}>
          <span key={owned ? touches : "off"} className={cn("block size-full", owned && touches > 0 && styles.pop)}>
            <Garment piece={input} />
          </span>
        </span>
        <span
          aria-hidden
          className={cn(
            "absolute inset-x-1 bottom-1.5 truncate text-center text-caption font-medium transition-colors duration-150",
            !owned && "text-label-2",
          )}
          style={owned ? { color: paper.ink } : undefined}
        >
          {sentenceCase(preset.noun)}
        </span>
      </button>
      {owned && next ? (
        <button
          type="button"
          aria-label={`Make the ${name.toLowerCase()} ${next.name.toLowerCase()}`}
          onClick={() => {
            setTouches(touches + 1);
            navigator.vibrate?.(5);
            cycle(preset.id);
          }}
          className="absolute -right-1 -top-1 flex size-11 touch-manipulation items-center justify-center rounded-full"
        >
          <span
            key={next.id}
            aria-hidden
            className={cn("size-5 rounded-full border-2", styles.bump)}
            style={{ backgroundColor: next.hex, borderColor: paper.ink }}
          />
        </button>
      ) : null}
    </li>
  );
});
