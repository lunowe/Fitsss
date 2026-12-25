import type { Metadata } from "next";

import { BackButton, LargeTitleHeader, Screen } from "@/components/shell";
import { StylesManager } from "@/components/styles/StylesManager";
import {
  blocksForSlots,
  composeOutfits,
  hashString,
  parseWords,
  type Block,
  type OutfitSlots,
  type WeatherSnapshot,
} from "@/domain";
import { listBlocks } from "@/server/blocks-queries";
import { listStyles, type Style } from "@/server/styles-queries";

export const metadata: Metadata = {
  title: "Styles",
};

/** Cool enough for a layer, mild enough that little is ruled out. */
const MILD: WeatherSnapshot = { tempC: 15, condition: "clear", source: "manual" };

/**
 * A fit from this closet that shows a style: of a handful the stylist would
 * offer, the one using most of the words the style is written in.
 */
function exampleFor(style: Style, blocks: Block[]): OutfitSlots | undefined {
  const words = `${style.description}\n${style.rules ?? ""}`;
  const { want } = parseWords(words);
  const byId = new Map(blocks.map((block) => [block.id, block]));
  const said = (slots: OutfitSlots) =>
    blocksForSlots(slots, byId).reduce((sum, block) => {
      const tokens = `${block.label} ${block.typeId}`.split(/[^a-z-]+/).flatMap((t) => [t, t.replace(/s$/, "")]);
      return sum + new Set(tokens.filter((token) => want.has(token))).size;
    }, 0);
  return composeOutfits(blocks, { weather: MILD, occasion: "everyday", count: 24, words, seed: hashString(style.id) })
    .map(({ slots }) => ({ slots, hits: said(slots) }))
    .sort((a, b) => b.hits - a.hits)[0]?.slots;
}

export default async function StylesPage() {
  const [styles, blocks] = await Promise.all([listStyles(), listBlocks()]);

  const examples: Record<string, OutfitSlots> = {};
  for (const style of styles) {
    const slots = exampleFor(style, blocks);
    if (slots) examples[style.id] = slots;
  }

  return (
    <Screen>
      <LargeTitleHeader
        leading={<BackButton href="/you" label="You" />}
        title="Styles"
        subtitle={styles.length ? "How you actually dress" : undefined}
      />
      <StylesManager styles={styles} blocks={blocks} examples={examples} />
    </Screen>
  );
}
