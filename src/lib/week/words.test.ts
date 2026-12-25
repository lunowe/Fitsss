import { describe, expect, it } from "vitest";

import { ordinal, timeLeft } from "./words";

describe("timeLeft", () => {
  const left = (at: string) => timeLeft("2026-W52", new Date(at));

  it("speaks in days, then hours", () => {
    expect(left("2026-12-21T00:00:00Z")).toBe("7 days left");
    expect(left("2026-12-24T22:13:00Z")).toBe("3 days left");
    expect(left("2026-12-26T12:00:00Z")).toBe("1 day left");
    expect(left("2026-12-27T19:00:00Z")).toBe("5 hours left");
    expect(left("2026-12-27T22:30:00Z")).toBe("1 hour left");
    expect(left("2026-12-27T23:30:00Z")).toBe("Last hour");
    expect(left("2026-12-28T00:00:01Z")).toBe("Just closed");
  });
});

describe("ordinal", () => {
  it("handles the teens", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 103, 111].map(ordinal)).toEqual(
      ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "103rd", "111th"],
    );
  });
});
