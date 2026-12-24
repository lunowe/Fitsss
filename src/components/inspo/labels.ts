import { fitLabel, getPieceType, variantLabel } from "@/domain/catalog";
import { PATTERN_LABELS, type InspoAnalysis, type InspoPiece } from "@/domain";

/** The short name a picture goes by: its first two vibe words, "Relaxed, layered". */
export function inspoName(analysis: InspoAnalysis | null): string {
  const words = (analysis?.vibe ?? []).map((word) => word.trim()).filter(Boolean);
  const name = words.slice(0, 2).join(", ");
  return name ? name[0].toUpperCase() + name.slice(1) : "Inspiration";
}

/** Catalog label for a pictured piece, e.g. "Overshirt". */
export function pieceTypeLabel(piece: Pick<InspoPiece, "typeId">): string {
  return getPieceType(piece.typeId)?.label ?? piece.typeId;
}

/**
 * The pictured piece's second caption line: "Beige, relaxed", falling back to
 * the pattern when the piece has neither a fit nor a variant.
 */
export function pieceColorLine(piece: InspoPiece): string {
  const parts = [piece.color.name];
  if (piece.fit) parts.push(fitLabel(piece.fit));
  else if (piece.variant) parts.push(variantLabel(piece.variant));
  else if (piece.pattern !== "solid") parts.push(PATTERN_LABELS[piece.pattern]);
  const [color, detail] = parts;
  return detail ? `${color}, ${detail.toLowerCase()}` : color;
}

/** How close an owned piece is to the pictured one. */
export function matchLine(score: number): string {
  return score >= 0.8 ? "Close match" : score >= 0.55 ? "Similar piece" : "Loose match";
}

/** "You own about 70% of this look." */
export function coverageLine(coverage: number): string {
  return `You own about ${Math.round(coverage * 100)}% of this look.`;
}

/**
 * What the user reads when only a code is available — the share target
 * redirects with `?error=<code>` and no sentence to go with it.
 */
export const INSPO_ERROR_MESSAGES: Record<string, string> = {
  invalid: "That link does not look like a picture.",
  fetch: "Could not fetch that link.",
  "too-large": "That picture is too big.",
  "not-found": "That picture is gone.",
  "not-configured": "Reading pictures is unavailable right now. Your picture is saved.",
  llm: "Reading the picture did not work. Try again in a moment.",
};

/**
 * The server writes the better sentence, so it wins, except when reading is
 * switched off: the reason is ours, not something the reader can act on.
 */
export function inspoErrorMessage(code: string, message?: string): string {
  if (code === "not-configured") return INSPO_ERROR_MESSAGES["not-configured"];
  return message?.trim() || INSPO_ERROR_MESSAGES[code] || "Something went wrong.";
}

/** Codes where a screenshot is the way out. */
export const SCREENSHOT_HINT = "Take a screenshot and add it as a photo instead.";
