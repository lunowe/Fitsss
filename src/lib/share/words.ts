import { PATTERN_LABELS, fitLabel, getPieceType, variantLabel, type SharedPiece } from "@/domain";

/**
 * A piece the way a friend would say it: "Navy striped t-shirt", "Black
 * straight jeans". The closet's own label also names the material and the
 * regular fit, which is what its owner needs and nobody else does.
 */
export function plainWords(piece: SharedPiece): string {
  const type = getPieceType(piece.typeId)?.label;
  if (!type) return piece.label;
  const words = [piece.color.name];
  if (piece.pattern !== "solid" && piece.pattern !== "textured") words.push(PATTERN_LABELS[piece.pattern].split(" ")[0]);
  if (piece.fit && piece.fit !== "regular") words.push(fitLabel(piece.fit));
  if (piece.variant) words.push(variantLabel(piece.variant));
  words.push(type);
  const all = words.join(" ").toLowerCase().split(" ");
  // "Denim blue denim jacket", "wool scarf scarf": say each word once, the last time.
  const once = all.filter((word, i) => !all.includes(word, i + 1)).join(" ");
  return once.charAt(0).toUpperCase() + once.slice(1);
}
