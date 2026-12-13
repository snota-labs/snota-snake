// Characterization: game rules, observed through what the DOM shows (score,
// level, round end and result text), with food placed via Math.random.
import { afterEach, describe, expect, it } from "vitest";
import { type App, BEST_KEY, bootApp, type Cell, disposeApps } from "./harness";
import {
  blueWinsRound,
  drawRound,
  FAR,
  onePlayerDiesOnOwnBody,
  redWinsRound,
  startOnePlayer,
  startTwoPlayer,
} from "./scenarios";

afterEach(() => {
  expect(disposeApps()).toEqual([]);
});

type Key = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight";

/**
 * A serpentine path for player one from its start, (5,14) heading right:
 * along row 14 to x=20, down, back along row 15 to x=0, down, then right
 * along row 16. Each entry is the key to press (if any) and the cell entered.
 */
function serpentine(length: number): { key?: Key; cell: Cell }[] {
  const path: { key?: Key; cell: Cell }[] = [];
  for (let x = 6; x <= 20; x += 1) path.push({ cell: { x, y: 14 } });
  path.push({ key: "ArrowDown", cell: { x: 20, y: 15 } });
  path.push({ key: "ArrowLeft", cell: { x: 19, y: 15 } });
  for (let x = 18; x >= 0; x -= 1) path.push({ cell: { x, y: 15 } });
  path.push({ key: "ArrowDown", cell: { x: 0, y: 16 } });
  path.push({ key: "ArrowRight", cell: { x: 1, y: 16 } });
  for (let x = 2; x <= 20; x += 1) path.push({ cell: { x, y: 16 } });
  return path.slice(0, length);
}

/**
 * Single-player, eating on every step along the serpentine path. The first
 * step is observed (start timing is not characterized); every later step is
 * checked to fall due exactly `expectedStepMs(level)` after the previous
 * one, with frames landing on each due moment. Returns the level after
 * each meal.
 */
function eatAlongPath(
  app: App,
  meals: number,
  expectedStepMs: (level: number) => number,
) {
  const path = serpentine(meals);
  app.queueFood(...path.map((entry) => entry.cell));
  app.press("1");
  const levels: string[] = [];
  app.frameUntil(() => app.hud.score === "10");
  levels.push(app.hud.level);
  for (const [index, entry] of path.entries()) {
    if (index === 0) continue;
    if (entry.key) app.press(entry.key);
    const due = expectedStepMs(Number(app.hud.level));
    const before = app.hud.score;
    app.frame(due - 1);
    expect(app.hud.score, `step ${index + 1} came early`).toBe(before);
    app.frame(1);
    expect(app.hud.score, `step ${index + 1} was late`).toBe(
      String((index + 1) * 10),
    );
    levels.push(app.hud.level);
  }
  return levels;
}

describe("board and movement", () => {
  it("player one starts at (5,14) heading right: food at (6,14) is eaten on the first step", () => {
    const app = startOnePlayer({}, { x: 6, y: 14 });
    app.step();
    expect(app.hud.score).toBe("10");
  });

  it("food is never placed on player one's starting cells (5,14), (4,14), (3,14)", () => {
    const app = bootApp();
    app.queueFood(
      { x: 5, y: 14 },
      { x: 4, y: 14 },
      { x: 3, y: 14 },
      { x: 6, y: 14 },
    );
    app.press("1");
    app.step();
    expect(app.hud.score).toBe("10");
  });

  it("food is never placed on player two's starting cells in two-player (15,6), (16,6), (17,6)", () => {
    const app = bootApp();
    app.queueFood(
      { x: 15, y: 6 },
      { x: 16, y: 6 },
      { x: 17, y: 6 },
      { x: 14, y: 6 },
    );
    app.queueFood(
      { x: 13, y: 6 },
      { x: 12, y: 6 },
      { x: 11, y: 6 },
      { x: 10, y: 6 },
    );
    app.press("2");
    app.step(4);
    expect(app.hud.level).toBe("1");
    app.step();
    expect(app.hud.level).toBe("2");
  });

  it("food can be placed on player two's starting cells in single-player, where it is not on the board", () => {
    const app = bootApp();
    app.queueFood({ x: 16, y: 6 });
    app.press("1");
    app.press("ArrowUp");
    app.step(8);
    app.press("ArrowRight");
    app.step(10);
    expect(app.hud.score).toBe("0");
    app.step();
    expect(app.hud.score).toBe("10");
  });

  it("leaving the right edge re-enters on the left", () => {
    const app = startOnePlayer({}, { x: 1, y: 14 });
    app.step(16);
    expect(app.hud.score).toBe("0");
    expect(app.screen).toBe("playing");
    app.step();
    expect(app.hud.score).toBe("10");
  });

  it("leaving the top edge re-enters at the bottom", () => {
    const app = startOnePlayer({}, { x: 5, y: 20 });
    app.press("ArrowUp");
    app.step(14);
    expect(app.hud.score).toBe("0");
    app.step();
    expect(app.hud.score).toBe("10");
  });

  it("leaving the left edge re-enters on the right", () => {
    const app = startOnePlayer({}, { x: 20, y: 13 });
    app.press("ArrowUp");
    app.step();
    app.press("ArrowLeft");
    app.step(5);
    expect(app.hud.score).toBe("0");
    app.step();
    expect(app.hud.score).toBe("10");
  });

  it("leaving the bottom edge re-enters at the top", () => {
    const app = startOnePlayer({}, { x: 5, y: 0 });
    app.press("ArrowDown");
    app.step(6);
    expect(app.hud.score).toBe("0");
    app.step();
    expect(app.hud.score).toBe("10");
  });

  it("player two starts at (15,6) heading left and eats along row 6 in two-player", () => {
    const app = bootApp();
    app.queueFood(...[14, 13, 12, 11, 10].map((x) => ({ x, y: 6 })));
    app.press("2");
    app.step(5);
    expect(app.hud.level).toBe("2");
  });
});

describe("food, score and level", () => {
  it("each food scores 10 points in single-player", () => {
    const app = startOnePlayer({}, { x: 6, y: 14 });
    app.queueFood({ x: 7, y: 14 }, { x: 8, y: 14 });
    app.step();
    expect(app.hud.score).toBe("10");
    app.step();
    expect(app.hud.score).toBe("20");
    app.step();
    expect(app.hud.score).toBe("30");
  });

  it("food is placed once at boot, once at round start and once after each meal", () => {
    // The boot placement takes (0,0); the round start takes (6,14); the meal
    // there takes (7,14). Had the round start reused the boot food, (6,14)
    // would not be eaten.
    const app = bootApp({ food: [{ x: 0, y: 0 }] });
    app.queueFood({ x: 6, y: 14 }, { x: 7, y: 14 });
    app.press("1");
    app.step(2);
    expect(app.hud.score).toBe("20");
  });

  it("a placement onto the snake is retried, two draws per try", () => {
    const app = bootApp();
    app.queueFood({ x: 6, y: 14 }, { x: 6, y: 14 }, { x: 8, y: 14 });
    app.press("1");
    app.step();
    // The second (6,14) draw is now under the head, so (8,14) is used instead.
    app.step();
    expect(app.hud.score).toBe("10");
    app.step();
    expect(app.hud.score).toBe("20");
  });

  it("eating grows the snake: a five-long snake dies on a tight loop a three-long one survives", () => {
    const short = startOnePlayer();
    short.press("ArrowUp");
    short.step();
    short.press("ArrowLeft");
    short.step();
    short.press("ArrowDown");
    short.step();
    expect(short.screen).toBe("playing");

    const grown = startOnePlayer({}, { x: 6, y: 14 });
    onePlayerDiesOnOwnBody(grown);
    expect(grown.screen).toBe("gameOver");
  });

  it("level rises by one every 50 points, shown in both panels", () => {
    const levels = eatAlongPath(
      bootApp(),
      11,
      (level) => 116 - 7 * (level - 1),
    );
    expect(levels).toEqual([
      "1",
      "1",
      "1",
      "1",
      "2",
      "2",
      "2",
      "2",
      "2",
      "3",
      "3",
    ]);
  });

  it("steps take 116 ms at level 1 and 7 ms less per level, down to a 58 ms floor", () => {
    const levels = eatAlongPath(bootApp(), 46, (level) =>
      Math.max(58, 116 - 7 * (level - 1)),
    );
    expect(levels[levels.length - 1]).toBe("10");
  });

  it("two-player: one food item, both snakes eat it, and the shared level follows the combined score", () => {
    const app = bootApp();
    // Red eats on odd steps along row 14, blue on even steps along row 6.
    app.queueFood(
      { x: 6, y: 14 },
      { x: 13, y: 6 },
      { x: 8, y: 14 },
      { x: 11, y: 6 },
      { x: 10, y: 14 },
      { x: 9, y: 6 },
      { x: 12, y: 14 },
      { x: 7, y: 6 },
      { x: 14, y: 14 },
      { x: 5, y: 6 },
    );
    app.press("2");
    // Step 5 is the first observable one; 1 ms frames put a frame exactly
    // on its due moment. Steps 6-9 then each fall due 109 ms (level 2) later,
    // and each frame below lands on that moment.
    app.frameUntil(() => app.hud.level === "2");
    expect(app.topHud.level).toBe("2");
    for (let step = 6; step <= 9; step += 1) app.frame(109);
    expect(app.hud.level).toBe("2");
    // Both snakes moved one cell per step: the tenth meal raises the level.
    app.frame(108);
    expect(app.hud.level).toBe("2");
    app.frame(1);
    expect(app.hud.level).toBe("3");
    expect(app.topHud.level).toBe("3");
    expect(app.screen).toBe("playing");
  });
});

describe("round end", () => {
  it("single-player: running into its own body ends the round with the score", () => {
    const app = startOnePlayer(
      { storage: { [BEST_KEY]: "30" } },
      { x: 6, y: 14 },
    );
    onePlayerDiesOnOwnBody(app);
    expect(app.screen).toBe("gameOver");
    expect(app.overlay).toEqual({
      visible: true,
      title: "Nice try!",
      score: "Score: 20",
    });
  });

  it("single-player: beating the previous best reads High score!", () => {
    const app = startOnePlayer(
      { storage: { [BEST_KEY]: "10" } },
      { x: 6, y: 14 },
    );
    onePlayerDiesOnOwnBody(app);
    expect(app.overlay).toEqual({
      visible: true,
      title: "High score!",
      score: "Score: 20",
    });
    expect(app.hud.best).toBe("20");
  });

  it("single-player: equalling the previous best reads Nice try!", () => {
    const app = startOnePlayer(
      { storage: { [BEST_KEY]: "20" } },
      { x: 6, y: 14 },
    );
    onePlayerDiesOnOwnBody(app);
    expect(app.overlay.title).toBe("Nice try!");
  });

  it("single-player: High score! compares against the best at round start, not the one just set", () => {
    const app = startOnePlayer({}, { x: 6, y: 14 });
    onePlayerDiesOnOwnBody(app);
    expect(app.overlay.title).toBe("High score!");
    app.queueFood({ x: 6, y: 14 });
    app.press("Enter");
    onePlayerDiesOnOwnBody(app);
    expect(app.overlay.title).toBe("Nice try!");
  });

  it("moving into the cell its own tail is vacating is not a collision", () => {
    const app = startOnePlayer({}, { x: 6, y: 14 });
    // Four long after one meal, circle a 2x2 square: each move enters the tail's cell.
    app.step();
    for (let lap = 0; lap < 3; lap += 1) {
      for (const key of ["ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"]) {
        app.press(key);
        app.step();
      }
    }
    expect(app.screen).toBe("playing");
    expect(app.overlay.visible).toBe(false);
  });

  it("two-player: running into the other snake's body ends the round; the other wins", () => {
    const red = startTwoPlayer();
    redWinsRound(red);
    expect(red.screen).toBe("gameOver");
    expect(red.overlay).toEqual({
      visible: true,
      title: "Red wins!",
      score: "Red: 1 - Blue: 0",
    });

    const blue = startTwoPlayer();
    blueWinsRound(blue);
    expect(blue.overlay).toEqual({
      visible: true,
      title: "Blue wins!",
      score: "Red: 0 - Blue: 1",
    });
  });

  it("two-player: the round ends the moment either snake dies, not before", () => {
    const app = startTwoPlayer();
    app.press("ArrowUp");
    app.step(9);
    expect(app.screen).toBe("playing");
    app.step();
    expect(app.screen).toBe("gameOver");
    app.step(20);
    expect(app.overlay).toEqual({
      visible: true,
      title: "Red wins!",
      score: "Red: 1 - Blue: 0",
    });
    expect(app.screen).toBe("gameOver");
  });

  it("two-player: moving into the cell the opponent's tail is vacating is fatal", () => {
    // Blue eats at (14,6) on step 1, so it is four long; red goes right three,
    // then up column 8, entering (8,6) on step 11 just as blue's tail leaves it.
    const app = startTwoPlayer({}, { x: 14, y: 6 });
    app.step(3);
    app.press("ArrowUp");
    app.step(7);
    expect(app.screen).toBe("playing");
    app.step();
    expect(app.screen).toBe("gameOver");
    expect(app.overlay.title).toBe("Blue wins!");
  });

  it("two-player: red running into its own body ends the round; blue wins", () => {
    // Red eats (6,14) and (7,14), then turns up, left, down into itself.
    const app = startTwoPlayer({}, { x: 6, y: 14 });
    onePlayerDiesOnOwnBody(app);
    expect(app.screen).toBe("gameOver");
    expect(app.overlay).toEqual({
      visible: true,
      title: "Blue wins!",
      score: "Red: 0 - Blue: 1",
    });
  });

  it("two-player: blue running into its own body ends the round; red wins", () => {
    // Blue eats (14,6) and (13,6), then turns up, right, down into itself.
    const app = startTwoPlayer({}, { x: 14, y: 6 });
    app.queueFood({ x: 13, y: 6 }, FAR);
    app.step(2);
    for (const key of ["w", "d", "s"]) {
      expect(app.screen).toBe("playing");
      app.press(key);
      app.step();
    }
    expect(app.overlay).toEqual({
      visible: true,
      title: "Red wins!",
      score: "Red: 1 - Blue: 0",
    });
  });

  it("two-player: both snakes running into bodies on the same step is a draw", () => {
    // Red eats on steps 1 and 3, blue on 2 and 4; both are then five long
    // and loop into their own bodies, dying together on step 7.
    const app = bootApp();
    app.queueFood(
      { x: 6, y: 14 },
      { x: 13, y: 6 },
      { x: 8, y: 14 },
      { x: 11, y: 6 },
      FAR,
    );
    app.press("2");
    app.step(4);
    for (const [red, blue] of [
      ["ArrowUp", "w"],
      ["ArrowLeft", "d"],
      ["ArrowDown", "s"],
    ]) {
      expect(app.screen).toBe("playing");
      app.press(red);
      app.press(blue);
      app.step();
    }
    expect(app.overlay).toEqual({
      visible: true,
      title: "Draw!",
      score: "Red: 0 - Blue: 0",
    });
  });

  it("two-player: heads swapping cells (crossing head-on) is a draw", () => {
    // Red goes right to (10,14) then down; blue left to (10,6) then up. On
    // step 11 red is at (10,20) heading down and blue at (10,0) heading up,
    // adjacent across the wrap; on step 12 each enters the other's cell.
    const app = startTwoPlayer();
    app.step(5);
    app.press("ArrowDown");
    app.press("w");
    app.step(6);
    expect(app.screen).toBe("playing");
    app.step();
    expect(app.overlay).toEqual({
      visible: true,
      title: "Draw!",
      score: "Red: 0 - Blue: 0",
    });
  });

  it("two-player: two heads entering the same cell is a draw, and no win is awarded", () => {
    const app = startTwoPlayer();
    drawRound(app);
    expect(app.screen).toBe("gameOver");
    expect(app.overlay).toEqual({
      visible: true,
      title: "Draw!",
      score: "Red: 0 - Blue: 0",
    });
    expect(app.hud.score).toBe("0-0");
  });
});

describe("rounds and match", () => {
  it("single-player: a new round restarts position, score and level, and keeps the best", () => {
    const app = startOnePlayer({}, { x: 6, y: 14 });
    onePlayerDiesOnOwnBody(app);
    app.queueFood({ x: 6, y: 14 });
    app.overlayPrimary().click();
    expect(app.screen).toBe("playing");
    expect(app.overlay.visible).toBe(false);
    expect(app.hud).toEqual({
      scoreLabel: "Score",
      score: "0",
      level: "1",
      best: "20",
    });
    app.step();
    expect(app.hud.score).toBe("10");
  });

  it("single-player: a new round restarts the level too", () => {
    const app = bootApp();
    eatAlongPath(app, 5, (level) => 116 - 7 * (level - 1));
    expect(app.hud.level).toBe("2");
    app.press("ArrowUp");
    app.step();
    app.press("ArrowLeft");
    app.step();
    app.press("ArrowDown");
    app.step();
    expect(app.screen).toBe("gameOver");
    app.press(" ");
    expect(app.hud.level).toBe("1");
    expect(app.hud.score).toBe("0");
  });

  it("two-player: the match tally carries across rounds, counted per player", () => {
    const app = startTwoPlayer();
    redWinsRound(app);
    app.queueFood(FAR);
    app.overlayPrimary(2).click();
    expect(app.screen).toBe("playing");
    expect(app.hud.score).toBe("1-0");
    blueWinsRound(app);
    expect(app.overlay.score).toBe("Red: 1 - Blue: 1");
    app.press("Enter");
    blueWinsRound(app);
    expect(app.overlay).toEqual({
      visible: true,
      title: "Blue wins!",
      score: "Red: 1 - Blue: 2",
    });
  });

  it("two-player: a draw leaves the tally unchanged", () => {
    const app = startTwoPlayer();
    redWinsRound(app);
    app.press(" ");
    drawRound(app);
    expect(app.overlay).toEqual({
      visible: true,
      title: "Draw!",
      score: "Red: 1 - Blue: 0",
    });
  });

  it("two-player: each round restarts both snakes and the shared level", () => {
    const app = bootApp();
    app.queueFood(...[14, 13, 12, 11, 10].map((x) => ({ x, y: 6 })));
    app.press("2");
    app.step(5);
    expect(app.hud.level).toBe("2");
    // Red turns up column 10 and meets blue's body on row 6.
    app.press("ArrowUp");
    app.step(8);
    expect(app.screen).toBe("gameOver");
    app.press("Enter");
    expect(app.hud.level).toBe("1");
    expect(app.topHud.level).toBe("1");
    // The red-wins sequence depends on both start positions and headings.
    app.press("ArrowUp");
    app.step(9);
    expect(app.screen).toBe("playing");
    app.step();
    expect(app.overlay.title).toBe("Red wins!");
  });

  it("two-player: starting a new game resets the tally to zero", () => {
    const app = startTwoPlayer();
    redWinsRound(app);
    app.press("Escape");
    app.button("2 player").click();
    expect(app.hud.score).toBe("0-0");
    blueWinsRound(app);
    expect(app.overlay.score).toBe("Red: 0 - Blue: 1");
  });

  it("two-player: the tally is never saved, so a new session starts from zero", () => {
    const first = startTwoPlayer();
    redWinsRound(first);
    expect([...first.storage.keys()]).toEqual([]);
    const second = bootApp({ storage: Object.fromEntries(first.storage) });
    second.press("2");
    expect(second.hud.score).toBe("0-0");
  });
});
