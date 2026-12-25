import { CATEGORY_LABELS, PATTERN_LABELS, type Block } from "@/domain";

import { materialLabelOf, typeLabelOf, variationLabelOf } from "./labels";

/**
 * Everyday words for things the catalog calls something else. The key is what
 * people type, the values are words that appear in a piece's own description.
 */
const SYNONYMS: Record<string, readonly string[]> = {
  tee: ["t-shirt"],
  tees: ["t-shirt"],
  tshirt: ["t-shirt"],
  tshirts: ["t-shirt"],
  jumper: ["sweater", "sweatshirt"],
  pullover: ["sweater", "sweatshirt", "hoodie"],
  knitwear: ["sweater", "cardigan", "turtleneck", "knit"],
  crewneck: ["crewneck", "sweatshirt"],
  hoody: ["hoodie"],
  trainers: ["sneakers"],
  kicks: ["sneakers"],
  runners: ["running"],
  pants: ["jeans", "chinos", "trousers", "pants", "sweatpants"],
  trousers: ["jeans", "chinos", "trousers", "cargo", "sweatpants"],
  joggers: ["sweatpants"],
  tracksuit: ["sweatpants", "sweatshirt"],
  denim: ["denim", "jeans"],
  jacket: ["jacket", "blazer", "puffer", "parka", "bomber"],
  coat: ["coat", "parka"],
  raincoat: ["rain"],
  mac: ["trench"],
  suit: ["blazer", "trousers"],
  hat: ["cap", "beanie"],
  shades: ["sunglasses"],
  glasses: ["sunglasses"],
  purse: ["bag", "tote"],
  rucksack: ["backpack"],
  bag: ["bag", "tote", "backpack"],
  gown: ["dress"],
  plaid: ["check"],
  checked: ["check"],
  checkered: ["check"],
  tartan: ["check"],
  striped: ["stripe"],
  stripes: ["stripe"],
  stripy: ["stripe"],
  floral: ["print"],
  patterned: ["stripe", "check", "print", "graphic"],
  gray: ["grey"],
  tan: ["tan", "camel", "beige"],
  khaki: ["beige", "sand", "olive"],
};

function haystackOf(block: Block): string {
  return [
    block.label,
    block.nickname ?? "",
    block.notes ?? "",
    block.color.name,
    block.color.family === "neutral" ? "" : block.color.family,
    block.secondaryColor?.name ?? "",
    block.patternColor?.name ?? "",
    typeLabelOf(block),
    variationLabelOf(block),
    materialLabelOf(block),
    block.pattern,
    PATTERN_LABELS[block.pattern],
    CATEGORY_LABELS[block.category],
  ]
    .join(" ")
    .toLowerCase();
}

/** Accents off, so "chloe" finds "Chloé". */
const plain = (text: string) => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

/** Words begin where the last one ended: "red" must not find "striped" or "tapered". */
const startsAWord = (haystack: string, word: string) =>
  haystack.startsWith(word) || haystack.includes(` ${word}`) || haystack.includes(`-${word}`);

/**
 * Matches when every word of the query describes the piece, in any order.
 * Words match from their beginning, so results arrive while still typing.
 */
export function matchesSearch(block: Block, query: string): boolean {
  const words = plain(query)
    .replace(/\bt[\s-]?(shirts?)\b/g, "t$1")
    .split(/[\s,/]+/)
    .filter(Boolean);
  if (!words.length) return true;
  const haystack = plain(haystackOf(block)).replace(/[\s,/]+/g, " ");
  return words.every((word) => {
    if (startsAWord(haystack, word)) return true;
    const singular = word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : word;
    if (singular !== word && startsAWord(haystack, singular)) return true;
    const known =
      SYNONYMS[word] ??
      SYNONYMS[singular] ??
      // Half-typed: "train" is on its way to "trainers".
      (word.length >= 4 ? Object.entries(SYNONYMS).find(([key]) => key.startsWith(word))?.[1] : undefined);
    return known?.some((alias) => startsAWord(haystack, alias)) ?? false;
  });
}
