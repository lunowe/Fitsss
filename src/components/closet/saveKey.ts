/**
 * Names a save of new pieces, so sending it again after a lost answer stores
 * nothing twice: the server answers a key it has seen with what it did then.
 *
 * The same pieces keep the same key until the server has answered, also across
 * a reload. After that the next save is a new one, because adding a second
 * white tee later is not a retry.
 */
type Screen = "cart" | "starter";

const attempts = new Map<Screen, string>();
const storageKey = (screen: Screen) => `fitsss-save-${screen}`;

/** Two 32-bit hashes of the text. It only tells one save from the next, so nothing stronger is needed. */
function digest(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  return [a, b].map((n) => (n >>> 0).toString(36)).join("-");
}

export function saveKeyFor(screen: Screen, inputs: readonly unknown[]): string {
  let id = attempts.get(screen) ?? null;
  try {
    id ??= window.sessionStorage.getItem(storageKey(screen));
  } catch {
    // Storage may be unavailable (private mode); the id still works in memory.
  }
  id ??= Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => n.toString(16).padStart(2, "0")).join("");
  attempts.set(screen, id);
  try {
    window.sessionStorage.setItem(storageKey(screen), id);
  } catch {}
  return `${id}-${digest(JSON.stringify(inputs))}`;
}

/** The server answered: whatever this screen saves next is a new save. */
export function settleSave(screen: Screen): void {
  attempts.delete(screen);
  try {
    window.sessionStorage.removeItem(storageKey(screen));
  } catch {}
}
