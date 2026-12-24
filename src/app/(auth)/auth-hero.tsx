"use client";

import { useState } from "react";

import { Wordmark } from "@/components/brand/Wordmark";
import { FitSheet, type DrawablePiece } from "@/components/outfit";
import { derive, getBackdrop, paletteToBlockColor, type BlockInput, type Pattern } from "@/domain";

function piece(typeId: string, cut: string, color: string, pattern: Pattern = "solid", second?: string): DrawablePiece {
  const input: BlockInput = { typeId, color: paletteToBlockColor(color), pattern, quantity: 1 };
  const { category, label } = derive(input);
  const shaped = category === "footwear" || category === "accessory" ? { variant: cut } : { fit: cut };
  return { ...input, ...shaped, category, label, secondaryColor: second ? paletteToBlockColor(second) : undefined };
}

const FITS: readonly { paper: string; pieces: DrawablePiece[] }[] = [
  {
    paper: "bubblegum",
    pieces: [
      piece("leather-jacket", "regular", "black"),
      piece("t-shirt", "regular", "navy", "stripe", "white"),
      piece("cargo-pants", "relaxed", "olive"),
      piece("sneakers", "high-top", "red"),
      piece("beanie", "cuffed", "mustard"),
    ],
  },
  {
    paper: "butter",
    pieces: [
      piece("denim-jacket", "relaxed", "denim"),
      piece("hoodie", "regular", "burgundy"),
      piece("trousers", "wide", "cream"),
      piece("sneakers", "low-top", "white"),
      piece("cap", "baseball", "forest"),
    ],
  },
  {
    paper: "cobalt",
    pieces: [
      piece("trench-coat", "regular", "beige"),
      piece("sweatshirt", "relaxed", "orange"),
      piece("jeans", "straight", "light-blue"),
      piece("loafers", "penny", "burgundy"),
      piece("tote", "canvas-tote", "off-white"),
    ],
  },
  {
    paper: "mint",
    pieces: [
      piece("shirt", "relaxed", "rust", "check", "cream"),
      piece("t-shirt", "regular", "white"),
      piece("jeans", "wide", "indigo"),
      piece("boots", "chelsea", "black"),
      piece("beanie", "fisherman", "red"),
    ],
  },
];

/**
 * The brand moment above the form: a fit on its paper, in front of the name.
 * Tapping it deals the next one, so the app is already playable at the door.
 */
export function AuthHero({ start }: { start: number }) {
  const [at, setAt] = useState(start);
  const fit = FITS[at % FITS.length];
  const paper = getBackdrop(fit.paper);

  // The drawings are clipped to their own boxes: some art has a second view beside the crop.
  return (
    <button
      type="button"
      onClick={() => setAt(at + 1)}
      aria-label="Fitsss. Show another fit"
      className="relative block w-full flex-1 basis-[clamp(190px,46dvh,460px)] cursor-pointer touch-manipulation overflow-hidden transition-colors duration-300"
      style={{ backgroundColor: paper?.hex, color: paper?.ink }}
    >
      <span className="absolute inset-x-0 top-[calc(env(safe-area-inset-top)+14px)] flex justify-center">
        <Wordmark className="text-[min(25.5vw,124px)]" />
      </span>
      <span className="absolute inset-x-0 bottom-9 top-[calc(env(safe-area-inset-top)+min(17vw,84px))] flex justify-center">
        <FitSheet
          key={at}
          pieces={fit.pieces}
          backdrop={fit.paper}
          enter={at !== start}
          className="h-full w-auto overflow-visible rounded-none !bg-transparent [&_svg]:!overflow-hidden"
        />
      </span>
    </button>
  );
}
