import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Static cuts of Anybody for the image routes: the renderer cannot read
 * variable fonts. One family name per width, so a width is a font-family.
 */
export const displayFont = (stretch: number) => `Anybody ${stretch}`;
export const TEXT_FONT = "Anybody Text";

const cache = new Map<string, Promise<Buffer>>();

function load(file: string): Promise<Buffer> {
  let data = cache.get(file);
  if (!data) {
    data = readFile(join(process.cwd(), "src/lib/share/fonts", file));
    cache.set(file, data);
  }
  return data;
}

/** The text face plus every display width asked for. */
export async function fontsFor(stretches: Iterable<number>) {
  const wanted = [...new Set(stretches)];
  return Promise.all([
    load("Anybody-100-600.ttf").then((data) => ({ name: TEXT_FONT, data, weight: 600 as const, style: "normal" as const })),
    ...wanted.map(async (stretch) => ({
      name: displayFont(stretch),
      data: await load(`Anybody-${stretch}-900.ttf`),
      weight: 900 as const,
      style: "normal" as const,
    })),
  ]);
}
