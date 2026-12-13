import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  // Relative base: the same build works at any URL prefix (prod /snake/,
  // preview, bare docker run). The app only ever runs at its root document.
  base: "./",
  plugins: [
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/icon.svg", "icons/apple-touch-icon.png"],
      manifest: {
        name: "Snota Snake",
        short_name: "Snake",
        description: "A fast one- or two-player Snake game.",
        start_url: ".",
        scope: ".",
        display: "standalone",
        orientation: "any",
        background_color: "#101318",
        theme_color: "#101318",
        categories: ["games"],
        icons: [
          {
            src: "icons/pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "icons/pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "icons/maskable-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        // No navigation fallback (the plugin defaults it to index.html):
        // only the root document is served from cache, never an unknown path.
        navigateFallback: null,
        // Match the precached root document whatever the query string, so
        // ?players=2 loads offline.
        ignoreURLParametersMatching: [/.*/],
      },
    }),
  ],
});
