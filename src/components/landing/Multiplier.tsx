"use client";

import Link from "next/link";
import { useState } from "react";

import type { Shape } from "@/components/outfit/layout-core";
import { CATEGORIES, countFits, paperHex, type Block } from "@/domain";
import { cn } from "@/lib/utils";

import { DemoGarment } from "./DemoFit";
import { Justified } from "./Justified";

/** Tap order starts with the least that makes an outfit: 1 × 1 × 1. */
const STARTING = 3;

/**
 * The arithmetic that sells the app, done by the visitor's own thumb: every
 * garment they tap multiplies the number, and the number gets wider with it.
 */
export function Multiplier({ closet, shapes }: { closet: Block[]; shapes: Record<string, Shape> }) {
  const [owned, setOwned] = useState<Set<string>>(() => {
    const first = (["top", "bottom", "footwear"] as const).map((c) => closet.find((b) => b.category === c)!.id);
    return new Set(first.slice(0, STARTING));
  });
  const pieces = closet.filter((b) => owned.has(b.id));
  const fits = countFits(pieces);
  // Slim at one fit, oversized at a few thousand. Logarithmic, like the growth.
  const stretch = Math.min(150, 58 + Math.log10(Math.max(1, fits)) * 28);

  function toggle(id: string) {
    navigator.vibrate?.(8);
    setOwned((all) => {
      const next = new Set(all);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  const shelf = [...closet].filter((b) => b.category !== "accessory").sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category));

  return (
    <section className="bg-white text-black">
      <div className="mx-auto grid max-w-[1240px] gap-x-14 gap-y-8 px-5 py-20 md:grid-cols-[1fr_1.25fr] md:px-10 md:py-32">
        <div className="md:sticky md:top-10 md:self-start">
          <Justified size={18.87} lines={[["Every piece", 75.5], ["multiplies", 93.2]]} />
          <p className="mt-5 max-w-[36ch] text-[18px] leading-[1.45] text-black/75">
            Tap the clothes you own. A closet that feels like nothing to wear is usually a few hundred outfits nobody has tried.
          </p>
          <div className="mt-8" aria-live="polite">
            <p
              className="text-display origin-left whitespace-nowrap text-[clamp(72px,19vw,132px)] tabular-nums transition-[font-stretch] duration-300 ease-out"
              style={{ fontStretch: `${stretch}%` }}
            >
              {fits.toLocaleString("en-US")}
            </p>
            <p className="mt-1 text-[20px] font-semibold">
              {fits === 1 ? "outfit" : "outfits"} from {pieces.length} {pieces.length === 1 ? "piece" : "pieces"}
            </p>
          </div>
          <Link
            href="/register"
            className="mt-8 hidden h-16 w-fit items-center rounded-full bg-black px-8 text-[19px] font-bold text-white transition-transform duration-150 ease-out active:scale-[0.96] md:flex"
          >
            Count mine
          </Link>
        </div>

        <ul className="grid grid-cols-4 gap-x-2 gap-y-3 md:grid-cols-5 md:gap-3">
          {shelf.map((block) => {
            const on = owned.has(block.id);
            return (
              <li key={block.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={block.label}
                  onClick={() => toggle(block.id)}
                  className={cn(
                    "relative flex aspect-square w-full items-center justify-center rounded-2xl p-2 transition-[background-color,transform] duration-150 ease-out active:scale-90",
                    !on && "!bg-transparent",
                  )}
                  style={{ backgroundColor: paperHex("butter") }}
                >
                  <span
                    className={cn("block transition-opacity duration-150", on ? "opacity-100" : "opacity-55")}
                    style={shapes[block.id].aspect >= 1 ? { width: "100%", aspectRatio: shapes[block.id].aspect } : { height: "100%", aspectRatio: shapes[block.id].aspect }}
                  >
                    <DemoGarment id={block.id} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <Link
          href="/register"
          className="flex h-16 items-center justify-center rounded-full bg-black px-8 text-[19px] font-bold text-white transition-transform duration-150 ease-out active:scale-[0.96] md:hidden"
        >
          Count mine
        </Link>
      </div>
    </section>
  );
}
