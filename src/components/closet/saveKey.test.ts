import { describe, expect, it } from "vitest";

import { IDEMPOTENCY_KEY_RE } from "@/lib/api/idempotency";

import { saveKeyFor, settleSave } from "./saveKey";

describe("saveKeyFor", () => {
  it("names a retry like the first try, and the next save differently", () => {
    const tee = [{ typeId: "t-shirt", quantity: 1 }];
    const first = saveKeyFor("cart", tee);
    expect(first).toMatch(IDEMPOTENCY_KEY_RE);
    expect(saveKeyFor("cart", [{ typeId: "t-shirt", quantity: 1 }])).toBe(first);
    expect(saveKeyFor("cart", [{ typeId: "t-shirt", quantity: 2 }])).not.toBe(first);

    // Another screen's save says nothing about this one.
    saveKeyFor("starter", tee);
    settleSave("starter");
    expect(saveKeyFor("cart", tee)).toBe(first);

    settleSave("cart");
    expect(saveKeyFor("cart", tee)).not.toBe(first);
  });
});
