import {
  MAX_ACCESSORIES,
  SLOT_CATEGORY,
  isOccasionId,
  outfitBlockIds,
  type Category,
  type OccasionId,
  type OutfitSlot,
  type OutfitSlots,
  type WeatherSnapshot,
} from "@/domain";
import { normalizeWeather, validateOutfitSlots } from "@/server/looks-validate";

/** What the fit was scored for, so the link shows the number the owner saw. */
export interface ShareContext {
  occasion?: OccasionId;
  weather?: WeatherSnapshot | null;
}

/** What `createSharedFit` takes from the client, checked and cleaned. */
export interface ShareInput {
  name: string;
  slots: OutfitSlots;
  /** Whether the first name goes on the page. */
  showName: boolean;
  context: ShareContext;
}

export const MAX_SHARE_NAME = 60;

/** Control, zero-width and direction characters: invisible, and they break other people's screens. */
const INVISIBLE = /[\p{Cc}\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/gu;

export function cleanName(value: unknown): string {
  if (typeof value !== "string") return "";
  const text = value.normalize("NFC").replace(INVISIBLE, " ").replace(/\s+/g, " ").trim();
  return [...text].slice(0, MAX_SHARE_NAME).join("").trim();
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function validateShareInput(input: unknown): { ok: true; value: ShareInput } | { ok: false; errors: string[] } {
  const raw = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  const slots = validateOutfitSlots(raw.slots);
  if (!slots.ok) return slots;
  slots.value.accessories = slots.value.accessories.slice(0, MAX_ACCESSORIES);
  if (!outfitBlockIds(slots.value).every((id) => UUID_RE.test(id))) {
    return { ok: false, errors: ["That outfit uses pieces that are not in your closet"] };
  }
  const context = (typeof raw.context === "object" && raw.context !== null ? raw.context : {}) as Record<string, unknown>;
  return {
    ok: true,
    value: {
      name: cleanName(raw.name) || "Today's fit",
      slots: slots.value,
      showName: raw.showName === true,
      context: {
        occasion: typeof context.occasion === "string" && isOccasionId(context.occasion) ? context.occasion : undefined,
        weather: normalizeWeather(context.weather),
      },
    },
  };
}

/** Every slot holds a piece of its own kind, so nothing odd ends up on a public page. */
export function slotsMatch(slots: OutfitSlots, categoryOf: Map<string, Category>): boolean {
  return (
    (Object.keys(SLOT_CATEGORY) as OutfitSlot[]).every((slot) => {
      const id = slots[slot];
      return !id || categoryOf.get(id) === SLOT_CATEGORY[slot];
    }) && slots.accessories.every((id) => categoryOf.get(id) === "accessory")
  );
}

/** "Lena Marie Vogt" → "Lena". Never an email address. */
export function firstNameOf(name: string): string | null {
  const first = cleanName(name).split(" ")[0] ?? "";
  return first && !first.includes("@") ? first.slice(0, 24) : null;
}
