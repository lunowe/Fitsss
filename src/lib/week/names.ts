import { PALETTE, blocksForSlots, getPieceType, hexToLch, nameOutfit, outfitBlockIds, type Block, type OutfitSlots, type SharedPiece } from "@/domain";

const palette = PALETTE.map((color) => ({ ...color, lch: hexToLch(color.hex) }));

/** The palette color closest to a hex, so a color can be named without trusting what its owner typed. */
export function nearestColor(hex: string) {
  const { l, c, h } = hexToLch(hex);
  const [a, b] = [c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)];
  const far = ({ lch }: (typeof palette)[number]) =>
    Math.hypot(l - lch.l, a - lch.c * Math.cos((lch.h * Math.PI) / 180), b - lch.c * Math.sin((lch.h * Math.PI) / 180));
  return palette.reduce((best, color) => (far(color) < far(best) ? color : best));
}

/** "Navy wide jeans", from vocabulary only. */
function plainLabel(typeId: string, hex: string): string {
  return `${nearestColor(hex).name.toLowerCase()} ${getPieceType(typeId)?.label.toLowerCase() ?? "piece"}`;
}

/** A fit's name for the public board. Made from the clothes; nothing anybody typed gets into it. */
export function boardName(slots: OutfitSlots, byId: Map<string, Block>): string {
  const plain = new Map(
    blocksForSlots(slots, byId).map((block) => {
      const { id, name, family } = nearestColor(block.color.hex);
      const color = { ...block.color, name, family, paletteId: id };
      return [block.id, { ...block, color, nickname: undefined, label: plainLabel(block.typeId, block.color.hex) }];
    }),
  );
  return outfitBlockIds(slots).length ? nameOutfit(slots, plain) : "Today's fit";
}

/** A snapshot's pieces as strangers get to see them: the same drawing, described in catalog words. */
export function boardPieces(pieces: readonly SharedPiece[]): SharedPiece[] {
  return pieces.map((piece) => ({
    ...piece,
    color: { ...piece.color, name: nearestColor(piece.color.hex).name },
    ...(piece.secondaryColor ? { secondaryColor: { ...piece.secondaryColor, name: nearestColor(piece.secondaryColor.hex).name } } : {}),
    ...(piece.patternColor ? { patternColor: { ...piece.patternColor, name: nearestColor(piece.patternColor.hex).name } } : {}),
    label: plainLabel(piece.typeId, piece.color.hex),
  }));
}
