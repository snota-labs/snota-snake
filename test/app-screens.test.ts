// Characterization: screen flow (start, playing, pause, game over), the HUD
// per mode and layout, and the keyboard operability of non-playing screens.
// Where CSS decides visibility, these assert the state attributes it selects
// on: data-screen, data-mode and data-input-mode.
import { afterEach, describe, expect, it } from "vitest";
import { BEST_KEY, bootApp, disposeApps } from "./harness";
import {
  blueWinsRound,
  onePlayerDiesOnOwnBody,
  redWinsRound,
  startOnePlayer,
  startTwoPlayer,
} from "./scenarios";

afterEach(() => {
  expect(disposeApps()).toEqual([]);
});

const AHEAD = { x: 6, y: 14 };

describe("start screen", () => {
  it("clicking 1 player starts a single-player round", () => {
    const app = bootApp();
    app.button("1 player").click();
    expect([app.screen, app.mode]).toEqual(["playing", "one"]);
    expect(app.overlay.visible).toBe(false);
  });

  it("clicking 2 player starts a two-player round", () => {
    const app = bootApp();
    app.button("2 player").click();
    expect([app.screen, app.mode]).toEqual(["playing", "two"]);
  });

  it("tapping a mode button starts that mode once", () => {
    const app = bootApp();
    app.tap(app.button("2 player"));
    expect([app.screen, app.mode]).toEqual(["playing", "two"]);
  });

  it.each(["Enter", " "])(
    "%j on a focused mode button starts that mode",
    (key) => {
      const one = bootApp();
      one.focus(one.button("1 player"));
      one.press(key);
      expect([one.screen, one.mode]).toEqual(["playing", "one"]);

      const two = bootApp();
      two.focus(two.button("2 player"));
      two.press(key);
      expect([two.screen, two.mode]).toEqual(["playing", "two"]);
    },
  );

  it.each(["Enter", " "])(
    "%j on a focused layout button switches the layout",
    (key) => {
      const app = bootApp({ keyboardDevice: false });
      app.focus(app.button("Desktop/laptop"));
      app.press(key);
      expect(app.inputMode).toBe("keyboard");
      expect(app.screen).toBe("start");
    },
  );

  it("Continue is offered only while a game is paused", () => {
    const app = bootApp();
    expect(app.button("Continue").hidden).toBe(true);
    app.press("1");
    expect(app.button("Continue").hidden).toBe(true);
    app.press("Escape");
    expect(app.button("Continue").hidden).toBe(false);
    app.button("Continue").click();
    expect(app.button("Continue").hidden).toBe(true);
  });

  it("Escape on the start screen does nothing", () => {
    const app = bootApp();
    app.press("Escape");
    expect(app.screen).toBe("start");
    expect(app.button("Continue").hidden).toBe(true);
  });
});

describe("HUD", () => {
  it("single-player: Score, Level and Best, labelled as such, in both layouts", () => {
    for (const keyboardDevice of [false, true]) {
      const app = startOnePlayer(
        { keyboardDevice, storage: { [BEST_KEY]: "70" } },
        AHEAD,
      );
      app.step();
      expect(app.mode).toBe("one");
      expect(app.hud).toEqual({
        scoreLabel: "Score",
        score: "10",
        level: "1",
        best: "70",
      });
      const labels = [
        ...app
          .$(".player-panel-bottom .scores")
          .querySelectorAll(".score-label"),
      ].map((label) => label.textContent);
      expect(labels).toEqual(["Score", "Level", "Best"]);
    }
  });

  it("two-player: each panel shows the tally labelled Score from its own player's side, and the shared level", () => {
    const app = startTwoPlayer();
    redWinsRound(app);
    app.press("Enter");
    redWinsRound(app);
    app.press("Enter");
    blueWinsRound(app);
    expect(app.hud).toMatchObject({
      scoreLabel: "Score",
      score: "2-1",
      level: "1",
    });
    expect(app.topHud).toMatchObject({
      scoreLabel: "Score",
      score: "1-2",
      level: "1",
    });
  });

  it("two-player: the best tile's visibility is decided by data-mode=two (CSS hides it)", () => {
    const app = startTwoPlayer({ storage: { [BEST_KEY]: "70" } });
    expect(app.mode).toBe("two");
    expect(app.$(".player-panel-bottom .best-tile")).toBeTruthy();
  });

  it("returning to single-player restores the P2 label on the unused top panel", () => {
    const app = startTwoPlayer();
    app.press("Escape");
    app.press("1");
    expect(app.topHud.scoreLabel).toBe("P2");
    expect(app.hud.score).toBe("0");
  });

  it.each([
    ["on-screen-control", false, "touch"],
    ["keyboard", true, "keyboard"],
  ])(
    "%s layout: the shell exposes mode, screen and layout for the CSS",
    (_name, keyboardDevice, inputMode) => {
      const app = startTwoPlayer({ keyboardDevice });
      expect(app.inputMode).toBe(inputMode);
      expect(app.shell.dataset).toMatchObject({
        mode: "two",
        screen: "playing",
      });
      app.press("Escape");
      expect(app.shell.dataset).toMatchObject({ mode: "two", screen: "menu" });
    },
  );
});

describe("pause", () => {
  it("the Menu control pauses single-player play", () => {
    const app = startOnePlayer({}, AHEAD);
    app.menuButton().click();
    expect(app.screen).toBe("menu");
  });

  it("two-player keyboard layout: the Menu control shown there (player one's panel) pauses", () => {
    // In this layout CSS hides player two's panel, so player one's Menu is
    // the visible one.
    const app = startTwoPlayer({ keyboardDevice: true });
    expect(app.inputMode).toBe("keyboard");
    app.menuButton(1).click();
    expect(app.screen).toBe("menu");
  });

  it("Escape pauses play, in both modes", () => {
    const one = startOnePlayer();
    one.press("Escape");
    expect(one.screen).toBe("menu");
    const two = startTwoPlayer();
    two.press("Escape");
    expect(two.screen).toBe("menu");
  });

  it("nothing moves while paused", () => {
    const app = startOnePlayer({}, AHEAD);
    app.press("Escape");
    app.step(5);
    expect(app.hud.score).toBe("0");
  });

  it("Continue resumes the paused round where it left off", () => {
    const app = startOnePlayer({}, AHEAD);
    app.queueFood({ x: 7, y: 14 });
    app.step();
    app.press("Escape");
    app.button("Continue").click();
    expect(app.screen).toBe("playing");
    expect(app.hud.score).toBe("10");
    // The next step lands within these two frames however resume timing is
    // implemented; it eats (7,14) and the one after (if any) eats nothing.
    app.step(2);
    expect(app.hud.score).toBe("20");
  });

  it.each(["Enter", " "])("%j on the pause screen resumes", (key) => {
    const app = startOnePlayer({}, AHEAD);
    app.step();
    app.press("Escape");
    app.press(key);
    expect(app.screen).toBe("playing");
    expect(app.hud.score).toBe("10");
  });

  it.each(["Enter", " "])("%j on a focused Continue resumes", (key) => {
    const app = startOnePlayer({}, AHEAD);
    app.step();
    app.press("Escape");
    app.focus(app.button("Continue"));
    app.press(key);
    expect(app.screen).toBe("playing");
    expect(app.hud.score).toBe("10");
  });

  it("from pause, 1 player starts a fresh single-player game, discarding the paused round", () => {
    const app = startOnePlayer({}, AHEAD);
    app.step();
    app.press("Escape");
    app.button("1 player").click();
    expect(app.screen).toBe("playing");
    expect(app.hud.score).toBe("0");
  });

  it("from pause, the 1 and 2 keys start fresh games too", () => {
    const app = startOnePlayer({}, AHEAD);
    app.step();
    app.press("Escape");
    app.press("2");
    expect([app.screen, app.mode]).toEqual(["playing", "two"]);
    app.press("Escape");
    app.press("1");
    expect([app.screen, app.mode, app.hud.score]).toEqual([
      "playing",
      "one",
      "0",
    ]);
  });

  it("from pause in two-player, 2 player discards the match tally", () => {
    const app = startTwoPlayer();
    redWinsRound(app);
    app.press("Enter");
    app.press("Escape");
    app.button("2 player").click();
    expect(app.hud.score).toBe("0-0");
  });

  it("pause shows the shared start/pause screen", () => {
    const app = startOnePlayer();
    app.press("Escape");
    expect(app.screen).toBe("menu");
    expect(app.button("1 player")).toBeTruthy();
    expect(app.button("Phone/tablet")).toBeTruthy();
  });
});

describe("game over", () => {
  it("single-player: shows the result with Try again and Menu for player one", () => {
    const app = startOnePlayer({}, AHEAD);
    onePlayerDiesOnOwnBody(app);
    expect(app.screen).toBe("gameOver");
    expect(app.overlay.visible).toBe(true);
    expect(app.overlayPrimary(1).textContent).toBe("Try again");
    expect(app.overlayMenu(1).textContent).toBe("Menu");
  });

  it("two-player: both players' action sets read Next round and Menu", () => {
    const app = startTwoPlayer();
    redWinsRound(app);
    expect(app.overlayPrimary(1).textContent).toBe("Next round");
    expect(app.overlayPrimary(2).textContent).toBe("Next round");
    expect(app.overlayMenu(2).textContent).toBe("Menu");
  });

  it("the overlay labels its action sets by player", () => {
    const app = bootApp();
    expect(app.$(".overlay-actions-bottom").getAttribute("aria-label")).toBe(
      "Player one round actions",
    );
    expect(app.$(".overlay-actions-top").getAttribute("aria-label")).toBe(
      "Player two round actions",
    );
  });

  it("returning to single-player after two-player relabels the action Try again", () => {
    const app = startTwoPlayer();
    redWinsRound(app);
    app.press("Escape");
    app.queueFood(AHEAD);
    app.press("1");
    onePlayerDiesOnOwnBody(app);
    expect(app.overlayPrimary(1).textContent).toBe("Try again");
  });

  it.each([1, 2] as const)(
    "two-player: player %i's Next round starts the next round",
    (player) => {
      const app = startTwoPlayer();
      redWinsRound(app);
      app.overlayPrimary(player).click();
      expect(app.screen).toBe("playing");
      expect(app.overlay.visible).toBe(false);
      expect(app.hud.score).toBe("1-0");
    },
  );

  it.each(["Enter", " "])("%j at game over starts the next round", (key) => {
    const app = startTwoPlayer();
    redWinsRound(app);
    app.press(key);
    expect(app.screen).toBe("playing");
    expect(app.overlay.visible).toBe(false);
    expect(app.hud.score).toBe("1-0");
  });

  it.each([1, 2] as const)(
    "player %i's Menu pauses; resuming returns to the same result",
    (player) => {
      const app = startTwoPlayer();
      redWinsRound(app);
      app.overlayMenu(player).click();
      expect(app.screen).toBe("menu");
      expect(app.overlay.visible).toBe(false);
      app.button("Continue").click();
      expect(app.screen).toBe("gameOver");
      expect(app.overlay).toEqual({
        visible: true,
        title: "Red wins!",
        score: "Red: 1 - Blue: 0",
      });
    },
  );

  it("Escape at game over pauses; Enter then returns to the same result", () => {
    const app = startOnePlayer({}, AHEAD);
    onePlayerDiesOnOwnBody(app);
    app.press("Escape");
    expect(app.screen).toBe("menu");
    app.press("Enter");
    expect(app.screen).toBe("gameOver");
    expect(app.overlay).toEqual({
      visible: true,
      title: "High score!",
      score: "Score: 20",
    });
  });

  it("arrow keys at game over do nothing", () => {
    const app = startOnePlayer({}, AHEAD);
    onePlayerDiesOnOwnBody(app);
    app.press("ArrowUp");
    app.step(3);
    expect(app.screen).toBe("gameOver");
  });

  it("Try again after pausing from game over starts a fresh round", () => {
    const app = startOnePlayer({}, AHEAD);
    onePlayerDiesOnOwnBody(app);
    app.press("Escape");
    app.press(" ");
    app.overlayPrimary().click();
    expect(app.screen).toBe("playing");
    expect(app.hud.score).toBe("0");
  });
});

describe("non-playing-screen keyboard shortcuts work in both layouts", () => {
  const layouts = [
    ["on-screen-control", false],
    ["keyboard", true],
  ] as const;

  it.each(layouts)(
    "%s layout: 1 and 2 start games from the start screen",
    (_name, keyboardDevice) => {
      const one = bootApp({ keyboardDevice });
      one.press("1");
      expect([one.screen, one.mode]).toEqual(["playing", "one"]);
      const two = bootApp({ keyboardDevice });
      two.press("2");
      expect([two.screen, two.mode]).toEqual(["playing", "two"]);
    },
  );

  it.each(layouts)(
    "%s layout: Enter and Space resume from pause",
    (_name, keyboardDevice) => {
      for (const key of ["Enter", " "]) {
        const app = startOnePlayer({ keyboardDevice }, AHEAD);
        app.step();
        app.press("Escape");
        expect(app.screen).toBe("menu");
        app.press(key);
        expect(app.screen).toBe("playing");
        expect(app.hud.score).toBe("10");
      }
    },
  );

  it.each(layouts)(
    "%s layout: Enter and Space start the next round from game over",
    (_name, keyboardDevice) => {
      for (const key of ["Enter", " "]) {
        const app = startTwoPlayer({ keyboardDevice });
        redWinsRound(app);
        app.press(key);
        expect(app.screen).toBe("playing");
        expect(app.hud.score).toBe("1-0");
      }
    },
  );
});
