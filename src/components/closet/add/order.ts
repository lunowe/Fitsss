import { paletteToBlockColor, requirePieceType, type BlockInput, type Category, type PieceType } from "@/domain";
import { STARTER_PRESETS, STARTER_SECTIONS } from "@/domain/starter";

/** Same order as the starter wall: a whole outfit first, then what goes over it. */
export const ADD_ORDER: readonly Category[] = STARTER_SECTIONS.map((s) => s.category);

/** The cut a piece starts with: the most common one, not simply the first listed. */
export function defaultCut(type: PieceType): string {
  const preset = STARTER_PRESETS.find((p) => p.typeId === type.id);
  if (type.fitOptions) {
    return ["regular", "straight", "relaxed"].find((fit) => type.fitOptions?.includes(fit)) ?? preset?.cut ?? type.fitOptions[0];
  }
  return type.variantOptions?.[0] ?? "";
}

/** A type drawn the way it most often looks, for tiles and previews. */
export function showcase(type: PieceType): BlockInput {
  const preset = STARTER_PRESETS.find((p) => p.typeId === type.id);
  const full = requirePieceType(type.id);
  const input: BlockInput = {
    typeId: type.id,
    color: paletteToBlockColor(preset?.colors[0] ?? full.suggestedColors[0]),
    pattern: "solid",
    quantity: 1,
  };
  if (type.fitOptions) input.fit = defaultCut(type);
  else input.variant = defaultCut(type);
  return input;
}
