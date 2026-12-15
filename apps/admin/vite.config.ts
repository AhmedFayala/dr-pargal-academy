import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/**
 * Admin SPA build (ADR-0024 §8). The dev server proxies `/v1` to the API on its
 * loopback port so the SPA talks to one origin in development and in staging;
 * the refresh cookie is therefore same-origin in both.
 */
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    strictPort: true,
    proxy: {
      "/v1": {
        target: "http://127.0.0.1:3000",
        changeOrigin: false,
      },
    },
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2022",
    sourcemap: false,
    cssCodeSplit: false,
    reportCompressedSize: true,
  },
});
