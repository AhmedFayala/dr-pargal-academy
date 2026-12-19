import { describe, expect, test } from "vitest";
import {
  UPDATE_DISMISSED_KEY,
  loadDismissedVersion,
  parseDismissedVersion,
  saveDismissedVersion,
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
