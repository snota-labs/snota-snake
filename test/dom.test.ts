// dom.ts unit tests: only what the black-box suite reaches awkwardly
// (DESIGN.md → Implementation Plan → Testing approach). The booted app's
// screens, HUD and overlay text are covered by the app-*.test.ts suites.
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { branding } from "../src/config";
import { mountDom } from "../src/dom";
import {
  type GameState,
  initialState,
  type Mode,
  startGame,
} from "../src/game-logic";

function required<T>(value: T | null): T {
  if (value === null) throw new Error("element missing");
  return value;
}

function mount() {
  const { window } = new JSDOM('<!doctype html><div id="app"></div>');
  const root = required(window.document.querySelector<HTMLElement>("#app"));
  return { window, root, dom: mountDom(root) };
}

const random = () => 0.5;

function playing(mode: Mode): GameState {
  return startGame(initialState(random), mode, 0, random);
}

/** Every element under `root`, in document order. */
function elements(root: HTMLElement) {
  return [...root.querySelectorAll("*")];
}

describe("dom.ts", () => {
  it("takes the home link and title text from config.ts", () => {
    const { root } = mount();
    const link = required(root.querySelector<HTMLAnchorElement>(".home-link"));
    expect(link.getAttribute("href")).toBe(branding.homeHref);
    expect(link.textContent).toBe(branding.title);
    expect(required(root.querySelector("h1")).textContent).toBe(branding.title);
  });

  it("only toggles existing nodes: no update replaces or adds an element", () => {
    const { root, dom } = mount();
    const before = elements(root);
    const twoPlayer = playing("two");

    dom.updateHud(twoPlayer, 40);
    dom.showResult({
      ...twoPlayer,
      screen: "gameOver",
      result: { mode: "two", winner: 1 },
      matchWins: [0, 1],
    });
    dom.setOverlayVisible(false);
    dom.showInputMode("keyboard");
    dom.setIosInstallNoteVisible(false);
    dom.showResult({
      ...playing("one"),
      screen: "gameOver",
      result: { mode: "one", score: 30, beatBest: false },
    });

    const after = elements(root);
    expect(after).toHaveLength(before.length);
    after.forEach((element, index) => {
      expect(element).toBe(before[index]);
    });
  });

  it("sets data-input-mode on the root's own document", () => {
    const { window, dom } = mount();
    dom.showInputMode("touch");
    expect(window.document.documentElement.dataset.inputMode).toBe("touch");
    expect(
      dom.inputModeButtons.map((button) => [
        button.dataset.inputChoice,
        button.getAttribute("aria-pressed"),
      ]),
    ).toEqual([
      ["touch", "true"],
      ["keyboard", "false"],
    ]);
  });

  it("clears focus on a screen change, and only then", () => {
    const { window, dom } = mount();
    const start = initialState(random);
    dom.updateHud(start, 0);
    const [layoutButton] = dom.inputModeButtons;
    layoutButton.focus();
    dom.updateHud(start, 10);
    expect(window.document.activeElement).toBe(layoutButton);
    dom.updateHud(playing("one"), 10);
    expect(window.document.activeElement).toBe(window.document.body);
  });
});
