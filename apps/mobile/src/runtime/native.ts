import * as Application from "expo-application";
import Constants from "expo-constants";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import type { Locale } from "@dr-pargal/i18n";
import { runtimeApiBaseUrlFrom } from "../api/base-url";
import { createApiClient, fetchTransport } from "../api/client";
import type { KeyValueStore } from "../runtime/services";
import { resolveDeviceIdentity } from "../session/device";
import { createSessionManager, type SessionSnapshot } from "../session/session";

/** SecureStore adapter (Keystore-backed on Android; never backed up). */
export const kv: KeyValueStore = {
  get: (key) => SecureStore.getItemAsync(key),
  set: (key, value) => SecureStore.setItemAsync(key, value).then(() => undefined),
  remove: (key) => SecureStore.deleteItemAsync(key).then(() => undefined),
};

declare const __DEV__: boolean;

export function runtimeApiBaseUrl(): string {
  const extra = (Constants.expoConfig?.extra as { apiBaseUrl?: string } | undefined)?.apiBaseUrl;
  const configured = process.env.EXPO_PUBLIC_API_BASE_URL ?? extra ?? null;
  return runtimeApiBaseUrlFrom(configured, __DEV__);
}

export function runtimeAppVersion(): { versionName: string; versionCode: number } {
  const versionName =
    Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? "1.0.0";
  const rawCode =
    Application.nativeBuildVersion ??
    String(Constants.expoConfig?.android?.versionCode ?? 1);
  const parsed = Number.parseInt(rawCode, 10);
  return { versionName, versionCode: Number.isFinite(parsed) && parsed > 0 ? parsed : 1 };
}

export async function createRuntime(
  localeGetter: () => Locale,
  onChange?: (snapshot: SessionSnapshot) => void,
) {
  const baseUrl = runtimeApiBaseUrl();
  const api = createApiClient({
    baseUrl,
    transport: fetchTransport,
    idempotencyKey: () => Crypto.randomUUID().replace(/-/g, ""),
  });
  const device = await resolveDeviceIdentity({
    getAndroidId: () => Application.getAndroidId(),
    sha256Hex: (value) =>
      Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, value),
    randomUuid: () => Crypto.randomUUID(),
    kv,
  });
  const app = runtimeAppVersion();
  const session = createSessionManager({
    api,
    kv,
    deviceId: device.deviceId,
    appVersion: app.versionName,
    locale: localeGetter,
    ...(onChange ? { onChange } : {}),
  });
  return {
    api,
    session,
    device,
    appVersion: app.versionName,
    versionCode: app.versionCode,
    kv,
  };
}
