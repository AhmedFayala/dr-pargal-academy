/**
 * Stable device identity. Android's ANDROID_ID is scoped to the app-signing
 * key, the user and the device on Android 8+, so deriving a UUID from it keeps
 * the same device slot across a normal same-key reinstall. It changes after a
 * factory reset, with a different signing key (debug vs release), or on a
 * different device. When ANDROID_ID is unavailable the app falls back to a
 * random UUID persisted in secure storage, which does change on reinstall.
 * No IMEI, serial, advertising id or extra permission is used.
 */
export const DEVICE_NAMESPACE = "drpargal:android-device:v1:";
export const DEVICE_STORE_KEY = "dpa.device.v1";

export type DeviceSource = "android_id" | "fallback";

export type DeviceIdentity = {
  deviceId: string;
  source: DeviceSource;
  stableAcrossReinstall: boolean;
};

export type DeviceKeyValue = {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
};

export type DeviceDeps = {
  getAndroidId(): string;
  sha256Hex(value: string): Promise<string>;
  randomUuid(): string;
  kv: DeviceKeyValue;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Format a SHA-256 hex digest as a version-5-shaped RFC 4122 UUID. */
export function deriveDeviceUuid(hexDigest: string): string {
  const hex = hexDigest.toLowerCase().replace(/[^0-9a-f]/g, "").padEnd(32, "0").slice(0, 32);
  const variant = ((Number.parseInt(hex[16] as string, 16) & 0x3) | 0x8).toString(16);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `5${hex.slice(13, 16)}`,
    `${variant}${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join("-");
}

function parseStored(raw: string | null): DeviceIdentity | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    if (typeof record.deviceId !== "string" || !UUID_RE.test(record.deviceId)) return null;
    const source: DeviceSource =
      record.source === "fallback" ? "fallback" : "android_id";
    return {
      deviceId: record.deviceId,
      source,
      stableAcrossReinstall: source === "android_id",
    };
  } catch {
    return null;
  }
}

export async function resolveDeviceIdentity(deps: DeviceDeps): Promise<DeviceIdentity> {
  const stored = parseStored(await deps.kv.get(DEVICE_STORE_KEY));
  if (stored) return stored;

  let identity: DeviceIdentity;
  try {
    const androidId = deps.getAndroidId();
    if (!androidId || androidId.trim() === "") throw new Error("empty android id");
    const digest = await deps.sha256Hex(`${DEVICE_NAMESPACE}${androidId}`);
    identity = {
      deviceId: deriveDeviceUuid(digest),
      source: "android_id",
      stableAcrossReinstall: true,
    };
  } catch {
    identity = {
      deviceId: deps.randomUuid(),
      source: "fallback",
      stableAcrossReinstall: false,
    };
  }
  await deps.kv.set(DEVICE_STORE_KEY, JSON.stringify(identity));
  return identity;
}
