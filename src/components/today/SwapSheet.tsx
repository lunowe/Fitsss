"use client";

import { BlockThumb } from "@/components/closet/BlockTile";
import { headlineOf } from "@/components/closet/labels";
import { Sheet } from "@/components/shell";
import { blocksForSlots, scoreFit, slotsFromBlocks, type Block, type OccasionId, type OutfitSlots, type WeatherSnapshot } from "@/domain";
import { cn } from "@/lib/utils";

const SLOT_NOUN = {
  outerwear: "jacket",
  layer: "layer",
  top: "top",
  fullbody: "piece",
  bottom: "bottoms",
  footwear: "shoes",
  accessory: "accessory",
} as const;

/** Everything that could take this piece's place, best score first. */
export function SwapSheet({
  current,
  slots,
  blocks,
  occasion,
  weather,
  pending,
  onPick,
  onClose,
}: {
  /** The piece being replaced, or null when the sheet is closed. */
  current: Block | null;
  slots: OutfitSlots;
  blocks: Block[];
  occasion: OccasionId;
  weather: WeatherSnapshot;
  pending: boolean;
  onPick: (block: Block) => void;
  onClose: () => void;
}) {
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const worn = blocksForSlots(slots, byId);
  const options = current
    ? blocks
        .filter((b) => b.category === current.category && !b.archivedAt)
        .map((block) => ({
          block,
          score: scoreFit(
            blocksForSlots(slotsFromBlocks(worn.map((b) => (b.id === current.id ? block : b))), byId),
            { occasion, weather },
          ).total,
        }))
        .sort((a, b) => b.score - a.score)
    : [];

  return (
    <Sheet
      open={current !== null}
      onOpenChange={(open) => !open && onClose()}
      title={current ? `Swap the ${SLOT_NOUN[current.category]}` : "Swap"}
      description="The number is what the whole fit would score."
    >
      <div className="grid grid-cols-3 gap-2.5 pb-2">
        {options.map(({ block, score }) => {
          const selected = block.id === current?.id;
          return (
            <button
              key={block.id}
              type="button"
              disabled={pending}
              aria-pressed={selected}
              aria-label={`${block.label}, fit score ${score}`}
              onClick={() => onPick(block)}
              className="text-left transition-transform duration-150 ease-out active:scale-[0.97] disabled:opacity-40"
            >
              <BlockThumb
                block={block}
                size={76}
                className={cn("rounded-xl", selected && "outline outline-[3px] -outline-offset-[3px] outline-ink")}
              >
                <span className="absolute bottom-1.5 right-2 text-footnote font-bold tabular-nums">{score}</span>
              </BlockThumb>
              <p className="mt-1.5 truncate px-0.5 text-caption text-label-2">{headlineOf(block)}</p>
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}
