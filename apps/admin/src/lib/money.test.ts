import { describe, expect, test } from "vitest";
import { parseEgpToPiastres, piastresToEgpInput } from "./money";

describe("money input", () => {
  test("Latin and Arabic-Indic amounts both become integer piastres", () => {
    expect(parseEgpToPiastres("1500")).toBe(150_000);
    expect(parseEgpToPiastres("١٥٠٠")).toBe(150_000);
    expect(parseEgpToPiastres("١٥٠٠٫٥")).toBe(150_050);
  });

  test("a fraction beyond two decimals is refused, not rounded", () => {
    expect(parseEgpToPiastres("10.999")).toBeNull();
    expect(parseEgpToPiastres("abc")).toBeNull();
  });

  test("the edit form prefill is Latin and round-trips", () => {
    expect(piastresToEgpInput(150_050)).toBe("1500.50");
    expect(parseEgpToPiastres(piastresToEgpInput(150_050))).toBe(150_050);
  });
});
