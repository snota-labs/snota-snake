// Characterization: booting, persistence, input-presentation detection and
// override, the iOS install note and the URL.
import { afterEach, describe, expect, it } from "vitest";
import {
  BEST_KEY,
  bootApp,
  disposeApps,
  INPUT_MODE_KEY,
  KEYBOARD_QUERY,
  normalizeMarkup,
  STANDALONE_QUERY,
  UA,
} from "./harness";
import { startOnePlayer, startTwoPlayer } from "./scenarios";

afterEach(() => {
  expect(disposeApps()).toEqual([]);
});

describe("boot", () => {
  it("booted markup matches the snapshot", () => {
    const app = bootApp();
    expect(normalizeMarkup(app.$("#app"))).toMatchSnapshot();
  });

  it("boots to the start screen in single-player mode with the overlay hidden", () => {
    const app = bootApp();
    expect(app.screen).toBe("start");
    expect(app.mode).toBe("one");
    expect(app.overlay.visible).toBe(false);
    expect(app.button("Continue").hidden).toBe(true);
  });

  it("boots with an empty HUD: Score 0, Level 1, Best 0, and P2 on the top panel", () => {
    const app = bootApp();
    expect(app.hud).toEqual({
      scoreLabel: "Score",
      score: "0",
      level: "1",
      best: "0",
    });
    expect(app.topHud).toEqual({
      scoreLabel: "P2",
      score: "0",
      level: "1",
      best: "0",
    });
  });

  it("boots with every turn control disabled", () => {
    const app = bootApp();
    for (const button of app.document.querySelectorAll<HTMLButtonElement>(
      ".turn-button",
    )) {
      expect(button.disabled).toBe(true);
    }
  });

  it("home link points at the site root and is labelled with the app name", () => {
    const app = bootApp();
    const link = app.$<HTMLAnchorElement>(".home-link");
    expect(link.getAttribute("href")).toBe("/");
    expect(link.textContent).toBe("Snota Snake");
  });

  it("writes nothing to localStorage at boot", () => {
    const app = bootApp();
    expect([...app.storage.keys()]).toEqual([]);
  });
});

describe("best score persistence", () => {
  it("shows the stored best score in both panels at boot", () => {
    const app = bootApp({ storage: { [BEST_KEY]: "40" } });
    expect(app.hud.best).toBe("40");
    expect(app.topHud.best).toBe("40");
  });

  it("stores a new single-player best as a decimal string as soon as it is beaten", () => {
    const app = startOnePlayer(
      { storage: { [BEST_KEY]: "0" } },
      { x: 6, y: 14 },
    );
    app.step();
    expect(app.storage.get(BEST_KEY)).toBe("10");
    expect(app.hud.best).toBe("10");
  });

  it("does not store a single-player score that only equals or trails the best", () => {
    const app = startOnePlayer(
      { storage: { [BEST_KEY]: "10" } },
      { x: 6, y: 14 },
    );
    app.step();
    expect(app.hud.score).toBe("10");
    expect(app.storage.get(BEST_KEY)).toBe("10");
  });

  it("a stored best survives into the next session", () => {
    const first = startOnePlayer({}, { x: 6, y: 14 });
    first.step();
    const second = bootApp({ storage: Object.fromEntries(first.storage) });
    expect(second.hud.best).toBe("10");
  });

  it("two-player play never writes the best score, however much is eaten", () => {
    const app = startTwoPlayer({}, { x: 6, y: 14 });
    app.queueFood({ x: 13, y: 6 });
    app.step(2);
    expect(app.storage.has(BEST_KEY)).toBe(false);
  });

  it("two-player play leaves an existing best score untouched", () => {
    const app = startTwoPlayer(
      { storage: { [BEST_KEY]: "5" } },
      { x: 6, y: 14 },
    );
    app.step();
    expect(app.storage.get(BEST_KEY)).toBe("5");
    expect(app.hud.best).toBe("5");
  });

  it("a non-numeric stored best shows as NaN and is never overwritten", () => {
    const app = startOnePlayer(
      { storage: { [BEST_KEY]: "abc" } },
      { x: 6, y: 14 },
    );
    expect(app.hud.best).toBe("NaN");
    app.step();
    expect(app.hud.score).toBe("10");
    expect(app.storage.get(BEST_KEY)).toBe("abc");
  });
});

describe("input presentation", () => {
  it("detects the keyboard layout on a hover-capable fine pointer", () => {
    const app = bootApp({ keyboardDevice: true });
    expect(app.inputMode).toBe("keyboard");
    expect(app.button("Desktop/laptop").getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(app.button("Phone/tablet").getAttribute("aria-pressed")).toBe(
      "false",
    );
  });

  it("detects the on-screen-control layout otherwise", () => {
    const app = bootApp({ keyboardDevice: false });
    expect(app.inputMode).toBe("touch");
    expect(app.button("Phone/tablet").getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(app.button("Desktop/laptop").getAttribute("aria-pressed")).toBe(
      "false",
    );
  });

  it("without an override, follows the device changing mid-session", () => {
    const app = bootApp({ keyboardDevice: false });
    app.setMedia(KEYBOARD_QUERY, true);
    expect(app.inputMode).toBe("keyboard");
    expect(app.button("Desktop/laptop").getAttribute("aria-pressed")).toBe(
      "true",
    );
    app.setMedia(KEYBOARD_QUERY, false);
    expect(app.inputMode).toBe("touch");
  });

  it("choosing a layout overrides detection and stores the choice", () => {
    const app = bootApp({ keyboardDevice: false });
    app.button("Desktop/laptop").click();
    expect(app.inputMode).toBe("keyboard");
    expect(app.button("Desktop/laptop").getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(app.storage.get(INPUT_MODE_KEY)).toBe("keyboard");
    app.button("Phone/tablet").click();
    expect(app.inputMode).toBe("touch");
    expect(app.storage.get(INPUT_MODE_KEY)).toBe("touch");
  });

  it("an override ignores the device changing mid-session", () => {
    const app = bootApp({ keyboardDevice: false });
    app.button("Phone/tablet").click();
    app.setMedia(KEYBOARD_QUERY, true);
    expect(app.inputMode).toBe("touch");
  });

  it("a stored override applies at boot, against detection", () => {
    expect(
      bootApp({ keyboardDevice: true, storage: { [INPUT_MODE_KEY]: "touch" } })
        .inputMode,
    ).toBe("touch");
    expect(
      bootApp({
        keyboardDevice: false,
        storage: { [INPUT_MODE_KEY]: "keyboard" },
      }).inputMode,
    ).toBe("keyboard");
  });

  it("a stored override is honoured over later device changes", () => {
    const app = bootApp({
      keyboardDevice: false,
      storage: { [INPUT_MODE_KEY]: "keyboard" },
    });
    app.setMedia(KEYBOARD_QUERY, false);
    expect(app.inputMode).toBe("keyboard");
  });

  it("an unrecognised stored override is ignored in favour of detection", () => {
    const app = bootApp({
      keyboardDevice: true,
      storage: { [INPUT_MODE_KEY]: "mouse" },
    });
    expect(app.inputMode).toBe("keyboard");
    app.setMedia(KEYBOARD_QUERY, false);
    expect(app.inputMode).toBe("touch");
  });

  it("the layout can be switched from the pause screen without leaving it", () => {
    const app = startOnePlayer({ keyboardDevice: false });
    app.press("Escape");
    app.button("Desktop/laptop").click();
    expect(app.inputMode).toBe("keyboard");
    expect(app.screen).toBe("menu");
  });
});

describe("iOS install note", () => {
  const noteHidden = (options: Parameters<typeof bootApp>[0]) =>
    bootApp(options).$(".ios-install-note").hidden;

  it("is shown in iPhone Safari", () => {
    expect(
      noteHidden({
        navigator: {
          userAgent: UA.iPhone,
          platform: "iPhone",
          maxTouchPoints: 5,
        },
      }),
    ).toBe(false);
  });

  it("is shown in iPad Safari with an iPad user agent", () => {
    expect(
      noteHidden({
        navigator: { userAgent: UA.iPad, platform: "iPad", maxTouchPoints: 5 },
      }),
    ).toBe(false);
  });

  it("is shown on an iPad reporting a desktop Mac (MacIntel with touch points)", () => {
    expect(
      noteHidden({
        navigator: {
          userAgent: UA.macSafari,
          platform: "MacIntel",
          maxTouchPoints: 5,
        },
      }),
    ).toBe(false);
  });

  it("is hidden on a real Mac (MacIntel without touch points)", () => {
    expect(
      noteHidden({
        navigator: {
          userAgent: UA.macSafari,
          platform: "MacIntel",
          maxTouchPoints: 0,
        },
      }),
    ).toBe(true);
  });

  it("is hidden on Android and desktop", () => {
    expect(
      noteHidden({
        navigator: {
          userAgent: UA.android,
          platform: "Linux armv8l",
          maxTouchPoints: 5,
        },
      }),
    ).toBe(true);
    expect(noteHidden({})).toBe(true);
  });

  it("is hidden when running installed, per navigator.standalone", () => {
    expect(
      noteHidden({
        navigator: {
          userAgent: UA.iPhone,
          platform: "iPhone",
          maxTouchPoints: 5,
          standalone: true,
        },
      }),
    ).toBe(true);
  });

  it("is hidden when running installed, per the standalone display mode", () => {
    expect(
      noteHidden({
        navigator: {
          userAgent: UA.iPhone,
          platform: "iPhone",
          maxTouchPoints: 5,
        },
        media: { [STANDALONE_QUERY]: true },
      }),
    ).toBe(true);
  });

  it("sits on the shared start/pause screen", () => {
    const app = bootApp({ navigator: { userAgent: UA.iPhone } });
    expect(app.$(".ios-install-note").closest(".start-screen")).not.toBeNull();
  });
});

describe("URL", () => {
  it("a ?players= parameter does not select a mode", () => {
    const app = bootApp({ search: "?players=2" });
    expect(app.screen).toBe("start");
    expect(app.mode).toBe("one");
  });

  it("leaves a URL without ?players= alone", () => {
    const app = bootApp({ search: "?ref=home#top" });
    expect(app.replaceStateCalls).toEqual([]);
    expect(app.window.location.href).toBe(
      "https://snotalabs.com/snake/?ref=home#top",
    );
  });
});
