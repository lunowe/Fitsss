import { describe, expect, it } from "vitest";

import { IDEMPOTENCY_KEY_RE } from "@/lib/api/idempotency";

import { saveKeyFor, settleSave } from "./saveKey";

describe("saveKeyFor", () => {
  it("names a retry like the first try, and the next save differently", () => {
    const tee = [{ typeId: "t-shirt", quantity: 1 }];
    const first = saveKeyFor(tee);
    expect(first).toMatch(IDEMPOTENCY_KEY_RE);
    expect(saveKeyFor([{ typeId: "t-shirt", quantity: 1 }])).toBe(first);
    expect(saveKeyFor([{ typeId: "t-shirt", quantity: 2 }])).not.toBe(first);

    settleSave();
    expect(saveKeyFor(tee)).not.toBe(first);
  });
});
