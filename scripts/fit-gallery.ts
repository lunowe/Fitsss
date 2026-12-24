/**
 * Renders a contact sheet of composed fits to an HTML file, to judge the
 * collage and the stylist by eye: `pnpm tsx scripts/fit-gallery.ts out.html`.
 */
import { writeFileSync } from "node:fs";
import { garmentSvg } from "../src/components/silhouettes/render";
import { SHEET, layoutFit } from "../src/components/outfit/layout";
import {
  backdropFor, blocksForSlots, composeOutfits, derive, paletteToBlockColor, validateBlockInput,
  type Block, type WeatherSnapshot,
} from "../src/domain";

const rows: [string, string, string, string?, string?][] = [
  ["t-shirt", "white", "relaxed"], ["t-shirt", "black", "oversized", "graphic"], ["t-shirt", "navy", "regular", "stripe", "white"],
  ["shirt", "light-blue", "regular"], ["shirt", "rust", "relaxed", "check"], ["polo", "forest", "regular"], ["tank-top", "white", "fitted"],
  ["hoodie", "grey", "oversized"], ["crewneck-sweater", "burgundy", "regular"], ["overshirt", "olive", "relaxed"], ["cardigan", "cream", "relaxed"],
  ["leather-jacket", "black", "regular"], ["trench-coat", "beige", "regular"], ["puffer", "mustard", "oversized"], ["denim-jacket", "denim", "regular"], ["blazer", "charcoal", "oversized"],
  ["jeans", "denim", "straight"], ["jeans", "black", "slim"], ["trousers", "brown", "wide"], ["chinos", "beige", "straight"], ["cargo-pants", "olive", "baggy"], ["shorts", "navy", "regular"], ["skirt", "black", "midi"],
  ["dress", "burgundy", "slip"],
  ["sneakers", "white", "low-top"], ["sneakers", "red", "high-top"], ["boots", "black", "chelsea"], ["loafers", "brown", "penny"],
  ["cap", "forest", "baseball"], ["beanie", "red", "cuffed"], ["scarf", "camel", "wool-scarf"], ["tote", "cream", "canvas-tote"], ["bag", "black", "crossbody"], ["sunglasses", "black", "wayfarer"], ["belt", "brown", "leather"],
];
const garment = (t: string) => !["sneakers", "boots", "loafers", "cap", "beanie", "scarf", "tote", "bag", "sunglasses", "belt"].includes(t);
const closet: Block[] = rows.map(([typeId, color, shape, pattern = "solid", second], i) => {
  const input = validateBlockInput({ typeId, color: paletteToBlockColor(color), pattern, quantity: 1, ...(second ? { secondaryColor: paletteToBlockColor(second) } : {}), ...(garment(typeId) ? { fit: shape } : { variant: shape }) });
  if (!input.ok) throw new Error(`${typeId}: ${input.errors}`);
  return { ...input.value, ...derive(input.value), id: `b${i}`, userId: "u", createdAt: new Date(0), updatedAt: new Date(0), archivedAt: null };
});
const byId = new Map(closet.map((b) => [b.id, b]));
const weathers: WeatherSnapshot[] = [27, 17, 9, 1].map((tempC) => ({ tempC, condition: "clear", source: "manual" }));
let uid = 0;
const cards = weathers.flatMap((weather, w) =>
  composeOutfits(closet, { weather, occasion: (["everyday", "date", "work", "night-out"] as const)[w], count: 6, seed: 11 + w }).map((o) => {
    const pieces = blocksForSlots(o.slots, byId);
    const paper = backdropFor(pieces.filter((p) => p.category !== "accessory").map((p) => p.color.hex), pieces.map((p) => p.label).join("|"));
    const items = layoutFit(pieces).map(({ piece, x, y, w, h, rotate, z }) =>
      `<div style="position:absolute;left:${x}%;top:${(y / SHEET.height) * 100}%;width:${w}%;height:${(h / SHEET.height) * 100}%;rotate:${rotate}deg;z-index:${z}">${garmentSvg({ ...piece, color: piece.color.hex, secondaryColor: piece.secondaryColor?.hex }, { id: `p${uid++}`, attrs: 'width="100%" height="100%"' })}</div>`).join("");
    return `<div><div style="position:relative;aspect-ratio:4/5;background:${paper.hex};border-radius:24px;overflow:hidden">${items}</div><p><b>${o.score.total}</b> ${o.name} (${weather.tempC}°)<br><small>${o.why} ${o.tip ?? ""}</small></p></div>`;
  }));
writeFileSync(process.argv[2] ?? "gallery.html", `<body style="font:13px sans-serif;margin:16px"><div style="display:grid;grid-template-columns:repeat(6,1fr);gap:14px">${cards.join("")}</div>`);
