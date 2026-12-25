import { beforeEach, describe, expect, it, vi } from "vitest";

/** A server that stores what it is sent, and can lose the answer. */
const server = vi.hoisted(() => ({ saves: new Map<string, unknown[]>(), offline: false, loseAnswer: false }));
vi.mock("@/server/blocks", () => ({
  createBlocks: async (inputs: unknown[], key: string) => {
    server.saves.set(key, inputs);
    if (server.loseAnswer) throw new Error("Failed to fetch");
    return { created: inputs, failed: [] };
  },
  settleBlocks: async (key: string) => {
    if (server.offline) throw new Error("Failed to fetch");
    return (server.saves.get(key) ?? []).map((_, index) => index);
  },
}));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {} }));

import { sendPieces, settlePending } from "./pendingSave";

const white = { id: "white", input: { quantity: 1 } };
const navy = { id: "navy", input: { quantity: 2 } };

describe("a save whose answer got lost", () => {
  beforeEach(() => Object.assign(server, { offline: false, loseAnswer: false }));

  it("is settled before the next one, screen by screen", async () => {
    server.loseAnswer = true;
    expect(await sendPieces("cart", [white, navy])).toBeNull();

    // Another screen saves in between, which says nothing about the cart.
    server.loseAnswer = false;
    expect(await settlePending("starter:a")).toEqual(new Map());
    expect((await sendPieces("starter:a", [white]))?.created).toHaveLength(1);

    server.offline = true;
    expect(await settlePending("cart")).toBeNull();
    server.offline = false;
    expect(await settlePending("cart")).toEqual(new Map([["white", 1], ["navy", 2]]));
    expect(await settlePending("cart")).toEqual(new Map());
  });

  it("leaves nothing to settle when the answer came", async () => {
    await sendPieces("cart", [white]);
    expect(await settlePending("cart")).toEqual(new Map());
  });
});
