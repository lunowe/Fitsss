import "server-only";

import { cookies } from "next/headers";

/** Set by <TimeZoneCookie /> on the client; the server has no other way to know. */
export const TIME_ZONE_COOKIE = "tz";

/** The visitor's IANA time zone, or UTC until their browser has told us. */
export async function getTimeZone(): Promise<string> {
  const raw = (await cookies()).get(TIME_ZONE_COOKIE)?.value;
  if (!raw) return "UTC";
  const zone = decodeURIComponent(raw);
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: zone });
    return zone;
  } catch {
    return "UTC";
  }
}
