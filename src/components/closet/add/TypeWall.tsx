"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

import { BackButton, Chip, ChipRow, LargeTitleHeader, Screen } from "@/components/shell";
import { getCatalogCategory, listCategories, pieceTypesForCategoryId } from "@/domain";
import { STARTER_SECTIONS, starterInput } from "@/domain/starter";

import { Garment } from "../Garment";
import { TILE_ASPECT } from "../labels";
import { ADD_ORDER, showcase } from "./order";
import { ReadyBar } from "./ReadyBar";
import { TypeTile } from "./TypeTile";

/** One tee, one pair of jeans, one pair of shoes: the wall in miniature. */
const TEASER = STARTER_SECTIONS.filter((s) => ["top", "bottom", "footwear"].includes(s.category)).map((s) =>
  starterInput(s.presets[0]),
);

/** Every kind of piece on one page. The chips jump, so nothing is a level deeper. */
export function TypeWall() {
  // The user's own categories follow the built-in ones; an empty one has nothing to tap.
  const sections = [...ADD_ORDER.flatMap((id) => getCatalogCategory(id) ?? []), ...listCategories().filter((c) => c.custom)]
    .map((category) => ({ ...category, types: pieceTypesForCategoryId(category.id) }))
    .filter((category) => category.types.length > 0);

  // The sections stream in after the browser has already looked for the hash.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id) return;
    const timer = setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: "start" }), 0);
    return () => clearTimeout(timer);
  }, []);

  function jump(category: string) {
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(category)?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
  }

  return (
    <Screen hasBottomBar>
      <LargeTitleHeader title="Add pieces" leading={<BackButton href="/closet" label="Closet" />}>
        <ChipRow className="pb-2.5 pt-1.5">
          {sections.map(({ id, label }) => (
            <Chip key={id} aria-pressed={undefined} onClick={() => jump(id)}>
              {label}
            </Chip>
          ))}
        </ChipRow>
      </LargeTitleHeader>

      <div className="space-y-7 px-4">
        <Link
          href="/welcome"
          className="flex items-center gap-3 rounded-[20px] bg-card p-3 transition-transform duration-150 ease-out active:scale-[0.98]"
        >
          <span className="flex shrink-0 gap-1">
            {TEASER.map((piece) => (
              <span key={piece.typeId} className="block size-11">
                <Garment piece={piece} />
              </span>
            ))}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-headline">Tap what you own</span>
            <span className="block text-subhead text-label-2">One tap each</span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-label-3" aria-hidden />
        </Link>

        {sections.map(({ id, label, role, types }) => (
          <section key={id} id={id} className="scroll-mt-[calc(env(safe-area-inset-top)+108px)]">
            <h2 className="mb-2.5 text-title-3">{label}</h2>
            <ul className="grid grid-cols-3 gap-2">
              {types.map((type) => (
                <li key={type.id}>
                  <TypeTile
                    href={`/closet/add/${id}/${type.id}`}
                    label={type.label}
                    piece={showcase(type)}
                    aspect={TILE_ASPECT[role]}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <ReadyBar />
    </Screen>
  );
}
