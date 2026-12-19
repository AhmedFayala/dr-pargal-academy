import { createContext, useContext } from "react";
import type { Locale } from "@dr-pargal/i18n";
import type { ApiClient } from "../api/client";
import type { DeviceIdentity } from "../session/device";
import type { SessionManager } from "../session/session";

export type KeyValueStore = {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
};

export type AppServices = {
  api: ApiClient;
  session: SessionManager;
  device: DeviceIdentity;
  appVersion: string;
  versionCode: number;
  kv: KeyValueStore;
  locale: () => Locale;
  notifySessionExpired: () => void;
  notifySessionReconnect: () => void;
};

const ServicesContext = createContext<AppServices | null>(null);

export const ServicesProvider = ServicesContext.Provider;

export function useServices(): AppServices {
  const value = useContext(ServicesContext);
  if (value === null) throw new Error("ServicesProvider is missing");
  return value;
}

export function pickLocalized(text: { ar: string; en: string }, locale: Locale): string {
  return text[locale];
}
