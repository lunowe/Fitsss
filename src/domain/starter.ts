import { paletteToBlockColor } from "./colors";
import { getPieceType, requirePieceType } from "./catalog";
import type { BlockInput, Category, Pattern } from "./types";

/**
 * The starter wall: the pieces most people own, in the colours they most often
 * own them in. Tapping one is "I have that". Everything here is catalog
 * vocabulary, so a preset is always a valid block.
 */
export interface StarterPreset {
  id: string;
  typeId: string;
  /** Short lowercase noun; the colour goes in front of it: "white tee". */
  noun: string;
  /** Fit for garments, variant for shoes and accessories. */
  cut: string;
  /** Palette ids. The first is what the wall shows; the rest cycle. */
  colors: readonly string[];
  pattern?: Pattern;
  /** Palette id for stripes, checks and prints, or for the soles and trims of a plain piece. */
  second?: string;
}

export interface StarterSection {
  category: Category;
  title: string;
  presets: readonly StarterPreset[];
}

/**
 * Dressed in order: a top, a bottom and shoes make the first fit, then every
 * layer and jacket multiplies it.
 */
export const STARTER_SECTIONS: readonly StarterSection[] = [
  {
    category: "top",
    title: "Tops",
    presets: [
      { id: "tee-light", typeId: "t-shirt", noun: "tee", cut: "regular", colors: ["white", "off-white", "grey", "light-blue", "pink"] },
      { id: "tee-dark", typeId: "t-shirt", noun: "tee", cut: "relaxed", colors: ["black", "charcoal", "navy", "forest", "burgundy"] },
      { id: "tee-stripe", typeId: "t-shirt", noun: "striped tee", cut: "boxy", colors: ["navy", "black", "red", "forest"], pattern: "stripe", second: "white" },
      { id: "tee-graphic", typeId: "t-shirt", noun: "graphic tee", cut: "oversized", colors: ["black", "white", "charcoal", "navy"], pattern: "graphic" },
      { id: "tank", typeId: "tank-top", noun: "tank", cut: "fitted", colors: ["white", "black", "grey", "pink"] },
      { id: "polo", typeId: "polo", noun: "polo", cut: "regular", colors: ["forest", "navy", "white", "black", "burgundy"] },
      { id: "shirt-white", typeId: "shirt", noun: "shirt", cut: "relaxed", colors: ["white", "cream", "black", "pink"] },
      { id: "shirt-blue", typeId: "dress-shirt", noun: "shirt", cut: "regular", colors: ["light-blue", "sky", "navy", "sage"] },
      { id: "shirt-check", typeId: "shirt", noun: "check shirt", cut: "relaxed", colors: ["rust", "red", "forest", "navy"], pattern: "check", second: "cream" },
    ],
  },
  {
    category: "bottom",
    title: "Bottoms",
    presets: [
      { id: "jeans-blue", typeId: "jeans", noun: "jeans", cut: "straight", colors: ["denim", "indigo", "light-blue"] },
      { id: "jeans-black", typeId: "jeans", noun: "jeans", cut: "slim", colors: ["black", "charcoal", "grey"] },
      { id: "jeans-wide", typeId: "jeans", noun: "wide jeans", cut: "wide", colors: ["light-blue", "denim", "off-white", "black"] },
      { id: "trousers", typeId: "trousers", noun: "trousers", cut: "wide", colors: ["black", "charcoal", "grey", "brown", "cream"] },
      { id: "chinos", typeId: "chinos", noun: "chinos", cut: "straight", colors: ["beige", "navy", "olive", "black"] },
      { id: "cargos", typeId: "cargo-pants", noun: "cargos", cut: "relaxed", colors: ["olive", "black", "beige", "grey"] },
      { id: "joggers", typeId: "sweatpants", noun: "joggers", cut: "relaxed", colors: ["grey", "black", "navy", "off-white"] },
      { id: "shorts", typeId: "shorts", noun: "shorts", cut: "regular", colors: ["navy", "beige", "black", "olive", "white"] },
      { id: "skirt", typeId: "skirt", noun: "skirt", cut: "midi", colors: ["black", "denim", "beige", "cream", "burgundy"] },
    ],
  },
  {
    category: "fullbody",
    title: "Dresses",
    presets: [
      { id: "dress", typeId: "dress", noun: "dress", cut: "slip", colors: ["black", "burgundy", "navy", "cream", "red"] },
      { id: "dress-print", typeId: "dress", noun: "print dress", cut: "a-line", colors: ["sage", "pink", "sky", "mustard", "black"], pattern: "print", second: "off-white" },
      { id: "jumpsuit", typeId: "jumpsuit", noun: "jumpsuit", cut: "relaxed", colors: ["denim", "black", "olive", "beige"] },
    ],
  },
  {
    category: "footwear",
    title: "Shoes",
    presets: [
      { id: "sneaker", typeId: "sneakers", noun: "sneakers", cut: "low-top", colors: ["white", "black", "beige", "grey"] },
      { id: "high-top", typeId: "sneakers", noun: "high-tops", cut: "high-top", colors: ["black", "red", "white", "navy"] },
      { id: "runner", typeId: "sneakers", noun: "runners", cut: "running", colors: ["grey", "white", "black", "sky"] },
      { id: "retro", typeId: "sneakers", noun: "retros", cut: "retro", colors: ["forest", "navy", "burgundy", "tan"], second: "white" },
      { id: "chelsea", typeId: "boots", noun: "Chelseas", cut: "chelsea", colors: ["black", "brown", "tan"] },
      { id: "boot", typeId: "boots", noun: "lace-ups", cut: "lace-up", colors: ["brown", "black", "tan"] },
      { id: "loafer", typeId: "loafers", noun: "loafers", cut: "penny", colors: ["black", "burgundy", "brown", "tan"] },
      { id: "oxford", typeId: "dress-shoes", noun: "dress shoes", cut: "oxford", colors: ["brown", "black", "burgundy"] },
      { id: "sandal", typeId: "sandals", noun: "sandals", cut: "strap", colors: ["tan", "black", "brown", "white"] },
    ],
  },
  {
    category: "layer",
    title: "Layers",
    presets: [
      { id: "hoodie", typeId: "hoodie", noun: "hoodie", cut: "relaxed", colors: ["grey", "black", "navy", "off-white", "olive"] },
      { id: "sweatshirt", typeId: "sweatshirt", noun: "sweatshirt", cut: "relaxed", colors: ["navy", "grey", "black", "sage", "burgundy"] },
      { id: "sweater", typeId: "crewneck-sweater", noun: "sweater", cut: "regular", colors: ["burgundy", "cream", "navy", "grey", "forest", "black"] },
      { id: "cardigan", typeId: "cardigan", noun: "cardigan", cut: "relaxed", colors: ["cream", "grey", "navy", "camel", "black"] },
      { id: "turtleneck", typeId: "turtleneck", noun: "turtleneck", cut: "fitted", colors: ["black", "cream", "camel", "grey"] },
      { id: "overshirt", typeId: "overshirt", noun: "overshirt", cut: "relaxed", colors: ["olive", "navy", "brown", "black", "beige"] },
    ],
  },
  {
    category: "outerwear",
    title: "Jackets and coats",
    presets: [
      { id: "denim-jacket", typeId: "denim-jacket", noun: "denim jacket", cut: "regular", colors: ["denim", "light-blue", "black"] },
      { id: "leather-jacket", typeId: "leather-jacket", noun: "leather jacket", cut: "regular", colors: ["black", "brown", "burgundy"] },
      { id: "blazer", typeId: "blazer", noun: "blazer", cut: "regular", colors: ["charcoal", "navy", "black", "beige"] },
      { id: "puffer", typeId: "puffer", noun: "puffer", cut: "regular", colors: ["mustard", "black", "navy", "olive", "off-white"] },
      { id: "trench", typeId: "trench-coat", noun: "trench coat", cut: "regular", colors: ["beige", "black", "navy"] },
      { id: "coat", typeId: "wool-coat", noun: "wool coat", cut: "regular", colors: ["camel", "black", "charcoal", "navy", "grey"] },
    ],
  },
  {
    category: "accessory",
    title: "Extras",
    presets: [
      { id: "cap", typeId: "cap", noun: "cap", cut: "baseball", colors: ["navy", "black", "beige", "forest", "white"] },
      { id: "beanie", typeId: "beanie", noun: "beanie", cut: "cuffed", colors: ["red", "black", "grey", "navy", "cream"] },
      { id: "scarf", typeId: "scarf", noun: "scarf", cut: "wool-scarf", colors: ["camel", "grey", "burgundy", "black"] },
      { id: "backpack", typeId: "bag", noun: "backpack", cut: "backpack", colors: ["black", "navy", "olive", "grey"] },
      { id: "crossbody", typeId: "bag", noun: "crossbody", cut: "crossbody", colors: ["brown", "black", "beige"] },
      { id: "tote", typeId: "tote", noun: "tote", cut: "canvas-tote", colors: ["off-white", "black", "navy"] },
    ],
  },
];

export const STARTER_PRESETS: readonly StarterPreset[] = STARTER_SECTIONS.flatMap((s) => s.presets);

const byId = new Map(STARTER_PRESETS.map((p) => [p.id, p]));

export function getStarterPreset(id: string): StarterPreset | undefined {
  return byId.get(id);
}

/** The block a tapped preset becomes, in its `colorIndex`th colour. */
export function starterInput(preset: StarterPreset, colorIndex = 0): BlockInput {
  const type = requirePieceType(preset.typeId);
  const input: BlockInput = {
    typeId: preset.typeId,
    color: paletteToBlockColor(preset.colors[colorIndex % preset.colors.length]),
    pattern: preset.pattern ?? "solid",
    material: type.materialOptions[0],
    quantity: 1,
  };
  if (preset.second) input[preset.pattern ? "patternColor" : "secondaryColor"] = paletteToBlockColor(preset.second);
  if (type.fitOptions) input.fit = preset.cut;
  else input.variant = preset.cut;
  return input;
}

export function starterCategory(preset: StarterPreset): Category | undefined {
  return getPieceType(preset.typeId)?.category;
}

/**
 * The next thing a closet needs before it can make a whole outfit, or null
 * when it already can. A dress does the job of a top and a bottom.
 */
export function missingForFit(owned: Iterable<Category>): "top" | "bottom" | "footwear" | null {
  const has = new Set(owned);
  if (!has.has("fullbody")) {
    if (!has.has("top")) return "top";
    if (!has.has("bottom")) return "bottom";
  }
  return has.has("footwear") ? null : "footwear";
}
