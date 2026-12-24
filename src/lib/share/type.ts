import metrics from "./metrics.json";

/**
 * Setting a fit's name the way the brand does: every line the same height and
 * the same length, each one wearing whatever width it takes to get there. A
 * short line goes oversized, a long one goes slim.
 *
 * Measured from the font's own advance widths (metrics.json, cut from
 * Anybody at weight 900), so the DOM preview and the rendered PNG break and
 * stretch identically without a browser.
 */

/** Widths there is a static font file for. Image routes cannot use a variable axis. */
export const STRETCH = { min: 50, max: 150, step: 5 } as const;

const TRACKING = -0.02;
/** Line height everything is drawn with; the distance between lines is `lead`. */
export const LEADING = 0.86;
/** Lines sit tight, except where a "y" would hang into an "l" below it. */
const leadOf = (line: string, below: string | undefined) =>
  below && /[gjpqyçQ,;]/.test(line) && /[^acegmnopqrsuvwxyz\s.,]/.test(below) ? 1.04 : LEADING;

const index = new Map([...metrics.chars].map((char, i) => [char, i]));

/** Whether the display face can draw this character. */
export function hasGlyph(char: string): boolean {
  return index.has(char);
}

/** advance, left bearing, right bearing: the three rows of metrics.json. */
type Row = 0 | 1 | 2;

function read(row: Row, char: string, stretch: number): number {
  const i = index.get(char);
  // Another font draws it, at one width: assume a wide letter so nothing overflows.
  if (i === undefined) return row === 0 ? 1.05 : 0;
  const [from, to, at] =
    stretch < 100
      ? [metrics["50"][row], metrics["100"][row], (stretch - 50) / 50]
      : [metrics["100"][row], metrics["150"][row], (stretch - 100) / 50];
  return (from[i] + (to[i] - from[i]) * at) / metrics.unitsPerEm;
}

/** The empty strip before a line's first letter, in em. Pulled in, so lines share one left edge. */
export const inset = (text: string, stretch: number) => read(1, text[0], stretch);

/** Length of a line in em from ink to ink, tracking included. */
export function measure(text: string, stretch: number): number {
  const chars = [...text];
  const sum = chars.reduce((total, char) => total + read(0, char, stretch) + TRACKING, -TRACKING);
  return sum - inset(text, stretch) - read(2, chars.at(-1)!, stretch);
}

export const snapStretch = (stretch: number) =>
  Math.min(STRETCH.max, Math.max(STRETCH.min, Math.floor(stretch / STRETCH.step) * STRETCH.step));

/** The width at which a line is `target` em long, or the nearest one the font has. */
function stretchFor(text: string, target: number): number {
  const [a, b, c] = [50, 100, 150].map((w) => measure(text, w));
  if (c - a < 0.01) return 100; // Not one letter the face can stretch.
  const w = target < b ? 50 + ((target - a) / (b - a)) * 50 : 100 + ((target - b) / (c - b)) * 50;
  return Math.min(STRETCH.max, Math.max(STRETCH.min, w));
}

export interface SetLine {
  text: string;
  /** font-stretch, one of the cut widths. */
  stretch: number;
  /** letter-spacing in em: the tracking plus the last sliver of justification. */
  spacing: number;
  /** Left margin in em, never positive: hangs the first letter's empty edge. */
  hang: number;
  /** Distance to the next line in em. */
  lead: number;
}

export interface SetText {
  lines: SetLine[];
  /** Font size, in the same unit as the box. */
  size: number;
  /** Height of the block in that unit. */
  height: number;
}

/** Every way to break words into `n` lines. */
function* breaks(words: string[], n: number): Generator<string[]> {
  if (n === 1) {
    yield [words.join(" ")];
    return;
  }
  for (let i = 1; i <= words.length - n + 1; i++) {
    for (const rest of breaks(words.slice(i), n - 1)) yield [words.slice(0, i).join(" "), ...rest];
  }
}

/** Fits text into a box: as big as it goes, justified by letter width. */
export function setType(
  text: string,
  box: { width: number; height: number; maxLines?: number; maxSize?: number },
): SetText {
  // A pasted wall of single letters would make the search explode.
  const words = text.trim().split(/\s+/).filter(Boolean);
  while (words.length > 12) words.splice(-2, 2, words.slice(-2).join(" "));
  if (!words.length) return { lines: [], size: 0, height: 0 };

  let best: { rank: number; size: number; leads: number; lines: string[] } | null = null;
  for (let n = 1; n <= Math.min(box.maxLines ?? 3, words.length); n++) {
    for (const lines of breaks(words, n)) {
      const leads = lines.reduce((sum, line, i) => sum + leadOf(line, lines[i + 1]), 0);
      const size = Math.min(
        box.height / leads,
        box.maxSize ?? Infinity,
        // Every line has to fit at the slimmest cut that still reads well.
        ...lines.map((line) => box.width / measure(line, 58)),
      );
      // How much of the measure each line can fill at its widest.
      const fill = lines.map((line) => Math.min(1, (measure(line, 150) * size) / box.width));
      const area = size * n * (fill.reduce((a, b) => a + b, 0) / n);
      const rank = area * Math.min(...fill) ** 2;
      if (!best || rank > best.rank) best = { rank, size, leads, lines };
    }
  }

  const { size, leads, lines } = best!;
  const target = box.width / size;
  return {
    size,
    height: size * leads,
    lines: lines.map((line, i) => {
      const stretch = snapStretch(stretchFor(line, target) + 0.001);
      const missing = target - measure(line, stretch);
      const each = missing / Math.max(1, [...line].length - 1);
      // Only the sliver between two cuts is spaced out; a short line stays short.
      return { text: line, stretch, hang: -inset(line, stretch), spacing: TRACKING + (each < 0.06 ? each : 0), lead: leadOf(line, lines[i + 1]) };
    }),
  };
}

/** The width the score wears: wider the better the fit. Same curve as ScoreBadge. */
export function scoreStretch(score: number): number {
  return snapStretch(60 + (Math.min(100, Math.max(40, score)) - 40) * 1.5);
}

/** Letters that do not decompose into a plain letter plus an accent. */
const PLAIN: Record<string, string> = { Ł: "L", ł: "l", Đ: "D", đ: "d", Ħ: "H", ħ: "h", ẞ: "SS", "\u2010": "-", "\u2011": "-" };

/**
 * A name as the picture can show it. The images have one typeface: emoji go,
 * and an accent the face lacks falls back to its plain letter.
 */
export function printable(text: string): string {
  return [...text.normalize("NFC").replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f\u20e3]/gu, "")]
    .map((char) => {
      if (hasGlyph(char)) return char;
      const plain = PLAIN[char] ?? char.normalize("NFD").replace(/\p{M}/gu, "");
      return [...plain].every(hasGlyph) ? plain : char;
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

/** A fit's name ready to be set. A name that was all emoji becomes a plain one. */
export const titleOf = (name: string) => printable(name) || "Today's fit";
