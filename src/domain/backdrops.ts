import { hexToLch, hueDistance } from "./stylist";

/**
 * Backdrops: the rolls of seamless paper every fit is "shot" on.
 *
 * They are the brand's colour. The app's own chrome stays neutral; a fit
 * always sits on one of these, chosen so the clothes stand out from it.
 */
export interface Backdrop {
  id: string;
  name: string;
  hex: string;
  /** Text colour that reads on it (WCAG AA). */
  ink: "#000000" | "#ffffff";
}

export const BACKDROPS: readonly Backdrop[] = [
  { id: "bubblegum", name: "Bubblegum", hex: "#ff9ecb", ink: "#000000" },
  { id: "sky", name: "Sky", hex: "#8fd0ff", ink: "#000000" },
  { id: "butter", name: "Butter", hex: "#ffdf5e", ink: "#000000" },
  { id: "mint", name: "Mint", hex: "#8fe3b4", ink: "#000000" },
  { id: "tangerine", name: "Tangerine", hex: "#ff8a4c", ink: "#000000" },
  { id: "lilac", name: "Lilac", hex: "#c9b3ff", ink: "#000000" },
  { id: "cobalt", name: "Cobalt", hex: "#2b50f0", ink: "#ffffff" },
  { id: "tomato", name: "Tomato", hex: "#ee3f2f", ink: "#000000" },
] as const;

export function getBackdrop(id: string | null | undefined): Backdrop | undefined {
  return BACKDROPS.find((b) => b.id === id);
}

/** The hex of a paper by name, for fixed brand surfaces. */
export function paperHex(id: string): string {
  const paper = getBackdrop(id);
  if (!paper) throw new Error(`Unknown backdrop: ${id}`);
  return paper.hex;
}

/** Stable small hash, so the same outfit always lands on the same paper. */
export function hashString(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Picks the backdrop that makes these garment colours pop. Papers too close to
 * any garment are ruled down; `key` breaks ties so a feed of fits varies.
 */
export function backdropFor(hexes: readonly string[], key = ""): Backdrop {
  const colors = hexes.map(hexToLch);
  const ranked = BACKDROPS.map((backdrop) => {
    const paper = hexToLch(backdrop.hex);
    const closest = colors.reduce((min, c) => {
      const dl = Math.abs(c.l - paper.l) * 1.4;
      const dh = (hueDistance(c.h, paper.h) / 180) * Math.min(c.c, paper.c) * 4;
      const dc = Math.abs(c.c - paper.c) * 1.5;
      return Math.min(min, Math.hypot(dl, dh, dc));
    }, 1);
    // Clear enough is clear enough: past that, variety matters more.
    return { backdrop, fitness: Math.min(closest, 0.24) + (hashString(key + backdrop.id) % 100) / 450 };
  });
  ranked.sort((a, b) => b.fitness - a.fitness);
  return ranked[0].backdrop;
}
