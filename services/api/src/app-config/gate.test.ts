import { describe, expect, test } from "vitest";

type GateModule = typeof import("./gate.js");

async function loadGate(): Promise<GateModule | null> {
  try {
    return await import("./gate.js");
  } catch {
    return null;
  }
}

const baseRelease = {
  versionCode: 5,
  versionName: "1.2.0",
  minSupportedVersionCode: 3,
  essential: false,
  apkUrl: "https://get.ahmedsaleh.pro/dr-pargal-academy-5.apk",
  apkSha256: "a".repeat(64),
  releaseNotesUrl: "https://academy.ahmedsaleh.pro/releases/1.2.0",
};

describe("evaluateVersionGate", () => {
  test("below the minimum is a required update", async () => {
    const gate = await loadGate();
    expect(gate).not.toBeNull();
    const result = gate!.evaluateVersionGate(baseRelease, 2);
    expect(result.updateRequired).toBe(true);
    expect(result.updateAvailable).toBe(false);
  });

  test("at the minimum and below latest is a normal update", async () => {
    const gate = await loadGate();
    expect(gate).not.toBeNull();
    for (const current of [3, 4]) {
      const result = gate!.evaluateVersionGate(baseRelease, current);
      expect(result.updateRequired, String(current)).toBe(false);
      expect(result.updateAvailable, String(current)).toBe(true);
    }
  });

  test("at latest and above latest offer no update", async () => {
    const gate = await loadGate();
    expect(gate).not.toBeNull();
    for (const current of [5, 6, 99]) {
      const result = gate!.evaluateVersionGate(baseRelease, current);
      expect(result.updateRequired, String(current)).toBe(false);
      expect(result.updateAvailable, String(current)).toBe(false);
    }
  });

  test("an essential release blocks every older build even above the floor", async () => {
    const gate = await loadGate();
    expect(gate).not.toBeNull();
    const essential = { ...baseRelease, essential: true };
    for (const current of [2, 3, 4]) {
      const result = gate!.evaluateVersionGate(essential, current);
      expect(result.updateRequired, String(current)).toBe(true);
      expect(result.updateAvailable, String(current)).toBe(false);
      expect(result.essential).toBe(true);
    }
    const atLatest = gate!.evaluateVersionGate(essential, 5);
    expect(atLatest.updateRequired).toBe(false);
    expect(atLatest.updateAvailable).toBe(false);
  });

  test("the gate copies release truth without inventing values", async () => {
    const gate = await loadGate();
    expect(gate).not.toBeNull();
    expect(gate!.evaluateVersionGate(baseRelease, 4)).toEqual({
      minVersionCode: 3,
      latestVersionCode: 5,
      latestVersionName: "1.2.0",
      essential: false,
      apkUrl: "https://get.ahmedsaleh.pro/dr-pargal-academy-5.apk",
      sha256: "a".repeat(64),
      releaseNotesUrl: "https://academy.ahmedsaleh.pro/releases/1.2.0",
      updateRequired: false,
      updateAvailable: true,
    });
  });

  test("a release without notes returns releaseNotesUrl null", async () => {
    const gate = await loadGate();
    expect(gate).not.toBeNull();
    const result = gate!.evaluateVersionGate(
      { ...baseRelease, releaseNotesUrl: null },
      4,
    );
    expect(result.releaseNotesUrl).toBeNull();
  });
});
