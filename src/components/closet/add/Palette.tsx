"use client";

import type { ReactNode } from "react";

import { Swatch } from "@/components/shell";
import { PALETTE, getPaletteColor, paletteToBlockColor, type BlockColor, type PaletteColor } from "@/domain";
import { cn } from "@/lib/utils";

import { colorKey } from "./cart";

/** 44px cells that stretch to fill the row, so no swatch is hard to hit. */
export const SWATCH_GRID = "grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] justify-items-center";

/** 36px of colour in a 44px target. Every swatch keeps a hairline, for black on black. */
export function PaletteSwatch({
  color,
  selected,
  onPick,
}: {
  color: PaletteColor | BlockColor;
  selected: boolean;
  onPick: () => void;
}) {
  return (
    <span className="flex size-11 items-center justify-center">
      <Swatch
        hex={color.hex}
        label={color.name}
        selected={selected}
        onClick={onPick}
        className="touch-manipulation ring-1 ring-inset ring-separator after:absolute after:-inset-1"
      />
    </span>
  );
}

/**
 * The whole palette as one dense block: the colours this piece usually comes
 * in first, then everything else. `children` are extra cells at the end.
 */
export function Palette({
  suggested = [],
  selected,
  onPick,
  children,
  className,
}: {
  suggested?: readonly string[];
  selected: readonly BlockColor[];
  onPick: (color: BlockColor) => void;
  children?: ReactNode;
  className?: string;
}) {
  const keys = new Set(selected.map(colorKey));
  const first = suggested.map(getPaletteColor).filter((c) => c !== undefined);
  const rest = PALETTE.filter((c) => !suggested.includes(c.id));
  const cell = (color: PaletteColor) => (
    <PaletteSwatch
      key={color.id}
      color={color}
      selected={keys.has(`p:${color.id}`)}
      onPick={() => onPick(paletteToBlockColor(color.id))}
    />
  );
  return (
    <div className={className}>
      {first.length ? <div className={cn(SWATCH_GRID, "mb-2 border-b border-separator pb-2")}>{first.map(cell)}</div> : null}
      <div className={SWATCH_GRID}>
        {rest.map(cell)}
        {children}
      </div>
    </div>
  );
}
