/// <reference types="vite/client" />
// Config sync: index.html and styles.css can't import src/config.ts, so they
// hold static copies of some of its values. These must equal config.ts.
// The #111827 stops in styles.css gradients and color-mix() are design
// colours, not the theme colour, and are deliberately not synced. Likewise
// the #101318 stops in the body/.app gradients and the score-tile
// background: design colours that happen to equal the page background.
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import indexHtml from "../index.html?raw";
import {
  backgroundColor,
  branding,
  icons,
  playerColors,
  themeColor,
} from "../src/config";
import { uprightPromptQuery } from "../src/input";
import stylesCss from "../src/styles.css?raw";

const head = new JSDOM(indexHtml).window.document.head;

function meta(name: string): string | null | undefined {
  return head.querySelector(`meta[name="${name}"]`)?.getAttribute("content");
}

/** The href of `<link rel=...>`, minus index.html's `%BASE_URL%` prefix. */
function linkPath(rel: string): string | undefined {
  const href = head.querySelector(`link[rel="${rel}"]`)?.getAttribute("href");
  expect(href).toMatch(/^%BASE_URL%/);
  return href?.replace(/^%BASE_URL%/, "");
}

/** Declarations of the `:root` rule, by property name. */
function rootDeclarations(): Map<string, string> {
  const body = /(?:^|\n):root\s*\{([^}]*)\}/.exec(stylesCss)?.[1];
  expect(body).toBeDefined();
  const declarations = new Map<string, string>();
  for (const declaration of (body ?? "").split(";")) {
    const colon = declaration.indexOf(":");
    if (colon < 0) continue;
    declarations.set(
      declaration.slice(0, colon).trim(),
      declaration
        .slice(colon + 1)
        .trim()
        .replace(/\s+/g, " "),
    );
  }
  return declarations;
}

describe("index.html matches config.ts", () => {
  it("<title> is the app name", () => {
    expect(head.querySelector("title")?.textContent).toBe(branding.appName);
  });

  it("apple-mobile-web-app-title is the app name", () => {
    expect(meta("apple-mobile-web-app-title")).toBe(branding.appName);
  });

  it("description", () => {
    expect(meta("description")).toBe(branding.description);
  });

  // Deliberate deviation: the two theme colours, which had drifted apart
  // (#111827 here, #101318 in the manifest), collapse to one.
  it("theme-color is the theme colour", () => {
    expect(meta("theme-color")).toBe(themeColor);
  });

  it("icon links point at the configured icon paths", () => {
    expect(linkPath("icon")).toBe(icons.favicon);
    expect(linkPath("apple-touch-icon")).toBe(icons.appleTouchIcon);
  });
});

describe("styles.css matches config.ts", () => {
  const root = rootDeclarations();
  const [red, blue] = playerColors;

  it("player colour variables", () => {
    expect(root.get("--red-player")).toBe(red.color);
    expect(root.get("--blue-player")).toBe(blue.color);
  });

  it("player colour -strong variants", () => {
    expect(root.get("--red-player-strong")).toBe(red.strong);
    expect(root.get("--blue-player-strong")).toBe(blue.strong);
  });

  it("player colour rgba() copies", () => {
    expect(root.get("--red-player-soft")).toBe(red.soft);
    expect(root.get("--blue-player-soft")).toBe(blue.soft);
  });

  it("each rgba() copy is its player colour, translucent", () => {
    for (const player of playerColors) {
      const [r, g, b] = [1, 3, 5].map((i) =>
        Number.parseInt(player.color.slice(i, i + 2), 16),
      );
      expect(player.soft).toMatch(
        new RegExp(`^rgba\\(${r}, ${g}, ${b}, 0?\\.\\d+\\)$`),
      );
    }
  });

  it("page background is the background colour", () => {
    expect(root.get("background")).toBe(backgroundColor);
  });
});

describe("styles.css upright prompt matches src", () => {
  it("is shown by the same media query as uprightPromptQuery", () => {
    expect(stylesCss).toContain(`@media ${uprightPromptQuery} {`);
  });

  it("covers the game in the page background colour", () => {
    const block = stylesCss.slice(
      stylesCss.indexOf(`@media ${uprightPromptQuery}`),
    );
    expect(/background: (#[0-9a-f]{6});/.exec(block)?.[1]).toBe(
      backgroundColor,
    );
  });
});
