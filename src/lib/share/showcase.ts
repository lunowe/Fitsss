import { getPieceType, paletteToBlockColor, type Pattern, type SharedPiece } from "@/domain";

/** [type, palette colour, fit or variant, pattern, second colour] */
type Spec = [string, string, string, Pattern?, string?];

function piece([typeId, color, shape, pattern = "solid", second]: Spec): SharedPiece {
  const type = getPieceType(typeId)!;
  const worn = type.category !== "footwear" && type.category !== "accessory";
  return {
    typeId,
    category: type.category,
    color: paletteToBlockColor(color),
    ...(second ? { secondaryColor: paletteToBlockColor(second) } : {}),
    ...(worn ? { fit: shape } : { variant: shape }),
    pattern,
    label: typeId,
  };
}

/** Fits for the site's own link picture: different silhouettes, one loud piece each. */
export const SHOWCASE: readonly { backdrop: string; pieces: SharedPiece[] }[] = [
  {
    backdrop: "bubblegum",
    pieces: ([["shirt", "rust", "relaxed", "check"], ["jeans", "black", "straight"], ["boots", "black", "chelsea"]] as Spec[]).map(piece),
  },
  {
    backdrop: "butter",
    pieces: ([["t-shirt", "navy", "regular", "stripe", "white"], ["jeans", "denim", "wide"], ["sneakers", "red", "high-top"]] as Spec[]).map(piece),
  },
  {
    backdrop: "tomato",
    pieces: ([["puffer", "mustard", "oversized"], ["cargo-pants", "olive", "baggy"], ["sneakers", "white", "low-top"]] as Spec[]).map(piece),
  },
  {
    backdrop: "sky",
    pieces: ([["leather-jacket", "black", "regular"], ["trousers", "brown", "wide"], ["loafers", "brown", "penny"]] as Spec[]).map(piece),
  },
  {
    backdrop: "mint",
    pieces: ([["t-shirt", "black", "oversized", "graphic"], ["shorts", "navy", "regular"], ["sneakers", "red", "high-top"]] as Spec[]).map(piece),
  },
];
