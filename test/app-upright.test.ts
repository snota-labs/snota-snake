// Upright prompt: a phone held sideways covers the game (styles.css), so play
// pauses and input is ignored until it is upright again.
import { afterEach, describe, expect, it } from "vitest";
import { uprightPromptQuery } from "../src/input";
import { bootApp, disposeApps } from "./harness";
import { startOnePlayer, startTwoPlayer } from "./scenarios";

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
});
