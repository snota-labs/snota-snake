// Upright prompt: a phone held sideways covers the game (styles.css), so play
// pauses and input is ignored until it is upright again.
import { afterEach, describe, expect, it } from "vitest";
import { uprightPromptQuery } from "../src/input";
import { bootApp, disposeApps } from "./harness";
import { redWinsRound, startOnePlayer, startTwoPlayer } from "./scenarios";

afterEach(() => {
  expect(disposeApps()).toEqual([]);
});

describe("phone turned sideways", () => {
  it("pauses play, and stays paused once upright", () => {
    const app = startOnePlayer();
    app.setMedia(uprightPromptQuery, true);
    expect(app.screen).toBe("menu");
    app.setMedia(uprightPromptQuery, false);
    app.step(3);
    expect(app.screen).toBe("menu");
    app.button("Continue").click();
    expect(app.screen).toBe("playing");
  });

  it("pauses two-player play too", () => {
    const app = startTwoPlayer();
    app.setMedia(uprightPromptQuery, true);
    expect(app.screen).toBe("menu");
  });

  it("ignores input while sideways", () => {
    const app = bootApp({ media: { [uprightPromptQuery]: true } });
    app.press("1");
    app.button("2 player").click();
    expect(app.screen).toBe("start");
    app.setMedia(uprightPromptQuery, false);
    app.press("1");
    expect(app.screen).toBe("playing");
  });

  it("leaves the start screen alone", () => {
    const app = bootApp();
    app.setMedia(uprightPromptQuery, true);
    app.setMedia(uprightPromptQuery, false);
    expect(app.screen).toBe("start");
  });

  it("keeps the game-over result", () => {
    const app = startTwoPlayer();
    redWinsRound(app);
    app.setMedia(uprightPromptQuery, true);
    app.setMedia(uprightPromptQuery, false);
    expect(app.screen).toBe("gameOver");
  });

  it("makes the covered game inert, and only while covered", () => {
    const app = bootApp();
    const inert = () =>
      [...app.shell.children].map((child) => child.hasAttribute("inert"));
    app.setMedia(uprightPromptQuery, true);
    expect(app.$(".upright-prompt").hasAttribute("inert")).toBe(false);
    expect(inert().filter(Boolean)).toHaveLength(app.shell.children.length - 1);
    app.setMedia(uprightPromptQuery, false);
    expect(inert().some(Boolean)).toBe(false);
  });

  it("is inert from boot when already sideways", () => {
    const app = bootApp({ media: { [uprightPromptQuery]: true } });
    expect(app.$(".home-link").hasAttribute("inert")).toBe(true);
  });
});
