import { unstable_rethrow } from "next/navigation";

/**
 * Awaits a server action. Null means the call itself failed (offline, server
 * down), so the caller can say so and keep what the user typed. Redirects,
 * like an expired session, still go through.
 */
export async function attempt<T>(call: () => Promise<T>): Promise<T | null> {
  try {
    return await call();
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

/** Said whenever `attempt` comes back empty. */
export const OFFLINE = "Couldn't reach the server. Try again.";
