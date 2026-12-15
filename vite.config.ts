import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { backgroundColor, branding, icons, themeColor } from "./src/config";

export default defineConfig({
  // Relative base: the same build works at any URL prefix (prod /snake/,
  // preview, bare docker run). The app only ever runs at its root document.
  base: "./",
  plugins: [
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: [icons.favicon, icons.appleTouchIcon],
      manifest: {
        name: branding.appName,
        short_name: branding.shortName,
        description: branding.description,
        // PWA identity (DESIGN.md → Constraints → PWA identity): installed
        // identity derives from start_url resolved against the manifest's
        // URL. Changing these orphans existing installs, so they stay
        // literals here rather than in config.ts.
        start_url: ".",
        scope: ".",
        display: "standalone",
        // Best effort: Android installs honour it, iOS ignores it, so the
        // upright prompt (uprightPromptQuery) covers the rest.
        orientation: "portrait",
        background_color: backgroundColor,
        theme_color: themeColor,
        categories: ["games"],
        icons: icons.manifest,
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
