import { describe, expect, it } from "vitest";

import { isDealt, signPair } from "./ticket";

const scope = { userId: "ada", week: "2026-W52", pair: "a:b" };
const ticket = signPair("secret", scope);

describe("pair tickets", () => {
  it("open the pair they were made for", () => {
    expect(isDealt("secret", scope, ticket)).toBe(true);
  });

  it("are no use to anyone else, in another week, or for another pair", () => {
    expect(isDealt("secret", { ...scope, userId: "ben" }, ticket)).toBe(false);
    expect(isDealt("secret", { ...scope, week: "2026-W53" }, ticket)).toBe(false);
    expect(isDealt("secret", { ...scope, pair: "a:c" }, ticket)).toBe(false);
    expect(isDealt("other", scope, ticket)).toBe(false);
  });

  it("cannot be shuffled between fields", () => {
    expect(isDealt("secret", { userId: "ada2026", week: "-W52", pair: "a:b" }, ticket)).toBe(false);
  });

  it("turn away anything that is not a ticket", () => {
    for (const junk of [undefined, null, "", 7, {}, ticket.slice(1), `${ticket}x`, "!".repeat(43)]) expect(isDealt("secret", scope, junk)).toBe(false);
  });

  it("refuse to work without a secret", () => {
    expect(() => signPair("", scope)).toThrow();
    expect(isDealt("", scope, ticket)).toBe(false);
  });
});
