import { beforeEach, describe, expect, it, vi } from "vitest";
import { paletteToBlockColor } from "@/domain";

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  revalidatePath: vi.fn(),
  requireUser: vi.fn(),
  count: vi.fn(),
  values: vi.fn(),
  set: vi.fn(),
}));

vi.mock("@/db", () => ({
  db: {
    transaction: mocks.transaction,
    update: () => ({
      set: (values: unknown) => {
        mocks.set(values);
        return { where: () => ({ returning: async () => [row] }) };
      },
    }),
  },
}));
vi.mock("@/lib/session", () => ({ requireUser: mocks.requireUser }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("server-only", () => ({}));
// The action loads the user's custom piece types before validating; this test
// only cares about the built-in catalog.
vi.mock("@/server/catalog-queries", () => ({
  applyUserCatalog: async () => ({ categories: [], types: [], art: {} }),
  applyUserCatalogFor: async () => ({ categories: [], types: [], art: {} }),
  loadCatalogExtension: async () => ({ categories: [], types: [], art: {} }),
}));

import { createBlocks, updateBlock } from "./blocks";
import { rowToBlock } from "./blocks-queries";

const now = new Date("2026-01-02T03:04:05.000Z");
const white = paletteToBlockColor("white");

const row = {
  id: "7a34c182-2d98-4472-9b49-2194175755de",
  userId: "user-1",
  typeId: "t-shirt",
  category: "top",
  color: white,
  secondaryColor: null,
  fit: "relaxed",
  variant: null,
  material: "cotton",
  pattern: "solid",
  patternColor: null,
  weight: null,
  effectiveWeight: "light",
  quantity: 1,
  nickname: null,
  notes: null,
  warmth: 1,
  formality: 2,
  seasons: ["spring", "summer"],
  label: "white relaxed cotton t-shirt",
  createdAt: now,
  updatedAt: now,
  archivedAt: null,
};

describe("rowToBlock", () => {
  it("maps nullable database columns to optional domain fields", () => {
    const block = rowToBlock(row);

    expect(block).toMatchObject({
      id: row.id,
      userId: "user-1",
      color: white,
      secondaryColor: undefined,
      variant: undefined,
      weight: undefined,
      archivedAt: null,
    });
    expect(block.createdAt).toBe(now);
  });
});

describe("createBlocks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUser.mockResolvedValue({ id: "user-1", email: "dev@fitsss.local", name: "Dev" });
    mocks.transaction.mockImplementation(async (callback) =>
      callback({
        select: () => ({ from: () => ({ where: () => ({ for: async () => [{ id: "user-1" }] }) }) }),
        $count: mocks.count,
        insert: () => ({
          values: (values: unknown) => {
            mocks.values(values);
            return { returning: async () => [row] };
          },
        }),
      }),
    );
    mocks.count.mockResolvedValue(0);
  });

  const tee = { typeId: "t-shirt", color: white, fit: "relaxed", pattern: "solid", quantity: 1 };

  it("refuses more pieces than one call or one closet can take", async () => {
    const many = await createBlocks(Array.from({ length: 61 }, () => tee), "");
    expect(many.created).toEqual([]);
    expect(many.failed).toHaveLength(61);
    expect(mocks.transaction).not.toHaveBeenCalled();

    mocks.count.mockResolvedValue(399);
    const over = await createBlocks([tee, { typeId: "not-real" }, tee], "");
    expect(over.created).toEqual([]);
    expect(over.failed.map((f) => f.index)).toEqual([0, 1, 2]);
    expect(mocks.values).not.toHaveBeenCalled();

    expect((await createBlocks([tee], "")).created).toHaveLength(1);
  });

  it("returns created blocks alongside indexed validation failures", async () => {
    const result = await createBlocks([
      {
        typeId: "t-shirt",
        color: white,
        fit: "relaxed",
        material: "cotton",
        pattern: "solid",
        quantity: 1,
      },
      { typeId: "not-real", color: white, fit: "regular" },
    ], "");

    expect(result.created).toHaveLength(1);
    expect(result.failed).toEqual([
      {
        index: 1,
        errors: ["typeId: unknown piece type"],
      },
    ]);
    expect(mocks.transaction).toHaveBeenCalledOnce();
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/closet");
  });
});

describe("updateBlock", () => {
  it("writes null for a field the person cleared, so it is really cleared", async () => {
    mocks.requireUser.mockResolvedValue({ id: "user-1", email: "", name: "" });
    await updateBlock(row.id, {
      typeId: "t-shirt",
      color: white,
      fit: "regular",
      pattern: "solid",
      quantity: 1,
    });
    expect(mocks.set).toHaveBeenCalledWith(
      expect.objectContaining({
        secondaryColor: null,
        variant: null,
        material: null,
        weight: null,
        nickname: null,
        notes: null,
      }),
    );
  });
});
