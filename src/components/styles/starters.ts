import { getPaletteColor, requirePieceType } from "@/domain";
import type { DrawablePiece } from "@/components/outfit";

/** A ready-made style, one tap from being yours. */
export interface StarterStyle {
  name: string;
  /** The caption under its picture. */
  blurb: string;
  /** What the stylist reads, and what the user can edit later. */
  description: string;
  rules: string | null;
  /** What it looks like, drawn from the catalog. */
  pieces: DrawablePiece[];
}

/** [type, colour, fit or variant, pattern, second colour] */
type Sketch = [string, string, string, string?, string?];

function sketch([typeId, color, shape, pattern = "solid", second]: Sketch): DrawablePiece {
  const type = requirePieceType(typeId);
  const paint = getPaletteColor(color)!;
  return {
    typeId,
    category: type.category,
    color: { hex: paint.hex },
    secondaryColor: second ? { hex: getPaletteColor(second)!.hex } : null,
    ...(type.fitOptions ? { fit: shape } : { variant: shape }),
    pattern,
    label: `${paint.name.toLowerCase()} ${type.label.toLowerCase()}`,
  };
}

/*
 * The descriptions name real piece types and colours on purpose: the stylist
 * matches these words against the closet.
 */
export const STARTER_STYLES: readonly StarterStyle[] = [
  {
    name: "Clean minimal",
    blurb: "Quiet colors, nothing extra",
    description: "White, grey, navy, black. A relaxed t-shirt or a plain sweater, straight trousers, white sneakers.",
    rules: "No graphics\nNo logos",
    pieces: ([["t-shirt", "white", "relaxed"], ["trousers", "charcoal", "straight"], ["sneakers", "white", "low-top"]] as Sketch[]).map(sketch),
  },
  {
    name: "Smart casual",
    blurb: "Dressed, not dressed up",
    description: "A shirt or polo with chinos or trousers, loafers or boots. A blazer when it is cool.",
    rules: "No sweatpants\nNo hoodies",
    pieces: ([["blazer", "navy", "regular"], ["shirt", "light-blue", "regular"], ["chinos", "beige", "straight"], ["loafers", "brown", "penny"]] as Sketch[]).map(sketch),
  },
  {
    name: "Streetwear",
    blurb: "Big shapes, one loud piece",
    description: "Oversized hoodie or a graphic t-shirt over baggy jeans or cargo pants. Sneakers, and a cap or beanie.",
    rules: "Never fitted",
    pieces: ([["hoodie", "grey", "oversized"], ["t-shirt", "black", "oversized", "graphic"], ["jeans", "black", "baggy"], ["sneakers", "red", "high-top"], ["cap", "forest", "baseball"]] as Sketch[]).map(sketch),
  },
  {
    name: "Workwear",
    blurb: "Sturdy layers and denim",
    description: "Overshirt or chore jacket in olive, brown or navy, a check shirt, straight denim jeans, sturdy boots.",
    rules: null,
    pieces: ([["chore-jacket", "navy", "relaxed"], ["shirt", "rust", "relaxed", "check"], ["jeans", "denim", "straight"], ["boots", "brown", "work"], ["beanie", "mustard", "fisherman"]] as Sketch[]).map(sketch),
  },
  {
    name: "Y2K",
    blurb: "Small top, wide jeans",
    description: "Fitted tank top or a small graphic t-shirt, wide denim jeans or a mini skirt, sporty sneakers, sunglasses.",
    rules: null,
    pieces: ([["tank-top", "pink", "fitted"], ["jeans", "sky", "wide"], ["sneakers", "light-grey", "running"], ["sunglasses", "black", "sport"]] as Sketch[]).map(sketch),
  },
  {
    name: "Preppy",
    blurb: "Stripes, knits and loafers",
    description: "Striped shirt or polo, a cardigan or sweater in navy, forest or burgundy, chinos and loafers.",
    rules: null,
    pieces: ([["cardigan", "burgundy", "regular"], ["shirt", "white", "regular", "stripe", "sky"], ["chinos", "beige", "straight"], ["loafers", "chocolate", "tassel"]] as Sketch[]).map(sketch),
  },
];
