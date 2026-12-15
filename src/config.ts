// Single source of truth for values identifying this deployment (DESIGN.md →
// Config centralization). Imported by app code and by vite.config.ts. No logic.
//
// Static copies that can't import this module live in index.html (title,
// meta tags, icon links) and src/styles.css (player colours, page
// background); test/config-sync.test.ts keeps them equal to these values.
//
// Deliberately absent: the manifest's start_url and scope (literals in
// vite.config.ts, PWA identity) and the served base path (not in the build).

const appName = "Snota Snake";

export const branding = {
  /** App name: `<title>`, apple-mobile-web-app-title, manifest name. */
  appName,
  /** Manifest short_name. */
  shortName: "Snake",
  /** `<meta name="description">` and manifest description. */
  description: "A fast one- or two-player Snake game.",
  /** In-app title text: start-screen heading and home-link label. */
  title: appName,
  /** Where the in-app home link points: the wider site. */
  homeHref: "/",
};

/** Manifest theme_color and `<meta name="theme-color">`. */
export const themeColor = "#101318";

/**
 * Manifest background_color and the page background in styles.css. Same
 * value as the theme colour by design (the theme colour is the background).
 */
export const backgroundColor = themeColor;

/** Player identity colours, red then blue. `color` is the canvas body fill. */
export const playerColors = [
  {
    color: "#e11d48",
    strong: "#e11d48",
    soft: "rgba(225, 29, 72, 0.3)",
    head: "#fecdd3",
    glow: "#f4728b",
    headGlow: "#ffffff",
  },
  {
    color: "#2563eb",
    strong: "#2563eb",
    soft: "rgba(37, 99, 235, 0.3)",
    head: "#bfdbfe",
    glow: "#60a5fa",
    headGlow: "#ffffff",
  },
] as const;

export const foodColor = { fill: "#22c55e", glow: "#86efac" };

/** Icon paths, relative to the app root (files under public/). */
export const icons = {
  /** index.html `<link rel="icon">`. */
  favicon: "icons/icon.svg",
  /** index.html `<link rel="apple-touch-icon">`; iOS home-screen icon. */
  appleTouchIcon: "icons/apple-touch-icon.png",
  /** Manifest icons. */
  manifest: [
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
};

/** Prefix of every localStorage key; storage.ts appends `-best` etc. */
export const storageKeyPrefix = "snota-snake";
