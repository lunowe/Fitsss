"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";

import { Chip, ChipRow, InsetGroup, LargeTitleHeader, Row } from "@/components/shell";
import { CATEGORIES, CATEGORY_LABELS, countFits, type Block, type Category } from "@/domain";

import { BlockTile } from "./BlockTile";
import { GroupTitle } from "./GroupTitle";
import { count } from "./labels";
import { matchesSearch } from "./search";

const ORDER = new Map(CATEGORIES.map((category, index) => [category, index]));

/** Category order from CATEGORIES, newest first inside a category (query order). */
function sortByCategory(blocks: Block[]): Block[] {
  return [...blocks].sort((a, b) => (ORDER.get(a.category) ?? 99) - (ORDER.get(b.category) ?? 99));
}

/**
 * The closet grid with its pinned category filter and inline search. Filtering
 * is client side over the blocks the server passed; the active category lives
 * in `?c=` so it survives a refresh or a shared link.
 */
export function ClosetBrowser({ blocks, archivedCount }: { blocks: Block[]; archivedCount: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");

  const counts = new Map<Category, number>();
  for (const block of blocks) counts.set(block.category, (counts.get(block.category) ?? 0) + block.quantity);

  const requested = searchParams.get("c");
  const present = CATEGORIES.filter((category) => (counts.get(category) ?? 0) > 0);
  const active: Category | "all" = requested && present.includes(requested as Category) ? (requested as Category) : "all";

  const total = blocks.reduce((sum, block) => sum + block.quantity, 0);

  const fits = countFits(blocks);

  const trimmed = query.trim();
  const scoped = active === "all" ? blocks : blocks.filter((block) => block.category === active);
  const matches = sortByCategory(trimmed ? scoped.filter((block) => matchesSearch(block, trimmed)) : scoped);

  const groups: { category: Category; items: Block[] }[] = [];
  for (const block of matches) {
    const last = groups.at(-1);
    if (last && last.category === block.category) last.items.push(block);
    else groups.push({ category: block.category, items: [block] });
  }

  function selectCategory(category: Category | "all") {
    const next = category === "all" ? pathname : `${pathname}?c=${category}`;
    router.replace(next, { scroll: false });
  }

  function toggleSearch() {
    if (searchOpen) setQuery("");
    setSearchOpen(!searchOpen);
  }

  return (
    <>
      <LargeTitleHeader
        title="Closet"
        subtitle={fits ? `${count(total, "piece")}, ${count(fits, "fit")}` : count(total, "piece")}
        trailing={
          <button
            type="button"
            onClick={toggleSearch}
            aria-label={searchOpen ? "Close search" : "Search closet"}
            aria-expanded={searchOpen}
            className="-mr-2.5 flex size-11 items-center justify-center text-tint transition-opacity duration-150 active:opacity-60"
          >
            {searchOpen ? <X size={22} strokeWidth={2.25} /> : <Search size={21} strokeWidth={2} />}
          </button>
        }
      >
        <ChipRow className="pb-2.5 pt-1.5">
          <Chip selected={active === "all"} onClick={() => selectCategory("all")}>
            All
          </Chip>
          {present.map((category) => (
            <Chip key={category} selected={active === category} onClick={() => selectCategory(category)}>
              {CATEGORY_LABELS[category]}
              <span className="tabular-nums opacity-70">{counts.get(category)}</span>
            </Chip>
          ))}
        </ChipRow>
      </LargeTitleHeader>

      {searchOpen ? (
        <div className="px-4 pb-3">
          <div className="flex h-11 items-center gap-2 rounded-xl bg-fill pl-3 focus-within:ring-2 focus-within:ring-tint">
            <Search size={17} className="shrink-0 text-label-2" aria-hidden />
            <input
              autoFocus
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Try navy tee"
              autoCapitalize="none"
              autoCorrect="off"
              enterKeyHint="search"
              aria-label="Search your closet"
              className="h-full min-w-0 flex-1 bg-transparent text-body text-label outline-none placeholder:text-label-2 [&::-webkit-search-cancel-button]:hidden"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="flex size-11 shrink-0 items-center justify-center text-label-2 active:opacity-60"
              >
                <X size={17} strokeWidth={2.25} />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {groups.length === 0 ? (
        <div className="px-8 py-14 text-center text-callout text-label-2">
          <p>
            {trimmed
              ? `Nothing matches “${trimmed}”${active === "all" ? "" : ` in ${CATEGORY_LABELS[active].toLowerCase()}`}.`
              : "Nothing here yet."}
          </p>
          {trimmed && active !== "all" ? (
            <button type="button" onClick={() => selectCategory("all")} className="mt-1 h-11 text-tint active:opacity-60">
              Search everything
            </button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-7">
          {groups.map((group) => (
            <section key={group.category}>
              {active === "all" ? <GroupTitle>{CATEGORY_LABELS[group.category]}</GroupTitle> : null}
              <div className="grid grid-cols-3 gap-2 px-4">
                {group.items.map((block) => (
                  <BlockTile key={block.id} block={block} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {archivedCount > 0 ? (
        <InsetGroup className="mx-4 mt-8">
          <Row href="/closet/archived" title="Archived" trailing={<span className="tabular-nums">{archivedCount}</span>} />
        </InsetGroup>
      ) : null}
    </>
  );
}
