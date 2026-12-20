import { describe, expect, test } from "vitest";
import {
  DEFAULT_PREFS,
  LEGACY_PREFS_KEY,
  PREFS_KEY,
  UPDATE_DISMISSED_KEY,
  loadDismissedVersion,
  loadPrefs,
  parseDismissedVersion,
  parsePrefs,
  saveDismissedVersion,
  savePrefs,
} from "./prefs";
import type { KeyValueStore } from "../runtime/services";

function memoryKv(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    get: async (key) => data.get(key) ?? null,
    set: async (key, value) => {
      data.set(key, value);
    },
    remove: async (key) => {
      data.delete(key);
    },
  };
}

describe("theme preference migration and persistence", () => {
  test("a fresh install defaults to phone language and system appearance", () => {
    expect(DEFAULT_PREFS.theme).toBe("system");
    expect(DEFAULT_PREFS.locale).toBeNull();
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs("not json")).toEqual(DEFAULT_PREFS);
    expect(parsePrefs(JSON.stringify({ locale: null, theme: "system" }))).toEqual({
      locale: null,
      theme: "system",
    });
  });

  test("v1 light and dark choices survive the v2 migration as manual choices", async () => {
    const kv = memoryKv();
    kv.data.set(LEGACY_PREFS_KEY, JSON.stringify({ locale: "en", mode: "dark" }));
    const loaded = await loadPrefs(kv);
    expect(loaded).toEqual({ locale: "en", theme: "dark" });
    expect(JSON.parse(kv.data.get(PREFS_KEY) ?? "null")).toEqual(loaded);
    expect(kv.data.has(LEGACY_PREFS_KEY)).toBe(false);

    const lightKv = memoryKv();
    lightKv.data.set(LEGACY_PREFS_KEY, JSON.stringify({ locale: "ar", mode: "light" }));
    expect(await loadPrefs(lightKv)).toEqual({ locale: "ar", theme: "light" });
  });

  test("manual system/light/dark choices round-trip through v2", async () => {
    const kv = memoryKv();
    for (const theme of ["system", "light", "dark"] as const) {
      await savePrefs(kv, { locale: "ar", theme });
      expect(await loadPrefs(kv)).toEqual({ locale: "ar", theme });
    }
    await savePrefs(kv, { locale: null, theme: "system" });
    expect(await loadPrefs(kv)).toEqual({ locale: null, theme: "system" });
  });

  test("a failed v2 migration write keeps the legacy choice authoritative and leaves v1 intact", async () => {
    const data = new Map<string, string>();
    data.set(LEGACY_PREFS_KEY, JSON.stringify({ locale: "en", mode: "dark" }));
    let writes = 0;
    const kv: KeyValueStore = {
      get: async (key) => data.get(key) ?? null,
      set: async () => {
        writes += 1;
        throw new Error("secure store write failed");
      },
      remove: async (key) => {
        data.delete(key);
      },
    };
    expect(await loadPrefs(kv)).toEqual({ locale: "en", theme: "dark" });
    expect(writes).toBe(1);
    expect(data.has(PREFS_KEY)).toBe(false);
    expect(data.has(LEGACY_PREFS_KEY)).toBe(true);
  });

  test("a failed legacy removal after a successful v2 write keeps the migrated choice", async () => {
    const data = new Map<string, string>();
    data.set(LEGACY_PREFS_KEY, JSON.stringify({ locale: "ar", mode: "light" }));
    const kv: KeyValueStore = {
      get: async (key) => data.get(key) ?? null,
      set: async (key, value) => {
        data.set(key, value);
      },
      remove: async () => {
        throw new Error("secure store delete failed");
      },
    };
    expect(await loadPrefs(kv)).toEqual({ locale: "ar", theme: "light" });
    expect(JSON.parse(data.get(PREFS_KEY) ?? "null")).toEqual({ locale: "ar", theme: "light" });
    expect(data.has(LEGACY_PREFS_KEY)).toBe(true);
  });
});

describe("update sheet dismissal persistence", () => {
  test("only a positive integer version code is a valid dismissal", () => {
    expect(parseDismissedVersion("3")).toBe(3);
    expect(parseDismissedVersion("0")).toBeNull();
    expect(parseDismissedVersion("-1")).toBeNull();
    expect(parseDismissedVersion("3.5")).toBeNull();
    expect(parseDismissedVersion("three")).toBeNull();
    expect(parseDismissedVersion(null)).toBeNull();
  });

  test("dismissal round-trips through the store", async () => {
    const kv = memoryKv();
    expect(await loadDismissedVersion(kv)).toBeNull();
    await saveDismissedVersion(kv, 7);
    expect(kv.data.get(UPDATE_DISMISSED_KEY)).toBe("7");
    expect(await loadDismissedVersion(kv)).toBe(7);
  });
});
