/**
 * What has been tapped on the starter wall: preset id to colour index. Lives in
 * localStorage per user, so a refresh or a closed tab loses nothing. Read with
 * `useSyncExternalStore`; the server always renders an untouched wall.
 */
import { getStarterPreset } from "@/domain/starter";

export type Picks = Readonly<Record<string, number>>;

const EMPTY: Picks = {};

let picks: Picks = EMPTY;
let key: string | null = null;
const listeners = new Set<() => void>();

function parse(raw: string | null): Picks {
  if (!raw) return EMPTY;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return EMPTY;
    const entries = Object.entries(value).filter(([id, color]) => getStarterPreset(id) && Number.isInteger(color) && color >= 0);
    return entries.length ? Object.fromEntries(entries) : EMPTY;
  } catch {
    return EMPTY;
  }
}

function commit(next: Picks) {
  picks = next;
  if (key) {
    try {
      if (Object.keys(next).length) window.localStorage.setItem(key, JSON.stringify(next));
      else window.localStorage.removeItem(key);
    } catch {
      // No storage (private mode): the wall still works until the page closes.
    }
  }
  for (const listener of listeners) listener();
}

/** A `subscribe` bound to one user, so accounts on a shared phone stay apart. */
export function subscribeFor(userId: string) {
  return (listener: () => void) => {
    const wanted = `fitsss-starter:${userId}`;
    if (key !== wanted) {
      key = wanted;
      try {
        picks = parse(window.localStorage.getItem(wanted));
      } catch {
        picks = EMPTY;
      }
    }
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
}

export const getPicks = () => picks;
export const getServerPicks = () => EMPTY;

export function toggle(id: string) {
  if (id in picks) {
    const next = { ...picks };
    delete next[id];
    commit(next);
  } else commit({ ...picks, [id]: 0 });
}

export function cycle(id: string) {
  const count = getStarterPreset(id)?.colors.length ?? 1;
  commit({ ...picks, [id]: ((picks[id] ?? 0) + 1) % count });
}

/** Keeps only these presets: the ones that could not be saved, or none. */
export function keep(ids: readonly string[]) {
  commit(Object.fromEntries(Object.entries(picks).filter(([id]) => ids.includes(id))));
}
