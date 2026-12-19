import type { ConfigContext, ExpoConfig } from "expo/config";
import { dashboardTokens } from "@dr-pargal/design-tokens";
import appJson from "./app.json";

/**
 * Native splash and adaptive-icon colours come from the same dashboard token
 * package the app renders with; no colour value is written here.
 */
export default function config({ config }: ConfigContext): ExpoConfig {
  return {
    ...appJson.expo,
    ...config,
    android: {
      ...appJson.expo.android,
      ...config.android,
      adaptiveIcon: {
        backgroundColor: dashboardTokens.light.bg,
        foregroundImage: "./assets/adaptive-icon.png",
        monochromeImage: "./assets/adaptive-icon.png",
      },
    },
    plugins: [
      [
        "expo-splash-screen",
        {
          backgroundColor: dashboardTokens.dark.bg,
          image: "./assets/splash-icon.png",
          imageWidth: 120,
        },
      ],
      "expo-secure-store",
    ],
    extra: {
      apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://10.0.2.2:18080",
    },
  } as ExpoConfig;
}
