import { fitLabel, getPieceType, variantLabel } from "@/domain/catalog";
import { getMaterial } from "@/domain/materials";
import type { Block, Category } from "@/domain/types";

/** Catalog label for a block's piece type, e.g. "T-shirt". */
export function typeLabelOf(block: Pick<Block, "typeId">): string {
  return getPieceType(block.typeId)?.label ?? block.typeId;
}

/**
 * The one word that qualifies the silhouette: a fit for garments, a style
 * variant for footwear and accessories. Empty when the type has neither.
 */
export function variationLabelOf(block: Pick<Block, "fit" | "variant">): string {
  if (block.fit) return fitLabel(block.fit);
  if (block.variant) return variantLabel(block.variant);
  return "";
}

export function materialLabelOf(block: Pick<Block, "material">): string {
  return block.material ? getMaterial(block.material).label : "";
}

/** "Penny loafers", "Relaxed T-shirt": lowercase after the first word, but a T stays a T. */
function lowerNoun(label: string): string {
  return /^[A-Z]-/.test(label) ? label : label.toLowerCase();
}

/** The piece in words: "Relaxed T-shirt", "Penny loafers", "Backpack". */
export function headlineOf(block: Pick<Block, "typeId" | "fit" | "variant">): string {
  const type = typeLabelOf(block);
  // "Regular" says nothing a drawing does not.
  const variation = block.fit === "regular" ? "" : variationLabelOf(block);
  if (!variation) return type;
  // Some variants already name the thing: "Dad cap", "Backpack".
  const named = variation.toLowerCase().includes(type.toLowerCase()) || block.variant === "backpack";
  return named ? variation : `${variation} ${lowerNoun(type)}`;
}

/** "White and navy, cotton": the line under the headline. Skips a material the piece's name already says. */
export function colorLineOf(block: Pick<Block, "typeId" | "variant" | "color" | "secondaryColor" | "patternColor" | "material">): string {
  const names = [block.color, block.secondaryColor, block.patternColor].flatMap((c) => (c ? [c.name] : []));
  const [first, ...others] = [...new Set(names)].map((name, i) => (i ? name.toLowerCase() : name));
  const colors = others.length ? `${[first, ...others.slice(0, -1)].join(", ")} and ${others.at(-1)}` : first;
  const material = materialLabelOf(block).toLowerCase();
  const said = `${colors} ${typeLabelOf(block)} ${variationLabelOf({ variant: block.variant })}`.toLowerCase();
  return material && !said.includes(material) ? `${colors}, ${material}` : colors;
}

/** "black leather chelsea boots" → "Black leather chelsea boots". */
export function sentenceCase(text: string): string {
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}

export function count(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
}

/** Tile shape per category: trousers are tall, shoes are wide. */
export const TILE_ASPECT: Record<Category, string> = {
  top: "aspect-[1/1.12]",
  layer: "aspect-[1/1.12]",
  outerwear: "aspect-[1/1.24]",
  bottom: "aspect-[1/1.42]",
  fullbody: "aspect-[1/1.42]",
  footwear: "aspect-[1/0.92]",
  accessory: "aspect-square",
};
