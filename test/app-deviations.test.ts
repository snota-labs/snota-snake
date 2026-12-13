// Deliberate deviations (DESIGN.md → Requirements, and Implementation Plan →
// Conventions → Deliberate deviations). Each test asserts the NEW required
// behaviour and is expected to fail on today's main.ts. Each switches from
// `it.fails` to `it` in the step named in its comment, never earlier or later.
import { afterEach, describe, expect, it } from "vitest";
import { type App, bootApp, disposeApps, INPUT_MODE_KEY } from "./harness";
import {
  FAR,
  onePlayerDiesOnOwnBody,
  redWinsRound,
  startOnePlayer,
} from "./scenarios";

afterEach(() => {
  expect(disposeApps()).toEqual([]);
});

const AHEAD = { x: 6, y: 14 };
const KEYS = [
  ["Enter", "Enter"],
  ["Space", " "],
] as const;

/** Plays two meals straight ahead in single-player, checking nothing breaks. */
function playsTwoMeals(app: App) {
  app.queueFood(AHEAD, { x: 7, y: 14 });
  app.press("1");
  expect(app.screen).toBe("playing");
  app.step();
  expect(app.hud.score).toBe("10");
  app.step();
  expect(app.hud.score).toBe("20");
  expect(app.screen).toBe("playing");
  expect(app.errors).toEqual([]);
}

/** Five cells straight ahead of red's start, (6,14) to (10,14). */
const RED_ROW = [6, 7, 8, 9, 10].map((x) => ({ x, y: 14 }));

/**
 * With RED_ROW queued before a two-player round starts, red eats five times
 * and the shared level reaches 2. Had the round been started twice, the
 * first start would have used up (6,14) and red would eat only four.
 */
function expectRoundStartedOnce(app: App) {
  app.step(5);
  expect(app.hud.level).toBe("2");
}

describe("deviation: storage unavailable or refusing writes", () => {
  // Switches to passing in Step 4 (config.ts and storage.ts).
  it.fails("boots and plays when localStorage is unavailable", () => {
    const app = bootApp({
      storageFailure: { unavailable: true },
      allowErrors: true,
    });
    expect(app.errors).toEqual([]);
    playsTwoMeals(app);
  });

  // Switches to passing in Step 4 (config.ts and storage.ts).
  it.fails("boots and plays when localStorage reads throw", () => {
    const app = bootApp({ storageFailure: { read: true }, allowErrors: true });
    expect(app.errors).toEqual([]);
    playsTwoMeals(app);
  });

  // Switches to passing in Step 4 (config.ts and storage.ts).
  it.fails("keeps playing when the best-score write is refused mid-game", () => {
    const app = bootApp({ storageFailure: { write: true }, allowErrors: true });
    playsTwoMeals(app);
  });

  // Switches to passing in Step 4 (config.ts and storage.ts).
  it.fails("applies a layout choice when storage refuses to store it", () => {
    const app = bootApp({
      keyboardDevice: false,
      storageFailure: { write: true },
      allowErrors: true,
    });
    app.button("Desktop/laptop").click();
    expect(app.errors).toEqual([]);
    expect(app.inputMode).toBe("keyboard");
    expect(app.button("Desktop/laptop").getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(app.storage.has(INPUT_MODE_KEY)).toBe(false);
  });
});

describe("deviation: on-screen turn controls operable from the keyboard", () => {
  for (const [name, key] of KEYS) {
    // Switches to passing in Step 8 (input.ts and thin main.ts).
    it.fails(`${name} on a focused turn control gives exactly one turn during play`, () => {
      // One left turn from heading right reaches (5,12) in two steps; none
      // goes straight on, and two would turn again at (5,13) towards (4,13).
      const app = startOnePlayer({ keyboardDevice: false }, { x: 5, y: 12 });
      app.focus(app.button("Player one turn left"));
      app.press(key);
      app.step(2);
      expect(app.hud.score).toBe("10");
      expect(app.screen).toBe("playing");
    });
  }
});

describe("deviation: screen changes clear focus; Enter/Space do the screen's shortcut until a control is focused", () => {
  for (const [name, key] of KEYS) {
    // Switches to passing in Step 8 (input.ts and thin main.ts).
    it.fails(`${name}: activate focused 1 player, Escape, ${name} resumes the round`, () => {
      const app = bootApp();
      app.queueFood(AHEAD);
      app.focus(app.button("1 player"));
      app.press(key);
      expect(app.screen).toBe("playing");
      expect(app.focused).toBeNull();
      app.step();
      expect(app.hud.score).toBe("10");
      app.press("Escape");
      expect(app.screen).toBe("menu");
      expect(app.focused).toBeNull();
      app.press(key);
      expect(app.screen).toBe("playing");
      expect(app.focused).toBeNull();
      expect(app.hud.score).toBe("10");
    });

    // Switches to passing in Step 8 (input.ts and thin main.ts).
    it.fails(`${name}: tap 1 player (which focuses it), Escape, ${name} resumes the round once`, () => {
      const app = bootApp();
      app.queueFood(AHEAD);
      app.tap(app.button("1 player"));
      expect(app.screen).toBe("playing");
      expect(app.focused).toBeNull();
      app.step();
      expect(app.hud.score).toBe("10");
      app.press("Escape");
      expect(app.screen).toBe("menu");
      expect(app.focused).toBeNull();
      app.press(key);
      expect(app.screen).toBe("playing");
      expect(app.focused).toBeNull();
      // A fresh game (1 player activated as well) would have reset the score.
      expect(app.hud.score).toBe("10");
    });

    // Switches to passing in Step 8 (input.ts and thin main.ts).
    it.fails(`${name}: activate focused 2 player, end the round, ${name} starts the next round keeping the tally`, () => {
      const app = bootApp();
      app.focus(app.button("2 player"));
      app.press(key);
      expect([app.screen, app.mode]).toEqual(["playing", "two"]);
      expect(app.focused).toBeNull();
      redWinsRound(app);
      expect(app.screen).toBe("gameOver");
      expect(app.focused).toBeNull();
      app.queueFood(...RED_ROW);
      app.press(key);
      expect(app.screen).toBe("playing");
      expect(app.focused).toBeNull();
      expect(app.hud.score).toBe("1-0");
      expectRoundStartedOnce(app);
    });

    // Switches to passing in Step 8 (input.ts and thin main.ts).
    it.fails(`${name}: at pause, ${name} on a focused 2 player starts a new two-player game, not a resume`, () => {
      const app = startOnePlayer({}, AHEAD);
      app.step();
      app.press("Escape");
      expect(app.focused).toBeNull();
      app.focus(app.button("2 player"));
      app.queueFood(...RED_ROW);
      app.press(key);
      expect([app.screen, app.mode]).toEqual(["playing", "two"]);
      expect(app.hud.score).toBe("0-0");
      expect(app.focused).toBeNull();
      expectRoundStartedOnce(app);
    });

    // Switches to passing in Step 8 (input.ts and thin main.ts).
    it.fails(`${name}: at game over, ${name} on a focused Menu pauses, and resuming returns to the same result`, () => {
      const app = startOnePlayer({}, AHEAD);
      onePlayerDiesOnOwnBody(app);
      expect(app.screen).toBe("gameOver");
      expect(app.focused).toBeNull();
      app.focus(app.overlayMenu());
      app.press(key);
      expect(app.screen).toBe("menu");
      expect(app.focused).toBeNull();
      app.press(key);
      expect(app.screen).toBe("gameOver");
      expect(app.focused).toBeNull();
      expect(app.overlay).toEqual({
        visible: true,
        title: "High score!",
        score: "Score: 20",
      });
    });

    // Switches to passing in Step 8 (input.ts and thin main.ts).
    it.fails(`${name}: during single-player play in the keyboard layout, ${name} on a focused Menu pauses`, () => {
      const app = startOnePlayer({ keyboardDevice: true }, AHEAD);
      expect(app.focused).toBeNull();
      app.focus(app.menuButton());
      app.press(key);
      expect(app.screen).toBe("menu");
      expect(app.focused).toBeNull();
      app.press(key);
      expect(app.screen).toBe("playing");
      expect(app.focused).toBeNull();
      // The first step after resuming lands within these two frames.
      app.step(2);
      expect(app.hud.score).toBe("10");
    });
  }
});

describe("deviation: a focused control gets Enter/Space, and the key acts once", () => {
  for (const [name, key] of KEYS) {
    // Switches to passing in Step 8 (input.ts and thin main.ts).
    it.fails(`${name} on a focused Next round starts the next round exactly once`, () => {
      const app = bootApp();
      app.queueFood(FAR);
      app.press("2");
      redWinsRound(app);
      app.focus(app.overlayPrimary());
      app.queueFood(...RED_ROW);
      app.press(key);
      expect(app.screen).toBe("playing");
      expect(app.hud.score).toBe("1-0");
      expect(app.focused).toBeNull();
      expectRoundStartedOnce(app);
    });

    // Switches to passing in Step 8 (input.ts and thin main.ts).
    it.fails(`${name} on a focused Try again starts a new round exactly once`, () => {
      const app = startOnePlayer({}, AHEAD);
      onePlayerDiesOnOwnBody(app);
      app.focus(app.overlayPrimary());
      // A second start would use up (6,14) and place the food at (20,0)
      // instead, so the first step would eat nothing.
      app.queueFood(AHEAD, { x: 20, y: 0 });
      app.press(key);
      expect(app.screen).toBe("playing");
      expect(app.focused).toBeNull();
      app.step();
      expect(app.hud.score).toBe("10");
    });

    // Switches to passing in Step 8 (input.ts and thin main.ts).
    it.fails(`${name} on a focused Continue resumes once and clears focus`, () => {
      const app = startOnePlayer({}, AHEAD);
      app.step();
      app.press("Escape");
      app.focus(app.button("Continue"));
      app.press(key);
      expect(app.screen).toBe("playing");
      expect(app.hud.score).toBe("10");
      expect(app.focused).toBeNull();
    });
  }
});

describe("deviation: ?players= is no longer stripped", () => {
  // Switches to passing in Step 8 (input.ts and thin main.ts).
  it.fails("leaves ?players= and the rest of the URL in the address bar", () => {
    const app = bootApp({ search: "?players=2&ref=home#top" });
    expect(app.window.location.href).toBe(
      "https://snotalabs.com/snake/?players=2&ref=home#top",
    );
    expect(app.replaceStateCalls).toEqual([]);
  });
});

describe("deviation: resuming does not advance a step", () => {
  // Switches to passing in Step 8 (input.ts and thin main.ts).
  it.fails("resumes frozen at the paused instant, keeping the part of the step already elapsed", () => {
    // The first step is observed as a meal at (6,14); the second, which
    // eats (7,14), is due 116 ms after it.
    const app = startOnePlayer({}, AHEAD);
    app.queueFood({ x: 7, y: 14 });
    app.frameUntil(() => app.hud.score === "10");
    app.frame(50); // 50 ms into the second step
    app.press("Escape");
    app.frame(5000); // paused
    app.press("Enter");
    app.frame(16); // first frame after resuming: 66 ms of the step remain
    expect(app.hud.score).toBe("10");
    app.frame(70); // the remaining 66 ms have passed; a full fresh step (116 ms) has not
    expect(app.hud.score).toBe("20");
  });
});
