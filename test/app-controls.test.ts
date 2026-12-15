// Characterization: keyboard, on-screen turn controls and swipe, and which
// turns are accepted, observed through food eaten and rounds ending.
import { afterEach, describe, expect, it } from "vitest";
import { bootApp, disposeApps, KEYBOARD_QUERY } from "./harness";
import {
  blueWinsRound,
  redWinsRound,
  startOnePlayer,
  startTwoPlayer,
} from "./scenarios";

afterEach(() => {
  expect(disposeApps()).toEqual([]);
});

// Player one starts at (5,14) heading right.
const UP2 = { x: 5, y: 12 }; // two steps after turning up
const DOWN2 = { x: 5, y: 16 }; // two steps after turning down
const AHEAD = { x: 6, y: 14 }; // one step straight on

describe("keyboard", () => {
  it.each([
    ["ArrowUp", UP2],
    ["ArrowDown", DOWN2],
  ])("single-player: %s steers player one", (key, food) => {
    const app = startOnePlayer({}, food);
    app.press(key);
    app.step(2);
    expect(app.hud.score).toBe("10");
  });

  it("single-player: ArrowLeft steers player one after a turn away from left-right", () => {
    const app = startOnePlayer({}, { x: 4, y: 13 });
    app.press("ArrowUp");
    app.press("ArrowLeft");
    app.step(2);
    expect(app.hud.score).toBe("10");
  });

  it.each([
    ["w", UP2],
    ["W", UP2],
    ["s", DOWN2],
    ["S", DOWN2],
  ])("single-player: %s also steers player one", (key, food) => {
    const app = startOnePlayer({}, food);
    app.press(key);
    app.step(2);
    expect(app.hud.score).toBe("10");
  });

  it.each([
    ["a", { x: 4, y: 13 }],
    ["A", { x: 4, y: 13 }],
    ["d", { x: 6, y: 13 }],
    ["D", { x: 6, y: 13 }],
  ])(
    "single-player: %s also steers player one, once heading up",
    (key, food) => {
      const app = startOnePlayer({}, food);
      app.press("w");
      app.press(key);
      app.step(2);
      expect(app.hud.score).toBe("10");
    },
  );

  it("two-player: arrow keys steer player one", () => {
    const app = startTwoPlayer();
    redWinsRound(app);
    expect(app.overlay.title).toBe("Red wins!");
  });

  it.each([
    ["a", { x: 14, y: 5 }],
    ["A", { x: 14, y: 5 }],
    ["d", { x: 16, y: 5 }],
    ["D", { x: 16, y: 5 }],
  ])("two-player: %s turns player two, once heading up", (key, first) => {
    // Blue eats five cells along row 5 in the turned direction: level 2.
    const app = bootApp();
    const step = first.x - 15;
    app.queueFood(
      { x: 15, y: 5 },
      ...[0, 1, 2, 3].map((i) => ({ x: first.x + step * i, y: 5 })),
    );
    app.press("2");
    app.press("w");
    app.press(key);
    app.step(5);
    expect(app.hud.level).toBe("2");
  });

  it("two-player: arrow keys leave player two alone", () => {
    // Blue keeps eating along row 6 while red turns up.
    const app = bootApp();
    app.queueFood(...[14, 13, 12, 11, 10].map((x) => ({ x, y: 6 })));
    app.press("2");
    app.press("ArrowUp");
    app.step(5);
    expect(app.hud.level).toBe("2");
  });

  it("two-player: W A S D leave player one alone", () => {
    // Red keeps eating along row 14 while blue turns down.
    const app = bootApp();
    app.queueFood(...[6, 7, 8, 9, 10].map((x) => ({ x, y: 14 })));
    app.press("2");
    app.press("s");
    app.step(5);
    expect(app.hud.level).toBe("2");
  });

  it("two-player: S steers player two", () => {
    const app = startTwoPlayer();
    blueWinsRound(app);
    expect(app.overlay.title).toBe("Blue wins!");
  });

  it("two-player: W A S D steer player two, not player one", () => {
    // Had W turned red up, red would win on step 10 (see redWinsRound).
    const app = startTwoPlayer();
    app.press("w");
    app.step(10);
    expect(app.screen).toBe("playing");
  });

  it("two-player: upper-case WASD steer player two too", () => {
    const app = startTwoPlayer();
    app.press("S");
    app.step(10);
    expect(app.overlay.title).toBe("Blue wins!");
  });

  it("number keys start a game from the start screen: 1 for single-player, 2 for two-player", () => {
    const one = bootApp();
    one.press("1");
    expect([one.screen, one.mode]).toEqual(["playing", "one"]);
    const two = bootApp();
    two.press("2");
    expect([two.screen, two.mode]).toEqual(["playing", "two"]);
  });

  it("number keys do nothing during play", () => {
    const app = startOnePlayer({}, AHEAD);
    app.press("2");
    expect(app.mode).toBe("one");
    app.step();
    expect(app.hud.score).toBe("10");
  });

  it("Enter and Space on the start screen do nothing without a focused control", () => {
    const app = bootApp();
    app.press("Enter");
    app.press(" ");
    expect(app.screen).toBe("start");
  });
});

describe("on-screen turn controls", () => {
  it("player one's Left turns left of the current heading", () => {
    const app = startOnePlayer({}, UP2);
    app.tap(app.button("Player one turn left"));
    app.step(2);
    expect(app.hud.score).toBe("10");
  });

  it("player one's Right turns right of the current heading", () => {
    const app = startOnePlayer({}, DOWN2);
    app.tap(app.button("Player one turn right"));
    app.step(2);
    expect(app.hud.score).toBe("10");
  });

  it("one pointer press gives exactly one turn", () => {
    // A second left turn would leave (5,13) for (4,13) and miss (5,12).
    const app = startOnePlayer({}, UP2);
    app.tap(app.button("Player one turn left"));
    app.step(2);
    expect(app.hud.score).toBe("10");
  });

  it("turns are relative to the last accepted turn: two quick Lefts make a U-turn", () => {
    const app = startOnePlayer({}, { x: 3, y: 13 });
    const left = app.button("Player one turn left");
    app.tap(left);
    app.tap(left);
    app.step(2);
    expect(app.hud.score).toBe("0");
    app.step();
    expect(app.hud.score).toBe("10");
  });

  it("two-player: player two's Left turns blue left of its heading (down, from heading left)", () => {
    const app = startTwoPlayer({ keyboardDevice: false });
    app.tap(app.button("Player two turn left"));
    app.step(10);
    expect(app.overlay.title).toBe("Blue wins!");
  });

  it("two-player: player one's controls steer red", () => {
    const app = startTwoPlayer({ keyboardDevice: false });
    app.tap(app.button("Player one turn left"));
    app.step(10);
    expect(app.overlay.title).toBe("Red wins!");
  });

  it("single-player: player two's controls are inert", () => {
    const app = startOnePlayer({}, AHEAD);
    app.tap(app.button("Player two turn left"));
    app.tap(app.button("Player two turn right"));
    app.step();
    expect(app.hud.score).toBe("10");
  });

  it("are enabled during play and disabled on start, pause and game over", () => {
    const app = bootApp();
    const buttons = () =>
      [...app.document.querySelectorAll<HTMLButtonElement>(".turn-button")].map(
        (b) => b.disabled,
      );
    expect(buttons()).toEqual([true, true, true, true]);
    app.press("2");
    expect(buttons()).toEqual([false, false, false, false]);
    app.press("Escape");
    expect(buttons()).toEqual([true, true, true, true]);
    app.press("Enter");
    expect(buttons()).toEqual([false, false, false, false]);
    app.press("Escape");
    app.press("2");
    redWinsRound(app);
    expect(app.screen).toBe("gameOver");
    expect(buttons()).toEqual([true, true, true, true]);
  });

  it("presses while paused queue no turn", () => {
    const app = startOnePlayer({}, AHEAD);
    app.press("Escape");
    app.tap(app.button("Player one turn left"));
    app.button("Continue").click();
    // A queued up-turn would miss (6,14). The first step after resuming lands
    // in one of these two frames, however resume timing is implemented.
    app.step(2);
    expect(app.hud.score).toBe("10");
  });

  it("presses at game over carry no turn into the next round", () => {
    // Had the press turned red up, red would win on step 10 (see redWinsRound).
    const app = startTwoPlayer();
    redWinsRound(app);
    app.tap(app.button("Player one turn left"));
    app.press("Enter");
    app.step(10);
    expect(app.screen).toBe("playing");
  });

  it("are also live in the keyboard layout (only hidden by CSS there)", () => {
    const app = startOnePlayer({ keyboardDevice: true }, UP2);
    app.tap(app.button("Player one turn left"));
    app.step(2);
    expect(app.hud.score).toBe("10");
  });
});

describe("swipe on the board", () => {
  it.each([
    ["up", 0, -30, UP2],
    ["down", 0, 30, DOWN2],
  ])("a swipe %s steers player one that way", (_name, dx, dy, food) => {
    const app = startOnePlayer({}, food);
    app.swipe(dx, dy);
    app.step(2);
    expect(app.hud.score).toBe("10");
  });

  it("a swipe left steers player one left, once heading up or down", () => {
    const app = startOnePlayer({}, { x: 4, y: 13 });
    app.swipe(0, -30);
    app.swipe(-30, 0);
    app.step(2);
    expect(app.hud.score).toBe("10");
  });

  it("a swipe right steers player one right, once heading up or down", () => {
    const app = startOnePlayer({}, { x: 6, y: 13 });
    app.swipe(0, -30);
    app.step();
    app.swipe(30, 0);
    app.step();
    expect(app.hud.score).toBe("10");
  });

  it("the dominant axis decides the direction of a diagonal swipe: vertical", () => {
    const up = startOnePlayer({}, UP2);
    up.swipe(20, -30);
    up.step(2);
    expect(up.hud.score).toBe("10");
  });

  it("the dominant axis decides the direction of a diagonal swipe: horizontal", () => {
    // Up, then a mostly-rightward swipe turns right: (5,13) then (6,13).
    const app = startOnePlayer({}, { x: 6, y: 13 });
    app.swipe(0, -30);
    app.swipe(30, -20);
    app.step(2);
    expect(app.hud.score).toBe("10");
  });

  it("a swipe shorter than 24 px does not steer", () => {
    const app = startOnePlayer({}, AHEAD);
    app.swipe(0, -23);
    app.swipe(23, -23);
    app.step();
    expect(app.hud.score).toBe("10");
  });

  it("a swipe of exactly 24 px steers", () => {
    const app = startOnePlayer({}, UP2);
    app.swipe(0, -24);
    app.step(2);
    expect(app.hud.score).toBe("10");
  });

  it("two-player: a swipe steers player one", () => {
    const app = startTwoPlayer();
    app.swipe(0, -40);
    app.step(10);
    expect(app.overlay.title).toBe("Red wins!");
  });
});

describe("turn acceptance", () => {
  it("a turn reversing into the neck is not accepted", () => {
    const app = startOnePlayer({}, AHEAD);
    app.press("ArrowLeft");
    app.step();
    expect(app.screen).toBe("playing");
    expect(app.hud.score).toBe("10");
  });

  it("a turn reversing the last accepted turn is not accepted", () => {
    // Accepting Down after Up would run red back into its own body.
    const app = startOnePlayer({}, UP2);
    app.press("ArrowUp");
    app.press("ArrowDown");
    app.step(2);
    expect(app.screen).toBe("playing");
    expect(app.hud.score).toBe("10");
  });

  it("repeating the current direction or the last accepted turn adds nothing", () => {
    // Up, Up, Left: if the second Up were queued, red would reach (5,12) before turning.
    const app = startOnePlayer({}, { x: 4, y: 13 });
    app.press("ArrowRight");
    app.press("ArrowUp");
    app.press("ArrowUp");
    app.press("ArrowLeft");
    app.step(2);
    expect(app.hud.score).toBe("10");
  });

  it("up to four turns are queued and each is played in order", () => {
    // Up, Left, Down, Right: (5,13) (4,13) (4,14) (5,14), then on to (6,14).
    const app = startOnePlayer({}, { x: 6, y: 14 });
    for (const key of ["ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"])
      app.press(key);
    app.step(4);
    expect(app.hud.score).toBe("0");
    app.step();
    expect(app.hud.score).toBe("10");
  });

  it("a fifth queued turn is refused rather than displacing an accepted one", () => {
    // If the fifth (Up) were accepted, red would turn up at (5,14) and miss (6,14);
    // if it displaced the first, red would not reach (5,14) on step 4 at all.
    const app = startOnePlayer({}, { x: 6, y: 14 });
    for (const key of [
      "ArrowUp",
      "ArrowLeft",
      "ArrowDown",
      "ArrowRight",
      "ArrowUp",
    ])
      app.press(key);
    app.step(4);
    expect(app.hud.score).toBe("0");
    app.step();
    expect(app.hud.score).toBe("10");
  });

  it("once the queue drains, turns are accepted again", () => {
    const app = startOnePlayer({}, { x: 5, y: 12 });
    for (const key of ["ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"])
      app.press(key);
    app.step(4);
    app.press("ArrowUp");
    app.step(2);
    expect(app.hud.score).toBe("10");
  });

  it("two-player: player two's reversal into its neck is not accepted", () => {
    // Had D (right) been accepted, blue would die at once; S still follows.
    const app = startTwoPlayer();
    app.press("d");
    blueWinsRound(app);
    expect(app.overlay.title).toBe("Blue wins!");
  });

  it("two-player: player two repeating its direction or last accepted turn adds nothing", () => {
    // A queued A (straight on) or second S would delay blue's descent by a
    // step, and red would not meet blue's body on step 10.
    const app = startTwoPlayer();
    app.press("a");
    app.press("s");
    app.press("s");
    app.step(9);
    expect(app.screen).toBe("playing");
    app.step();
    expect(app.overlay.title).toBe("Blue wins!");
  });

  it("two-player: player two's fifth queued turn is refused rather than displacing one", () => {
    // W A S D bring blue back to (15,6) heading right, then on along row 6.
    // A fifth (S) accepted would send blue down column 15 into red's body;
    // a bound of three would send it down column 14 into red's body.
    const app = startTwoPlayer();
    for (const key of ["w", "a", "s", "d", "s"]) app.press(key);
    app.step(12);
    expect(app.screen).toBe("playing");
  });
});

describe("layout change mid-session", () => {
  it("a detected device change clears focus, so a now-hidden Menu can't take Enter", () => {
    const app = bootApp({ keyboardDevice: true });
    app.press("2");
    app.focus(app.menuButton());
    app.setMedia(KEYBOARD_QUERY, false);
    expect(app.focused).toBeNull();
    app.press("Enter");
    expect(app.screen).toBe("playing");
  });
});
