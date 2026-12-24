/**
 * Renders the marketing films: `pnpm films [name…] [--still beat,beat] [--fps 30]`.
 * Frames come from headless Chromium, so Playwright and ffmpeg must be on the
 * machine (they are not dependencies of the app). See marketing/README.md.
 */
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { cpus } from "node:os";
import path from "node:path";

import { DEMO_ASPECTS, DEMO_CLOSET, demoMonth } from "../src/components/landing/demo";
import { demoTurn } from "../src/components/landing/demo-turn";
import { layoutFit } from "../src/components/outfit/layout";
import { garmentAspect, garmentSvg } from "../src/components/silhouettes/render";
import { BACKDROPS, blocksForSlots, countFits, getBackdrop, scoreFit, slotsFromBlocks, type Block, type OutfitSlots } from "../src/domain";
import { renderSound, type CueSheet } from "./sound";

const HERE = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(HERE, "out");

/* ---------------------------------------------------------------- data */

const byId = new Map(DEMO_CLOSET.map((b) => [b.id, b]));
const draw = (block: Block, id: string) =>
  garmentSvg(
    { ...block, color: block.color.hex, secondaryColor: block.secondaryColor?.hex },
    { id, strokeWidth: 0.7, attrs: 'width="100%" height="100%" style="display:block;overflow:hidden"' },
  );

function fitData(slots: OutfitSlots, paper: string) {
  const blocks = blocksForSlots(slots, byId);
  const score = scoreFit(blocks, { occasion: "date" });
  return {
    paper,
    ink: BACKDROPS.find((b) => b.hex === paper)?.ink ?? "#000000",
    score: score.total,
    verdict: score.verdict,
    layout: layoutFit(blocks).map(({ piece, x, y, w, h, rotate, z }) => ({ id: piece.id, x, y, w, h, rotate, z })),
  };
}

const find = (typeId: string, color: string) => {
  const block = DEMO_CLOSET.find((b) => b.typeId === typeId && b.color.paletteId === color);
  if (!block) throw new Error(`No ${color} ${typeId} in the demo closet`);
  return block;
};
const outfit = (paper: string, ...pieces: [string, string][]) =>
  fitData(slotsFromBlocks(pieces.map(([type, color]) => find(type, color))), getBackdrop(paper)!.hex);

let lastPaper: string | undefined;
const fits = Array.from({ length: 26 }, (_, i) => {
  const turn = demoTurn(DEMO_CLOSET, i, lastPaper);
  lastPaper = turn.paper.id;
  return fitData(turn.slots, turn.paper.hex);
});

const specimen = (typeId: string, color: string, extra: Partial<Block> = {}) => {
  const block = { ...find(typeId, color), fit: undefined, ...extra };
  return { svg: draw(block, `s-${typeId}-${color}`), aspect: garmentAspect(typeId) };
};

const DATA = {
  total: countFits(DEMO_CLOSET),
  pieces: Object.fromEntries(DEMO_CLOSET.map((b) => [b.id, { svg: draw(b, `p-${b.id}`), aspect: DEMO_ASPECTS[b.id], category: b.category }])),
  fits,
  hero: outfit("sky", ["leather-jacket", "black"], ["t-shirt", "white"], ["jeans", "denim"], ["sneakers", "red"], ["tote", "cream"]),
  takes: [
    outfit("mint", ["shirt", "rust"], ["dress", "burgundy"], ["sneakers", "red"], ["puffer", "mustard"], ["cap", "forest"]),
    outfit("butter", ["hoodie", "grey"], ["t-shirt", "navy"], ["trousers", "brown"], ["sneakers", "red"], ["cap", "forest"]),
    outfit("bubblegum", ["leather-jacket", "black"], ["t-shirt", "white"], ["jeans", "black"], ["boots", "black"]),
  ],
  /* A versus B: real dilemmas, so neither side is the obvious answer. */
  duels: [
    [outfit("bubblegum", ["leather-jacket", "black"], ["t-shirt", "white"], ["jeans", "black"], ["boots", "black"]), outfit("sky", ["cardigan", "cream"], ["t-shirt", "white"], ["jeans", "denim"], ["sneakers", "white"])],
    [outfit("mint", ["dress", "burgundy"], ["sneakers", "white"], ["tote", "cream"]), outfit("lilac", ["shirt", "light-blue"], ["skirt", "black"], ["boots", "black"])],
    [outfit("butter", ["hoodie", "grey"], ["t-shirt", "white"], ["jeans", "denim"], ["sneakers", "red"]), outfit("cobalt", ["blazer", "charcoal"], ["t-shirt", "white"], ["chinos", "beige"], ["sneakers", "white"])],
    [outfit("tangerine", ["t-shirt", "navy"], ["jeans", "denim"], ["sneakers", "red"], ["cap", "forest"]), outfit("mint", ["shirt", "rust"], ["trousers", "brown"], ["boots", "black"])],
    [outfit("lilac", ["puffer", "mustard"], ["t-shirt", "black"], ["jeans", "black"], ["sneakers", "white"]), outfit("bubblegum", ["crewneck-sweater", "burgundy"], ["shirt", "light-blue"], ["chinos", "beige"], ["boots", "black"])],
  ],
  month: demoMonth(30).map(({ slots, paper }) => fitData(slots, paper)),
  specimens: {
    "tee-white": specimen("t-shirt", "white"),
    "tee-stripe": specimen("t-shirt", "navy"),
    "tee-graphic": specimen("t-shirt", "black"),
    "jeans-blue": specimen("jeans", "denim"),
    "jeans-black": specimen("jeans", "black"),
    trousers: specimen("trousers", "brown"),
  },
};

/* ---------------------------------------------------------------- page */

const font = readFileSync(path.join(HERE, "../src/app/fonts/Anybody.woff2")).toString("base64");
const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Anybody;src:url(data:font/woff2;base64,${font});font-weight:100 900;font-stretch:50% 150%}
*{box-sizing:border-box}body{margin:0;overflow:hidden}
#stage{position:relative;width:1080px;height:1920px;overflow:hidden;background:#000}
.display{font-family:Anybody;font-weight:900;letter-spacing:-.015em}
</style><div id="stage"></div><script>const DATA=${JSON.stringify(DATA).replace(/</g, "\\u003c")}</script>
<script>${readFileSync(path.join(HERE, "kit.js"), "utf8")}</script><script>${readFileSync(path.join(HERE, "films.js"), "utf8")}</script>`;

/* -------------------------------------------------------------- render */

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? undefined : args.splice(i, 2)[1];
};
const stills = flag("still")?.split(",").map(Number);
const fps = Number(flag("fps") ?? 60);
const ALL = ["nothing-to-wear", "date-at-eight", "how-does-it-fit", "thirty-days", "pick-one"];
const names = args.length ? args : ALL;

type Page = {
  setContent(html: string): Promise<void>;
  evaluate<T>(script: string): Promise<T>;
  screenshot(options: object): Promise<Buffer>;
};

async function main() {
  const { chromium } = createRequire(import.meta.url)("playwright");
  mkdirSync(OUT, { recursive: true });
  const page = async (browser: { newPage(o: object): Promise<Page> }, name: string) => {
    const p = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    await p.setContent(html);
    return { p, sheet: await p.evaluate<CueSheet>(`load(${JSON.stringify(name)})`) };
  };

  for (const name of names) {
    if (stills) {
      const browser = await chromium.launch();
      const { p } = await page(browser, name);
      for (const beat of stills) {
        await p.evaluate(`seek(${beat * 0.5})`);
        await p.screenshot({ path: path.join(OUT, `${name}-${String(beat).padStart(5, "0")}.png`) });
      }
      await browser.close();
      continue;
    }

    // One browser per worker: pages in one browser share a compositor thread.
    const workers = await Promise.all(
      Array.from({ length: Math.max(1, Math.min(8, cpus().length)) }, async () => {
        const browser = await chromium.launch();
        return { browser, ...(await page(browser, name)) };
      }),
    );
    const { sheet } = workers[0];
    const wav = path.join(OUT, `${name}.wav`);
    writeFileSync(wav, renderSound(sheet));

    const ffmpeg = spawn("ffmpeg", [
      "-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(fps), "-i", "-", "-i", wav,
      "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-vf", "scale=out_color_matrix=bt709:out_range=tv",
      "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
      "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", path.join(OUT, `${name}.mp4`),
    ], { stdio: ["pipe", "inherit", "inherit"] });

    const total = Math.round(sheet.seconds * fps);
    const ready = new Map<number, Buffer>();
    let next = 0;
    let written = 0;
    const flush = async () => {
      for (let frame = ready.get(written); frame; frame = ready.get(written)) {
        ready.delete(written++);
        if (!ffmpeg.stdin.write(frame)) await new Promise((done) => ffmpeg.stdin.once("drain", done));
      }
    };
    let flushing = Promise.resolve();
    await Promise.all(
      workers.map(async ({ p }) => {
        while (next < total) {
          const frame = next++;
          await p.evaluate(`seek(${frame / fps})`);
          ready.set(frame, await p.screenshot({ type: "jpeg", quality: 96 }));
          flushing = flushing.then(flush);
        }
      }),
    );
    await flushing.then(flush);
    ffmpeg.stdin.end();
    await new Promise((done) => ffmpeg.on("close", done));
    await Promise.all(workers.map(({ browser }) => browser.close()));
    console.log(`${name}.mp4  ${sheet.seconds}s, ${total} frames`);
  }
}

void main();
