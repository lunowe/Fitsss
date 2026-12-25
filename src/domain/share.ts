import type { ArtOverride } from "./catalog-extension";
import { SLOT_CATEGORY, type OutfitSlot, type OutfitSlots } from "./outfit";
import type { Block, BlockColor, Category, Pattern } from "./types";

/**
 * What leaves the closet when a fit is shared: enough to draw it and name it,
 * nothing that identifies the piece or its owner (no ids, nicknames or notes).
 */
export interface SharedPiece {
  typeId: string;
  category: Category;
  color: Pick<BlockColor, "name" | "hex">;
  secondaryColor?: Pick<BlockColor, "name" | "hex">;
  patternColor?: Pick<BlockColor, "name" | "hex">;
  fit?: string;
  variant?: string;
  pattern: Pattern;
  /** The drawing itself, for a type or artwork that exists only in its owner's catalog. */
  drawing?: ArtOverride;
  label: string;
}

const colorOf = (c: BlockColor) => ({ name: c.name, hex: c.hex });

export function toSharedPiece(block: Block): SharedPiece {
  return {
    typeId: block.typeId,
    category: block.category,
    color: colorOf(block.color),
    ...(block.secondaryColor ? { secondaryColor: colorOf(block.secondaryColor) } : {}),
    ...(block.patternColor ? { patternColor: colorOf(block.patternColor) } : {}),
    ...(block.fit ? { fit: block.fit } : {}),
    ...(block.variant ? { variant: block.variant } : {}),
    pattern: block.pattern,
    label: block.label,
  };
}

/** A shared fit as the public page and the image routes read it. */
export interface SharedFit {
  id: string;
  name: string;
  pieces: SharedPiece[];
  backdrop: string;
  score: number;
  byline: string | null;
  createdAt: string;
}

/** Builds slots from loose blocks: one per category, accessories as a list. */
export function slotsFromBlocks(blocks: readonly { id: string; category: Category }[]): OutfitSlots {
  const slots: OutfitSlots = { footwear: "", accessories: [] };
  for (const block of blocks) {
    if (block.category === "accessory") slots.accessories.push(block.id);
    else {
      const slot = (Object.keys(SLOT_CATEGORY) as OutfitSlot[]).find((s) => SLOT_CATEGORY[s] === block.category);
      if (slot) slots[slot] = block.id;
    }
  }
  return slots;
}
