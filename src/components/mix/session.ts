import type { Mix, ReelId } from "./pick";

/** What the Mix screen remembers while you are off looking at another tab. */
export class Session {
  history: Mix[] = [];
  /** Keys of the last fits, so a shuffle does not deal them again. */
  recent: string[] = [];
  held: ReadonlySet<ReelId> = new Set();
  /** Look id per fit saved or worn here, to show it as such. */
  saved = new Map<string, string>();
  worn = new Map<string, string>();

  constructor(public mix: Mix) {}

  /** A new fit is on. */
  record(next: Mix, key: string) {
    this.history = [...this.history.slice(-29), this.mix];
    this.recent = [...this.recent.slice(-15), key];
    this.mix = next;
  }

  /** Steps back one fit, if there is one. */
  undo(): Mix | null {
    const back = this.history.at(-1);
    if (!back) return null;
    this.history = this.history.slice(0, -1);
    this.mix = back;
    return back;
  }

  hold(held: ReadonlySet<ReelId>) {
    this.held = held;
  }
}

const sessions = new Map<string, Session>();

const drop = (fits: Map<string, string>, lookId: string) => {
  for (const [key, id] of fits) if (id === lookId) fits.delete(key);
};

/** A look's wear was taken back on another screen. */
export function forgetWear(lookId: string): void {
  for (const session of sessions.values()) drop(session.worn, lookId);
}

/** A look was removed on another screen, and its wears with it. */
export function forgetLook(lookId: string): void {
  forgetWear(lookId);
  for (const session of sessions.values()) drop(session.saved, lookId);
}

/** The running session for a closet. Only kept in the browser: the server serves everyone. */
export function resumeSession(closet: string, start: () => Mix): Session {
  const running = sessions.get(closet);
  if (running) return running;
  const session = new Session(start());
  if (typeof window !== "undefined") sessions.set(closet, session);
  return session;
}
