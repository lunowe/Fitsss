import "server-only";

import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { blocks, generations, outfitEvents, styles } from "@/db/schema";
import {
  MAX_ACCESSORIES,
  SLOT_CATEGORY,
  composeOutfits,
  filterClosetForWeather,
  inspirationForPrompt,
  validateOutfit,
  type Block,
  type Category,
  type GenerationRequest,
  type GenerationResult,
  type Inspo,
  type Outfit,
  type OutfitSlot,
  type OutfitSlots,
  type WeatherSnapshot,
  isOccasionId,
} from "@/domain";
import { matchToSlots } from "@/lib/inspo/match";
import {
  OUTFIT_SYSTEM_PROMPT,
  buildOutfitPrompt,
  outfitsOutputSchema,
  resolveOutfits,
  type StyleForPrompt,
} from "@/lib/llm/outfit-prompt";
import { callStructured, providerConfigured } from "@/lib/llm/provider";
import { isUuid, validateWeatherSnapshot } from "@/lib/llm/generation-request";
import { computeAffinity, type OutfitEventLike } from "@/lib/taste";
import { rowToBlock } from "@/server/blocks-queries";
import { ownedRefs } from "@/server/owned-refs";
import { loadAnalyzedInspo, styleReferenceLines } from "@/server/inspo-core";
import { getLlmSettingsForUser } from "@/server/settings-queries";
import { tasteNotesForPrompt } from "@/server/taste-core";
import { consumeQuota } from "@/server/usage";

/**
 * The generation engine. Lives outside the "use server" boundary so it can take
 * a user id: the server actions in generate.ts resolve the session and wrap it,
 * and scripts/try-generate.ts can drive it without a browser.
 */

export type GenerateErrorCode = "empty-closet" | "too-few-pieces" | "invalid";

export type GenerateOutfitsResult =
  | { ok: true; result: GenerationResult }
  | { ok: false; error: string; code: GenerateErrorCode };

export type SwapSlotInput = {
  generationId: string;
  outfitId: string;
  slot: OutfitSlot | "accessories";
  toBlockId: string;
  fromBlockId?: string;
};

export type SwapSlotResult = { ok: true; outfit: Outfit } | { ok: false; error: string };

const MAX_TOKENS = 4000;

type Usage = {
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens: number;
  cacheCreationInputTokens: number;
  attempts: number;
};

/* ------------------------------------------------------------------ */
/* Loading                                                             */
/* ------------------------------------------------------------------ */

export async function loadActiveBlocks(userId: string): Promise<Block[]> {
  const rows = await db
    .select()
    .from(blocks)
    .where(and(eq(blocks.userId, userId), isNull(blocks.archivedAt)));
  return rows.map(rowToBlock);
}

export async function loadStyle(userId: string, styleId: string | undefined): Promise<StyleForPrompt | null> {
  if (!styleId || !isUuid(styleId)) return null;
  const [row] = await db
    .select({ name: styles.name, description: styles.description, rules: styles.rules })
    .from(styles)
    // Deleting a style archives it; an archived style no longer steers anything.
    .where(and(eq(styles.id, styleId), eq(styles.userId, userId), isNull(styles.archivedAt)))
    .limit(1);
  return row ? { name: row.name, description: row.description, rules: row.rules } : null;
}

/* ------------------------------------------------------------------ */
/* The built-in stylist                                                 */
/* ------------------------------------------------------------------ */

/** Stored as the generation's model when no language model was involved. */
export const BUILT_IN_MODEL = "built-in";

/** Recent feedback is plenty to steer sampling; older signals have decayed. */
const AFFINITY_EVENTS = 200;

async function loadAffinity(userId: string, styleId: string | undefined): Promise<Map<string, number>> {
  const rows = await db
    .select({
      type: outfitEvents.type,
      outfit: outfitEvents.outfit,
      reason: outfitEvents.reason,
      detail: outfitEvents.detail,
      styleId: outfitEvents.styleId,
      createdAt: outfitEvents.createdAt,
    })
    .from(outfitEvents)
    .where(eq(outfitEvents.userId, userId))
    .orderBy(desc(outfitEvents.createdAt))
    .limit(AFFINITY_EVENTS);
  const scores = computeAffinity(rows as OutfitEventLike[], { styleId });
  return new Map([...scores].map(([id, row]) => [id, row.score]));
}

/**
 * Composes with src/domain/stylist: no model call, no cost, no waiting. It is
 * the whole generator when no model is set up, and the safety net when the
 * model is over quota, unreachable or returns nothing wearable.
 */
async function composeLocally(
  userId: string,
  closet: Block[],
  request: GenerationRequest,
  style: StyleForPrompt | null,
  preferred: Partial<OutfitSlots>,
): Promise<Outfit[]> {
  const affinity = await loadAffinity(userId, request.styleId);
  // Pieces that matched the inspiration picture are strongly favoured, not forced.
  for (const value of Object.values(preferred)) {
    for (const id of Array.isArray(value) ? value : [value]) if (id) affinity.set(id, 4);
  }
  return composeOutfits(closet, {
    weather: request.weather,
    occasion: request.occasion,
    count: request.count,
    pinned: request.pinned,
    excluded: request.excluded,
    words: [style?.description, style?.rules, request.steer].filter(Boolean).join("\n"),
    affinity,
    seed: crypto.getRandomValues(new Uint32Array(1))[0],
  }).map(({ name, slots, why, tip }) => ({ id: crypto.randomUUID(), name, slots, why, tip }));
}

/**
 * Pins one outfit can honour: one per slot, and no dress over a top. Two pinned
 * tops would make every outfit invalid and burn two model calls.
 */
function usablePins(pinned: string[], byId: Map<string, Block>): string[] {
  const taken = new Set<Category>();
  const out: string[] = [];
  let accessories = 0;
  for (const id of pinned) {
    const block = byId.get(id);
    if (!block) continue;
    if (block.category === "accessory") {
      if (accessories++ >= MAX_ACCESSORIES) continue;
    } else {
      const clash =
        taken.has(block.category) ||
        (block.category === "fullbody" && (taken.has("top") || taken.has("bottom"))) ||
        ((block.category === "top" || block.category === "bottom") && taken.has("fullbody"));
      if (clash) continue;
      taken.add(block.category);
    }
    out.push(id);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Restyle a picture                                                   */
/* ------------------------------------------------------------------ */

/** A restyle's weather when the caller has no forecast to hand: a mild grey day. */
const RESTYLE_FALLBACK_WEATHER: WeatherSnapshot = { tempC: 18, condition: "cloudy", source: "manual" };
const RESTYLE_DEFAULT_COUNT = 2;

/**
 * Outfits from the closet in the spirit of a saved picture: a normal
 * generation with the pictured look described in the prompt. Takes
 * `{ inspoId, count?, occasion?, weather? }`; a missing or unknown occasion
 * is "everyday".
 */
export async function restyleFromInspoForUser(userId: string, input: unknown): Promise<GenerateOutfitsResult> {
  const record =
    input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const inspoId = typeof record.inspoId === "string" ? record.inspoId.trim().toLowerCase() : "";
  if (!isUuid(inspoId)) return { ok: false, code: "invalid", error: "That picture is gone." };

  const occasion =
    typeof record.occasion === "string" && isOccasionId(record.occasion) ? record.occasion : "everyday";

  let weather = RESTYLE_FALLBACK_WEATHER;
  if (record.weather !== undefined && record.weather !== null) {
    const checked = validateWeatherSnapshot(record.weather);
    if (!checked.ok) return { ok: false, code: "invalid", error: checked.errors[0] };
    weather = checked.weather;
  }

  const rawCount = typeof record.count === "number" && Number.isFinite(record.count) ? record.count : RESTYLE_DEFAULT_COUNT;
  const count = Math.min(5, Math.max(1, Math.round(rawCount)));

  return generateOutfitsForUser(userId, { occasion, weather, count, pinned: [], excluded: [], inspoId });
}

/* ------------------------------------------------------------------ */
/* Generate                                                            */
/* ------------------------------------------------------------------ */

export async function generateOutfitsForUser(
  userId: string,
  input: GenerationRequest,
  options: { tasteNotes?: string; builtIn?: boolean } = {},
): Promise<GenerateOutfitsResult> {
  const active = await loadActiveBlocks(userId);
  if (active.length === 0) {
    return { ok: false, code: "empty-closet", error: "Your closet is empty. Add a few pieces first." };
  }

  const byId = new Map(active.map((b) => [b.id, b]));
  // A pin that is not (or no longer) an active piece of this closet can never
  // be satisfied: say so rather than quietly styling around something else.
  if (input.pinned.some((id) => !byId.has(id))) {
    return {
      ok: false,
      code: "invalid",
      error: "A pinned piece is no longer in your closet. Unpin it and try again.",
    };
  }
  let request = { ...input, pinned: usablePins(input.pinned, byId) };
  const weatherContext = filterClosetForWeather(active, request.weather);
  const excluded = new Set(request.excluded);
  const chosen = new Map<string, Block>();
  for (const block of weatherContext.wearable) {
    if (!excluded.has(block.id)) chosen.set(block.id, block);
  }
  // Pinned pieces survive the weather filter: the user asked for them on purpose.
  for (const id of request.pinned) {
    const block = byId.get(id);
    if (block) chosen.set(block.id, block);
  }

  const candidates = [...chosen.values()];
  const filteredOutCount = Math.max(0, active.length - candidates.length);

  const has = (category: Category) => candidates.some((b) => b.category === category);
  if (!has("footwear") || !((has("top") && has("bottom")) || has("fullbody"))) {
    const missing: string[] = [];
    if (!has("footwear")) missing.push("shoes");
    if (!has("fullbody")) {
      if (!has("top")) missing.push("a top");
      if (!has("bottom")) missing.push("a bottom");
    }
    return {
      ok: false,
      code: "too-few-pieces",
      error: `Not enough to work with today: nothing in the closet covers ${missing.join(" and ")} for this weather. Add pieces, or set the weather by hand.`,
    };
  }

  const style = await loadStyle(userId, request.styleId);
  // A style id that isn't this user's (or was deleted) is dropped, so the
  // stored request — and every event derived from it — only names their own.
  if (request.styleId && !style) request = { ...request, styleId: undefined };

  // Phase 4 (inspiration): a restyle is a normal generation with the pictured
  // look described in the prompt. The analysis has to exist already — the
  // generator never calls the vision model itself.
  let inspo: Inspo | null = null;
  if (request.inspoId) {
    inspo = await loadAnalyzedInspo(userId, request.inspoId);
    if (!inspo?.analysis) {
      return {
        ok: false,
        code: "invalid",
        error: "That picture has not been read yet. Open it and analyse it first.",
      };
    }
  }
  const styleReferences =
    request.styleId && isUuid(request.styleId) ? await styleReferenceLines(userId, request.styleId) : [];

  // Phase 3 (taste memory): fall back to the learned notes when the caller
  // passed none.
  const candidateMap = new Map(candidates.map((b) => [b.id, b]));
  const llm = await getLlmSettingsForUser(userId);
  const wantsModel = !options.builtIn && llm.provider !== "mock" && providerConfigured(llm).ok;
  const useModel = wantsModel && (await consumeQuota(userId, "generate")).ok;
  const tasteNotes = useModel
    ? (options.tasteNotes ?? (await tasteNotesForPrompt(userId, request.styleId ?? null)))
    : "";
  // Overwritten with the id the provider reports, which can differ from the one
  // asked for (OpenRouter resolves ":floor" and friends to a concrete model).
  let model = llm.models.outfits;

  const usage: Usage = {
    inputTokens: 0,
    outputTokens: 0,
    cacheReadInputTokens: 0,
    cacheCreationInputTokens: 0,
    attempts: 0,
  };

  let outfits: Outfit[] = [];
  let lastProblems: string[] = [];

  for (let attempt = 0; useModel && attempt < 2 && outfits.length === 0; attempt++) {
    // A second try is a second bill.
    if (attempt > 0 && !(await consumeQuota(userId, "generate")).ok) break;
    const prompt = buildOutfitPrompt({
      candidates,
      request,
      style,
      weatherContext,
      tasteNotes,
      inspiration: inspo?.analysis ? inspirationForPrompt(inspo.analysis) : undefined,
      styleReferences,
      correction:
        attempt === 0
          ? undefined
          : `Your previous answer could not be used: ${lastProblems.slice(0, 4).join("; ") || "no usable outfit came back"}. Use only the short ids listed above, give every outfit footwear and either a top and a bottom or one full-body piece, and return ${request.count} outfit${request.count === 1 ? "" : "s"}.`,
    });

    usage.attempts += 1;
    const answer = await callStructured(
      {
        task: "outfits",
        system: OUTFIT_SYSTEM_PROMPT,
        user: prompt.user,
        schema: outfitsOutputSchema,
        schemaName: "outfits",
        maxTokens: MAX_TOKENS,
      },
      llm,
    );

    if (!answer.ok) {
      // A malformed answer is worth one more go with a correction; a refusal or
      // a rate limit will say the same thing twice.
      if (answer.code === "invalid-output" && attempt === 0) {
        lastProblems = [answer.error];
        continue;
      }
      console.error(`[generate] model call failed (${answer.code}), using the built-in stylist: ${answer.error}`);
      break;
    }

    model = answer.model;
    usage.inputTokens += answer.usage.inputTokens;
    usage.outputTokens += answer.usage.outputTokens;
    usage.cacheReadInputTokens += answer.usage.cacheReadInputTokens ?? 0;
    usage.cacheCreationInputTokens += answer.usage.cacheCreationInputTokens ?? 0;

    const problems: string[] = [];
    const accepted: Outfit[] = [];
    for (const resolved of resolveOutfits(answer.value, prompt.index)) {
      const validated = validateOutfit(resolved, candidateMap, request.pinned);
      if (validated.ok) accepted.push(validated.outfit);
      else problems.push(`"${resolved.name || "unnamed"}": ${validated.errors.join(", ")}`);
    }

    if (problems.length) {
      console.warn(`[generate] dropped ${problems.length} outfit(s): ${problems.join(" | ")}`);
    }
    lastProblems = problems;
    outfits = accepted.slice(0, request.count);
  }

  if (outfits.length === 0) {
    model = BUILT_IN_MODEL;
    const preferred = inspo?.analysis && inspo.match ? matchToSlots(inspo.match, inspo.analysis) : {};
    outfits = await composeLocally(userId, active, request, style, preferred);
  }

  if (outfits.length === 0) {
    return {
      ok: false,
      code: "too-few-pieces",
      error: "The stylist could not put together a wearable outfit from these pieces. Try a different occasion or fewer pins.",
    };
  }

  const [row] = await db
    .insert(generations)
    .values({
      userId,
      request,
      outfits,
      filteredOutCount,
      model,
      usage,
    })
    .returning({ id: generations.id, createdAt: generations.createdAt });

  return {
    ok: true,
    result: {
      id: row.id,
      request,
      outfits,
      filteredOutCount,
      model,
      createdAt: row.createdAt.toISOString(),
    },
  };
}

/* ------------------------------------------------------------------ */
/* Swap a single slot (no model call)                                  */
/* ------------------------------------------------------------------ */

export async function swapSlotForUser(userId: string, input: SwapSlotInput): Promise<SwapSlotResult> {
  const { generationId, outfitId, slot, toBlockId, fromBlockId } = input ?? {};

  if (!isUuid(generationId) || !isUuid(toBlockId) || (fromBlockId != null && !isUuid(fromBlockId))) {
    return { ok: false, error: "That swap does not look right." };
  }
  if (typeof outfitId !== "string" || !outfitId) {
    return { ok: false, error: "That outfit is no longer available." };
  }
  const isAccessories = slot === "accessories";
  if (!isAccessories && !(slot in SLOT_CATEGORY)) {
    return { ok: false, error: "Unknown slot." };
  }

  // Read, change and write the generation in one transaction with its row
  // locked: two swaps on different cards of one set would otherwise both read
  // the same outfits, and the second write would undo the first.
  return db.transaction(async (tx): Promise<SwapSlotResult> => {
    const [generation] = await tx
      .select({ id: generations.id, outfits: generations.outfits, request: generations.request })
      .from(generations)
      .where(and(eq(generations.id, generationId), eq(generations.userId, userId)))
      .for("update")
      .limit(1);

    if (!generation) return { ok: false, error: "That set of outfits is gone." };

    const outfits = (Array.isArray(generation.outfits) ? generation.outfits : []) as Outfit[];
    const target = outfits.find((o) => o?.id === outfitId);
    if (!target) return { ok: false, error: "That outfit is no longer available." };

    const [blockRow] = await tx
      .select()
      .from(blocks)
      .where(and(eq(blocks.id, toBlockId), eq(blocks.userId, userId), isNull(blocks.archivedAt)))
      .limit(1);
    if (!blockRow) return { ok: false, error: "That piece is not in your closet." };

    const block = rowToBlock(blockRow);
    const wanted: Category = isAccessories ? "accessory" : SLOT_CATEGORY[slot as OutfitSlot];
    if (block.category !== wanted) {
      return { ok: false, error: `${block.label} cannot go in that slot.` };
    }

    const slots = { ...target.slots, accessories: [...(target.slots.accessories ?? [])] };
    // Swapping an accessory for itself changes nothing: no write, no event.
    if (isAccessories && toBlockId === fromBlockId && slots.accessories.includes(toBlockId)) {
      return { ok: true, outfit: target };
    }
    if (isAccessories && toBlockId !== fromBlockId && slots.accessories.includes(toBlockId)) {
      return { ok: false, error: `${block.label} is already in this outfit.` };
    }

    if (isAccessories) {
      if (fromBlockId) {
        const at = slots.accessories.indexOf(fromBlockId);
        if (at >= 0) slots.accessories[at] = toBlockId;
        else if (!slots.accessories.includes(toBlockId)) slots.accessories.push(toBlockId);
      } else if (!slots.accessories.includes(toBlockId)) {
        slots.accessories.push(toBlockId);
      }
      slots.accessories = [...new Set(slots.accessories)].slice(0, MAX_ACCESSORIES);
    } else {
      const key = slot as OutfitSlot;
      slots[key] = toBlockId;
      // A full-body piece and a top/bottom pair are mutually exclusive.
      if (key === "fullbody") {
        slots.top = undefined;
        slots.bottom = undefined;
      } else if (key === "top" || key === "bottom") {
        slots.fullbody = undefined;
      }
    }

    // Swapping a top into a dress outfit (or a dress into a top-and-bottom
    // one) must still leave a wearable outfit; the app never offers the
    // former, but the API must not store an outfit no one can save.
    if (!slots.footwear || !(slots.fullbody || (slots.top && slots.bottom))) {
      return { ok: false, error: "That would leave the outfit without a top and a bottom, or a full-body piece." };
    }

    // A changed outfit is a new outfit: a fresh id lets it be saved next to the old one.
    const updated: Outfit = { ...target, id: crypto.randomUUID(), slots };
    const nextOutfits = outfits.map((o) => (o.id === outfitId ? updated : o));

    const occasion =
      typeof (generation.request as { occasion?: unknown } | null)?.occasion === "string"
        ? ((generation.request as { occasion: string }).occasion)
        : null;
    // Only the user's own style, whatever an older stored request says.
    const { styleId } = await ownedRefs(userId, {
      styleId: (generation.request as { styleId?: unknown } | null)?.styleId,
    });

    await tx.update(generations).set({ outfits: nextOutfits }).where(eq(generations.id, generationId));
    await tx.insert(outfitEvents).values({
      userId,
      type: "swapped",
      outfit: updated,
      detail: { slot, fromId: fromBlockId ?? null, toId: toBlockId },
      styleId,
      occasion,
      generationId,
    });

    return { ok: true, outfit: updated };
  });
}
