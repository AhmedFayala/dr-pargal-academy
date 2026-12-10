import { describe, expect, test } from "vitest";
import { computeNextAttempt } from "./outbox.js";

describe("outbox backoff", () => {
  test("grows exponentially, jitters within the ceiling, and caps at six hours", () => {
    const now = 1_000_000;
    const low = (): number => 0;
    const high = (): number => 1;
    expect(computeNextAttempt(1, low, now) - now).toBe(15_000);
    expect(computeNextAttempt(1, high, now) - now).toBe(30_000);
    expect(computeNextAttempt(3, low, now) - now).toBe(60_000);
    expect(computeNextAttempt(12, high, now) - now).toBe(6 * 60 * 60 * 1000);
  });
});
