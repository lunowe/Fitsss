"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Tells the server which day it is for this person. Refreshes once if it changed. */
export function TimeZoneCookie() {
  const router = useRouter();
  useEffect(() => {
    const zone = encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC");
    if (document.cookie.split("; ").includes(`tz=${zone}`)) return;
    document.cookie = `tz=${zone}; path=/; max-age=31536000; samesite=lax`;
    // Not in the mounting commit itself: the router is not ready for it yet.
    const timer = setTimeout(() => router.refresh());
    return () => clearTimeout(timer);
  }, [router]);
  return null;
}
