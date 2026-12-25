import type { Metadata } from "next";

import { typeLabelOf } from "@/components/closet/labels";
import { BackButton, LargeTitleHeader, Screen } from "@/components/shell";
import { TasteScreen, type TasteBlockInfo } from "@/components/taste/TasteScreen";
import { listBlocks } from "@/server/blocks-queries";
import { listStyles } from "@/server/styles-queries";
import { getTasteOverview } from "@/server/taste-queries";

export const metadata: Metadata = {
  title: "Taste",
};

export default async function TastePage() {
  const [overview, styles, blocks] = await Promise.all([
    getTasteOverview(),
    listStyles(),
    listBlocks(),
  ]);

  // The strips only ever reference pieces the user still owns, so the lookup is
  // built once here and the client just misses out archived ids.
  const blockInfo: Record<string, TasteBlockInfo> = {};
  for (const block of blocks) {
    blockInfo[block.id] = {
      id: block.id,
      title: typeLabelOf(block),
      label: block.label,
      typeId: block.typeId,
      variant: block.variant,
      fit: block.fit,
      pattern: block.pattern,
      color: { hex: block.color.hex },
      secondaryColor: block.secondaryColor ? { hex: block.secondaryColor.hex } : null,
      patternColor: block.patternColor ? { hex: block.patternColor.hex } : null,
    };
  }

  const choices = overview.totalEvents;

  return (
    <Screen>
      <LargeTitleHeader
        leading={<BackButton href="/you" label="You" />}
        title="Taste"
        subtitle={choices ? `${choices} ${choices === 1 ? "choice" : "choices"} made so far` : "What your fits lean towards"}
      />
      <TasteScreen
        overview={overview}
        styles={styles.map((style) => ({ id: style.id, name: style.name }))}
        blocks={blockInfo}
      />
    </Screen>
  );
}
