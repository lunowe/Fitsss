import { getSessionCookie } from "better-auth/cookies";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

/**
 * A cheap first gate: no session cookie, no app. It only ever sends people to
 * /login. Whether a cookie is still worth anything takes a database lookup, so
 * the way back into the app is decided by the login page itself; deciding it
 * here by the cookie's presence bounced stale cookies between the two forever.
 */
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/closet/:path*",
    "/today/:path*",
    "/mix/:path*",
    "/looks/:path*",
    "/styles/:path*",
    "/inspo/:path*",
    "/trips/:path*",
    "/you/:path*",
    "/week/:path*",
    "/welcome/:path*",
  ],
};
