import type { Mix, ReelId } from "./pick";

/** What the Mix screen remembers while you are off looking at another tab. */
export class Session {
  history: Mix[] = [];
  /** Keys of the last fits, so a shuffle does not deal them again. */
  recent: string[] = [];
  held: ReadonlySet<ReelId> = new Set();
  /** Keys of the fits saved here, to show them as saved. */
  saved = new Set<string>();
  worn = new Set<string>();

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

/** A look was removed, or a wear taken back, on another screen: Mix no longer knows what is kept. */
export function forgetKept(): void {
  for (const session of sessions.values()) {
    session.saved.clear();
    session.worn.clear();
  }
}

/** The running session for a closet. Only kept in the browser: the server serves everyone. */
export function resumeSession(closet: string, start: () => Mix): Session {
  const running = sessions.get(closet);
  if (running) return running;
  const session = new Session(start());
  if (typeof window !== "undefined") sessions.set(closet, session);
  return session;
}
