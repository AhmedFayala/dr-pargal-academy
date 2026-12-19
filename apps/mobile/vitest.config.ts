import { defineConfig } from "vitest/config";

/**
 * React Native is the production runtime; component tests run the same component
 * tree through react-native-web, and react-native-svg is replaced by a thin DOM
 * shim. Both substitutions sit at the platform boundary only.
 */
export default defineConfig({
  resolve: {
    alias: [
      { find: /^react-native$/, replacement: "react-native-web" },
      {
        find: /^react-native-svg$/,
        replacement: new URL("./src/test/svg-shim.tsx", import.meta.url).pathname,
      },
    ],
  },
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    environment: "node",
    testTimeout: 15000,
  },
});
