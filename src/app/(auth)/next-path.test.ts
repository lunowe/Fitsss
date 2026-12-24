import { describe, expect, it } from "vitest";

import { safeNext } from "./next-path";

describe("safeNext", () => {
  it.each(["/today", "/f/abc?x=1#top", "/closet/add"])("keeps %s", (path) => {
    expect(safeNext(path, "/x")).toBe(path);
  });

  it.each([
    undefined,
    "",
    "today",
    "https://evil.com",
    "//evil.com",
    "/\\evil.com",
    "/\t/evil.com",
    "/\n/evil.com",
    "/.//evil.com",
    "/a/..//evil.com",
    "javascript:alert(1)",
    "/login",
    "/register?next=/register",
    "/api/auth/sign-out",
  ])("refuses %j", (path) => {
    expect(safeNext(path, "/x")).toBe("/x");
  });

  it("takes the first of several", () => {
    expect(safeNext(["/today", "//evil.com"], "/x")).toBe("/today");
  });
});
