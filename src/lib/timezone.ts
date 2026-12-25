import "server-only";

import { cookies } from "next/headers";

/** Set by <TimeZoneCookie /> on the client; the server has no other way to know. */
export const TIME_ZONE_COOKIE = "tz";

/** The native app says it with every request. */
export const TIME_ZONE_HEADER = "x-time-zone";

function knownZone(zone: string | null | undefined): string | undefined {
  if (!zone) return undefined;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: zone });
    return zone;
  } catch {
    return undefined;
  }
}

/** The visitor's IANA time zone, or UTC until their browser has told us. */
export async function getTimeZone(): Promise<string> {
  const raw = (await cookies()).get(TIME_ZONE_COOKIE)?.value;
  return knownZone(raw && decodeURIComponent(raw)) ?? "UTC";
}

/** The IANA time zone an API request names, if it names one. */
export function requestTimeZone(request: Request): string | undefined {
  return knownZone(request.headers.get(TIME_ZONE_HEADER));
}
