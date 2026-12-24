/**
 * Ids for public links. Ten characters from a 32-letter alphabet is 50 bits:
 * short enough to read out, far too many to guess. No vowels, so no words; no
 * look-alikes, so nothing to misread.
 */
const ALPHABET = "23456789bcdfghjkmnpqrstvwxyzBCDF";
const LENGTH = 10;
const FIT_ID = new RegExp(`^[${ALPHABET}]{${LENGTH}}$`);

export function newFitId(): string {
  // 256 is a multiple of 32, so the remainder is not biased.
  return Array.from(crypto.getRandomValues(new Uint8Array(LENGTH)), (byte) => ALPHABET[byte % ALPHABET.length]).join("");
}

export function isFitId(value: unknown): value is string {
  return typeof value === "string" && FIT_ID.test(value);
}
