// Core unit tests: the game rules from DESIGN.md → Requirements (Core
// gameplay, Controls, Screens and flow), checked on the pure core with plain
// data. Written from the Requirements, not from the implementation.
import { describe, expect, it } from "vitest";
import {
  activeSnakes,
  type Cell,
  type Direction,
  type GameState,
  gridSize,
  initialState,
  maxQueuedTurns,
  minimumStepMs,
  nextRound,
  pause,
  pointsPerFood,
  pointsPerLevel,
  queueDirection,
  type Random,
  resume,
  roundStarted,
  type Snake,
  startGame,
  stepMs,
  tick,
  turn,
  wrap,
} from "../src/game-logic";

// ---------- helpers ----------

/** A cell no snake reaches in these tests. */
const FAR: Cell = { x: 20, y: 20 };

/**
 * A scripted random source placing food on `cells` in order, two draws per
 * cell (x then y). Throws once the script runs out, so an unexpected
 * placement fails the test. `draws` counts the draws made.
 */
function scripted(...cells: Cell[]): Random & { draws: number } {
  const values = cells.flatMap((cell) => [
    (cell.x + 0.5) / gridSize,
    (cell.y + 0.5) / gridSize,
  ]);
  const random = Object.assign(
    () => {
      const value = values.shift();
      if (value === undefined) throw new Error("unexpected random draw");
      random.draws += 1;
      return value;
    },
    { draws: 0 },
  );
  return random;
}

/** A random source that must not be used. */
const noRandom: Random = () => {
  throw new Error("unexpected random draw");
};

function snake(
  cells: [number, number][],
  direction: Direction,
  score = 0,
): Snake {
  return {
    body: cells.map(([x, y]) => ({ x, y })),
    direction,
    score,
    alive: true,
  };
}

function cells(s: Snake): [number, number][] {
  return s.body.map((cell) => [cell.x, cell.y]);
}

/** A fresh round in `mode` with food at `food`, then `overrides` applied. */
function playing(
  mode: "one" | "two" = "one",
  overrides: Partial<GameState> = {},
  food: Cell = FAR,
): GameState {
  const started = startGame(
    initialState(scripted(FAR)),
    mode,
    0,
    scripted(food),
  );
  return { ...started, ...overrides };
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

/** Ticks `count` times with no food placement expected. */
function ticks(state: GameState, count: number): GameState {
  let next = state;
  for (let index = 0; index < count; index += 1) next = tick(next, noRandom);
  return next;
}

// ---------- tests ----------

describe("board and movement", () => {
  it("the board is 21×21", () => {
    expect(gridSize).toBe(21);
  });

  it("each snake starts three cells long from a fixed position and heading", () => {
    const one = playing("one");
    const two = playing("two");
    expect(one.snakes[0]).toEqual(two.snakes[0]);
    expect(two.snakes[0].body).toHaveLength(3);
    expect(two.snakes[1].body).toHaveLength(3);
    expect(cells(two.snakes[0])).toEqual([
      [5, 14],
      [4, 14],
      [3, 14],
    ]);
    expect(two.snakes[0].direction).toBe("right");
    expect(cells(two.snakes[1])).toEqual([
      [15, 6],
      [16, 6],
      [17, 6],
    ]);
    expect(two.snakes[1].direction).toBe("left");
  });

  it("single-player has one snake in play, two-player two", () => {
    expect(activeSnakes(playing("one"))).toHaveLength(1);
    expect(activeSnakes(playing("two"))).toHaveLength(2);
  });

  it("a step moves each snake one cell along its heading; the body follows", () => {
    const next = tick(playing("two"), noRandom);
    expect(cells(next.snakes[0])).toEqual([
      [6, 14],
      [5, 14],
      [4, 14],
    ]);
    expect(cells(next.snakes[1])).toEqual([
      [14, 6],
      [15, 6],
      [16, 6],
    ]);
  });

  it.each<[string, [number, number][], Direction, [number, number]]>([
    [
      "right edge to left",
      [
        [20, 3],
        [19, 3],
        [18, 3],
      ],
      "right",
      [0, 3],
    ],
    [
      "left edge to right",
      [
        [0, 3],
        [1, 3],
        [2, 3],
      ],
      "left",
      [20, 3],
    ],
    [
      "top edge to bottom",
      [
        [3, 0],
        [3, 1],
        [3, 2],
      ],
      "up",
      [3, 20],
    ],
    [
      "bottom edge to top",
      [
        [3, 20],
        [3, 19],
        [3, 18],
      ],
      "down",
      [3, 0],
    ],
  ])("wraps around: %s", (_name, body, direction, head) => {
    const state = playing("one", {
      snakes: [snake(body, direction), playing().snakes[1]],
    });
    expect(cells(tick(state, noRandom).snakes[0])[0]).toEqual(head);
  });

  it("wrap maps any off-board neighbour back onto the board", () => {
    expect(wrap({ x: -1, y: 21 })).toEqual({ x: 20, y: 0 });
    expect(wrap({ x: 21, y: -1 })).toEqual({ x: 0, y: 20 });
    expect(wrap({ x: 7, y: 8 })).toEqual({ x: 7, y: 8 });
  });
});

describe("food", () => {
  it("eating grows the snake by one, scores a fixed amount and places new food", () => {
    const state = playing("one", {}, { x: 6, y: 14 });
    const random = scripted({ x: 1, y: 1 });
    const next = tick(state, random);
    expect(cells(next.snakes[0])).toEqual([
      [6, 14],
      [5, 14],
      [4, 14],
      [3, 14],
    ]);
    expect(next.snakes[0].score).toBe(pointsPerFood);
    expect(pointsPerFood).toBe(10);
    expect(next.food).toEqual({ x: 1, y: 1 });
    expect(random.draws).toBe(2);
  });

  it("each food scores another 10 points", () => {
    let state = playing("one", {}, { x: 6, y: 14 });
    state = tick(state, scripted({ x: 7, y: 14 }));
    state = tick(state, scripted({ x: 8, y: 14 }));
    state = tick(state, scripted(FAR));
    expect(state.snakes[0].score).toBe(30);
    expect(state.snakes[0].body).toHaveLength(6);
  });

  it("food is placed once at boot, once at round start, and once after each meal", () => {
    const boot = scripted(FAR);
    const initial = initialState(boot);
    expect(boot.draws).toBe(2);
    expect(initial.food).toEqual(FAR);

    const roundStart = scripted({ x: 6, y: 14 });
    const round = startGame(initial, "one", 0, roundStart);
    expect(roundStart.draws).toBe(2);
    expect(round.food).toEqual({ x: 6, y: 14 });

    const meal = scripted({ x: 2, y: 2 });
    const fed = tick(round, meal);
    expect(meal.draws).toBe(2);
    expect(tick(fed, noRandom).food).toEqual({ x: 2, y: 2 });
  });

  it("food never lands on a snake: each try is two draws, x then y, retried while occupied", () => {
    const random = scripted(
      { x: 5, y: 14 },
      { x: 4, y: 14 },
      { x: 3, y: 14 },
      { x: 15, y: 6 },
      { x: 17, y: 6 },
      { x: 9, y: 9 },
    );
    const state = startGame(initialState(scripted(FAR)), "two", 0, random);
    expect(state.food).toEqual({ x: 9, y: 9 });
    expect(random.draws).toBe(12);
  });

  it("food after a meal never lands on the snake's new body", () => {
    const state = playing("one", {}, { x: 6, y: 14 });
    const random = scripted({ x: 6, y: 14 }, { x: 3, y: 14 }, { x: 0, y: 0 });
    expect(tick(state, random).food).toEqual({ x: 0, y: 0 });
    expect(random.draws).toBe(6);
  });

  it("in single-player, player two's start cells are empty board and may take food", () => {
    const random = scripted({ x: 15, y: 6 });
    const state = startGame(initialState(scripted(FAR)), "one", 0, random);
    expect(state.food).toEqual({ x: 15, y: 6 });
  });

  it("two-player: a single food item; whichever snake reaches it eats it", () => {
    const state = playing("two", {}, { x: 14, y: 6 });
    const next = tick(state, scripted(FAR));
    expect(next.snakes[1].score).toBe(10);
    expect(next.snakes[1].body).toHaveLength(4);
    expect(next.snakes[0].score).toBe(0);
    expect(next.snakes[0].body).toHaveLength(3);
  });
});

describe("level and speed", () => {
  it("the level rises by one every 50 points", () => {
    expect(pointsPerLevel).toBe(50);
    const at = (score: number, food: Cell = { x: 6, y: 14 }) =>
      tick(
        playing(
          "one",
          { snakes: [{ ...playing().snakes[0], score }, playing().snakes[1]] },
          food,
        ),
        scripted(FAR),
      ).level;
    expect(at(30)).toBe(1); // 40 points
    expect(at(40)).toBe(2); // 50 points
    expect(at(90)).toBe(3); // 100 points
  });

  it("steps take 116 ms at level 1 and 7 ms less per level, down to a 58 ms floor", () => {
    const step = (level: number) => stepMs({ ...playing(), level });
    expect(step(1)).toBe(116);
    expect(step(2)).toBe(109);
    expect(step(9)).toBe(60);
    expect(step(10)).toBe(58);
    expect(step(30)).toBe(58);
    expect(minimumStepMs).toBe(58);
  });

  it("two-player: level is one shared meter driven by the combined score", () => {
    const base = playing("two");
    const state: GameState = {
      ...base,
      snakes: [
        { ...base.snakes[0], score: 20 },
        { ...base.snakes[1], score: 20 },
      ],
      food: { x: 14, y: 6 },
    };
    const next = tick(state, scripted(FAR));
    expect(next.level).toBe(2); // 20 + 30
  });

  it("the level and step time persist on later steps without a meal", () => {
    const state = playing(
      "one",
      { snakes: [{ ...playing().snakes[0], score: 40 }, playing().snakes[1]] },
      { x: 6, y: 14 },
    );
    const leveled = tick(state, scripted(FAR));
    expect(leveled.level).toBe(2);
    const later = ticks(leveled, 2);
    expect(later.level).toBe(2);
    expect(stepMs(later)).toBe(109);
  });

  it("the round's level is kept on the step that ends it", () => {
    const state = playing("one", {
      level: 3,
      snakes: [
        snake(
          [
            [5, 5],
            [6, 5],
            [6, 6],
            [5, 6],
            [4, 6],
          ],
          "down",
          100,
        ),
        playing().snakes[1],
      ],
    });
    const ended = tick(state, noRandom);
    expect(ended.screen).toBe("gameOver");
    expect(ended.level).toBe(3);
  });

  it("a new round restarts the level", () => {
    const state = { ...playing(), level: 4 };
    expect(nextRound(state, 0, scripted(FAR)).level).toBe(1);
  });
});

describe("collisions and round end", () => {
  it("single-player: running into its own body ends the round", () => {
    const state = playing("one", {
      snakes: [
        snake(
          [
            [5, 5],
            [6, 5],
            [6, 6],
            [5, 6],
            [4, 6],
          ],
          "down",
          20,
        ),
        playing().snakes[1],
      ],
    });
    const next = tick(state, noRandom);
    expect(next.screen).toBe("gameOver");
    expect(next.snakes[0].alive).toBe(false);
    expect(next.result).toEqual({ mode: "one", score: 20, beatBest: true });
  });

  it("moving into the cell its own tail is vacating is not a collision", () => {
    const loop = snake(
      [
        [5, 5],
        [6, 5],
        [6, 6],
        [5, 6],
      ],
      "down",
    );
    const state = playing("one", { snakes: [loop, playing().snakes[1]] });
    const next = tick(state, noRandom);
    expect(next.screen).toBe("playing");
    expect(cells(next.snakes[0])).toEqual([
      [5, 6],
      [5, 5],
      [6, 5],
      [6, 6],
    ]);
  });

  it("...except on a step where the snake grows", () => {
    const loop = snake(
      [
        [5, 5],
        [6, 5],
        [6, 6],
        [5, 6],
      ],
      "down",
    );
    const state = playing("one", {
      snakes: [loop, playing().snakes[1]],
      food: { x: 5, y: 6 },
    });
    const next = tick(state, noRandom);
    expect(next.screen).toBe("gameOver");
    expect(next.snakes[0].alive).toBe(false);
  });

  it("two-player: running into the other snake's body ends the round; the other wins", () => {
    const state = playing("two", {
      snakes: [
        snake(
          [
            [5, 5],
            [4, 5],
            [3, 5],
          ],
          "right",
        ),
        snake(
          [
            [7, 6],
            [6, 6],
            [6, 5],
            [6, 4],
          ],
          "right",
        ),
      ],
    });
    const next = tick(state, noRandom);
    expect(next.screen).toBe("gameOver");
    expect(next.snakes[0].alive).toBe(false);
    expect(next.snakes[1].alive).toBe(true);
    expect(next.result).toEqual({ mode: "two", winner: 1 });
    expect(next.matchWins).toEqual([0, 1]);
  });

  it("two-player: running into its own body ends the round; the other wins", () => {
    const state = playing("two", {
      snakes: [
        playing("two").snakes[0],
        snake(
          [
            [10, 10],
            [11, 10],
            [11, 11],
            [10, 11],
            [9, 11],
          ],
          "down",
        ),
      ],
    });
    const next = tick(state, noRandom);
    expect(next.result).toEqual({ mode: "two", winner: 0 });
    expect(next.matchWins).toEqual([1, 0]);
  });

  it("two-player: moving into the cell the opponent's tail is vacating is fatal", () => {
    const state = playing("two", {
      snakes: [
        snake(
          [
            [5, 5],
            [4, 5],
            [3, 5],
          ],
          "right",
        ),
        snake(
          [
            [6, 3],
            [6, 4],
            [6, 5],
          ],
          "up",
        ),
      ],
    });
    const next = tick(state, noRandom);
    expect(next.screen).toBe("gameOver");
    expect(next.snakes[0].alive).toBe(false);
    expect(next.result).toEqual({ mode: "two", winner: 1 });
  });

  it("the round ends for everyone the moment any snake dies: no snake moves on", () => {
    const blue = snake(
      [
        [7, 6],
        [6, 6],
        [6, 5],
        [6, 4],
      ],
      "right",
    );
    const state = playing("two", {
      snakes: [
        snake(
          [
            [5, 5],
            [4, 5],
            [3, 5],
          ],
          "right",
        ),
        blue,
      ],
    });
    const next = tick(state, noRandom);
    expect(next.snakes[1].body).toEqual(blue.body);
    expect(tick(next, noRandom)).toBe(next);
  });

  it("two-player: two heads entering the same cell is a draw, and no win is awarded", () => {
    const state = playing("two", {
      snakes: [
        snake(
          [
            [5, 5],
            [4, 5],
            [3, 5],
          ],
          "right",
        ),
        snake(
          [
            [7, 5],
            [8, 5],
            [9, 5],
          ],
          "left",
        ),
      ],
      matchWins: [2, 3],
    });
    const next = tick(state, noRandom);
    expect(next.screen).toBe("gameOver");
    expect(next.snakes[0].alive).toBe(false);
    expect(next.snakes[1].alive).toBe(false);
    expect(next.result).toEqual({ mode: "two", winner: null });
    expect(next.matchWins).toEqual([2, 3]);
  });

  it("two-player: heads swapping cells (crossing head-on) is a draw", () => {
    const state = playing("two", {
      snakes: [
        snake(
          [
            [5, 5],
            [4, 5],
            [3, 5],
          ],
          "right",
        ),
        snake(
          [
            [6, 5],
            [7, 5],
            [8, 5],
          ],
          "left",
        ),
      ],
    });
    const next = tick(state, noRandom);
    expect(next.result).toEqual({ mode: "two", winner: null });
    expect(next.matchWins).toEqual([0, 0]);
  });

  it("two-player: both snakes running into bodies on the same step is a draw", () => {
    const state = playing("two", {
      snakes: [
        snake(
          [
            [5, 5],
            [6, 5],
            [6, 6],
            [5, 6],
            [4, 6],
          ],
          "down",
        ),
        snake(
          [
            [15, 15],
            [16, 15],
            [16, 16],
            [15, 16],
            [14, 16],
          ],
          "down",
        ),
      ],
    });
    const next = tick(state, noRandom);
    expect(next.result).toEqual({ mode: "two", winner: null });
    expect(next.matchWins).toEqual([0, 0]);
  });

  it("single-player: the result reports beating the previous best, compared at round start", () => {
    const fed = (previousBest: number) =>
      tick(
        startGame(
          initialState(scripted(FAR)),
          "one",
          previousBest,
          scripted({ x: 6, y: 14 }),
        ),
        scripted(FAR),
      );
    const die = (state: GameState) =>
      tick(
        {
          ...state,
          snakes: [
            {
              ...state.snakes[0],
              body: [
                { x: 5, y: 5 },
                { x: 6, y: 5 },
                { x: 6, y: 6 },
                { x: 5, y: 6 },
                { x: 4, y: 6 },
              ],
              direction: "down",
            },
            state.snakes[1],
          ],
        },
        noRandom,
      ).result;
    expect(die(fed(0))).toEqual({ mode: "one", score: 10, beatBest: true });
    expect(die(fed(10))).toEqual({ mode: "one", score: 10, beatBest: false });
    expect(die(fed(30))).toEqual({ mode: "one", score: 10, beatBest: false });
  });
});

describe("turn acceptance and bounding", () => {
  it("a queued turn is played on the next step", () => {
    const state = queueDirection(playing(), 0, "up");
    expect(cells(tick(state, noRandom).snakes[0])[0]).toEqual([5, 13]);
  });

  it("a turn reversing into the neck is not accepted", () => {
    const state = playing();
    expect(queueDirection(state, 0, "left")).toBe(state);
  });

  it("repeating the current direction is not accepted", () => {
    const state = playing();
    expect(queueDirection(state, 0, "right")).toBe(state);
  });

  it("reversing or repeating the last accepted turn is not accepted", () => {
    const state = queueDirection(playing(), 0, "up");
    expect(queueDirection(state, 0, "down")).toBe(state);
    expect(queueDirection(state, 0, "up")).toBe(state);
    expect(state.queues[0]).toEqual(["up"]);
  });

  it("accepted turns are each played, in order, one per step", () => {
    let state = playing();
    for (const direction of ["up", "left", "down", "right"] as const) {
      state = queueDirection(state, 0, direction);
    }
    expect(state.queues[0]).toEqual(["up", "left", "down", "right"]);
    const heads: [number, number][] = [];
    for (let index = 0; index < 4; index += 1) {
      state = tick(state, noRandom);
      heads.push(cells(state.snakes[0])[0]);
    }
    expect(heads).toEqual([
      [5, 13],
      [4, 13],
      [4, 14],
      [5, 14],
    ]);
  });

  it("at the bound, further input is refused rather than an accepted turn discarded", () => {
    expect(maxQueuedTurns).toBe(4);
    let state = playing();
    for (const direction of ["up", "left", "down", "right"] as const) {
      state = queueDirection(state, 0, direction);
    }
    expect(queueDirection(state, 0, "up")).toBe(state);
    expect(state.queues[0]).toEqual(["up", "left", "down", "right"]);
  });

  it("once a queued turn is played, a new one is accepted again", () => {
    let state = playing();
    for (const direction of ["up", "left", "down", "right"] as const) {
      state = queueDirection(state, 0, direction);
    }
    state = tick(state, noRandom);
    expect(queueDirection(state, 0, "up").queues[0]).toEqual([
      "left",
      "down",
      "right",
      "up",
    ]);
  });

  it("two-player: each player has their own queue", () => {
    let state = playing("two");
    state = queueDirection(state, 1, "down");
    state = queueDirection(state, 0, "up");
    expect(state.queues).toEqual([["up"], ["down"]]);
    expect(queueDirection(state, 1, "up")).toBe(state);
    const next = tick(state, noRandom);
    expect(cells(next.snakes[0])[0]).toEqual([5, 13]);
    expect(cells(next.snakes[1])[0]).toEqual([15, 7]);
  });

  it("a new round clears queued turns", () => {
    const state = queueDirection(playing(), 0, "up");
    expect(nextRound(state, 0, scripted(FAR)).queues).toEqual([[], []]);
  });
});

describe("relative turns", () => {
  it("left and right are relative to the heading", () => {
    expect(turn(playing(), 0, "left").queues[0]).toEqual(["up"]);
    expect(turn(playing(), 0, "right").queues[0]).toEqual(["down"]);
    expect(turn(playing("two"), 1, "left").queues[1]).toEqual(["down"]);
    expect(turn(playing("two"), 1, "right").queues[1]).toEqual(["up"]);
  });

  it("a turn is relative to the last accepted turn: two quick lefts make a U-turn", () => {
    let state = turn(playing(), 0, "left");
    state = turn(state, 0, "left");
    expect(state.queues[0]).toEqual(["up", "left"]);
    state = tick(tick(state, noRandom), noRandom);
    expect(cells(state.snakes[0]).slice(0, 2)).toEqual([
      [4, 13],
      [5, 13],
    ]);
    expect(state.snakes[0].direction).toBe("left");
  });

  it("turns are bounded like any other input", () => {
    let state = playing();
    for (let index = 0; index < 6; index += 1) state = turn(state, 0, "left");
    expect(state.queues[0]).toEqual(["up", "left", "down", "right"]);
  });

  it("turns are inert outside active play", () => {
    const start = initialState(scripted(FAR));
    expect(turn(start, 0, "left")).toBe(start);
    const paused = pause(playing());
    expect(turn(paused, 0, "left")).toBe(paused);
    const over = { ...playing(), screen: "gameOver" as const };
    expect(turn(over, 0, "left")).toBe(over);
  });

  it("single-player: player two's turns are inert", () => {
    const state = playing("one");
    expect(turn(state, 1, "left")).toBe(state);
  });
});

describe("screen flow", () => {
  it("boots to the start screen, single-player, with no round started", () => {
    const state = initialState(scripted(FAR));
    expect(state.screen).toBe("start");
    expect(state.mode).toBe("one");
    expect(state.level).toBe(1);
    expect(state.matchWins).toEqual([0, 0]);
    expect(state.result).toBeNull();
    expect(roundStarted(state)).toBe(false);
  });

  it("starting a game plays a fresh round in the chosen mode", () => {
    const one = startGame(initialState(scripted(FAR)), "one", 0, scripted(FAR));
    expect(one.screen).toBe("playing");
    expect(one.mode).toBe("one");
    expect(roundStarted(one)).toBe(true);
    const two = startGame(initialState(scripted(FAR)), "two", 0, scripted(FAR));
    expect(two.mode).toBe("two");
  });

  it("a round counts as started on every screen after the first start", () => {
    const started = playing();
    expect(roundStarted(pause(started))).toBe(true);
    const over = tick(
      playing("one", {
        snakes: [
          snake(
            [
              [5, 5],
              [6, 5],
              [6, 6],
              [5, 6],
              [4, 6],
            ],
            "down",
          ),
          playing().snakes[1],
        ],
      }),
      noRandom,
    );
    expect(over.screen).toBe("gameOver");
    expect(roundStarted(over)).toBe(true);
    expect(roundStarted(pause(over))).toBe(true);
  });

  it("nothing advances outside play", () => {
    const start = initialState(scripted(FAR));
    expect(tick(start, noRandom)).toBe(start);
    const paused = pause(playing());
    expect(tick(paused, noRandom)).toBe(paused);
  });

  it("pausing from play goes to the menu; resuming returns exactly where play left off", () => {
    const state = queueDirection(ticks(playing("two"), 2), 0, "up");
    const paused = pause(state);
    expect(paused.screen).toBe("menu");
    const resumed = resume(paused);
    expect(resumed).toEqual(state);
  });

  it("pausing is available from game over, and resuming returns to the same result", () => {
    const over = tick(
      playing("one", {
        snakes: [
          snake(
            [
              [5, 5],
              [6, 5],
              [6, 6],
              [5, 6],
              [4, 6],
            ],
            "down",
          ),
          playing().snakes[1],
        ],
      }),
      noRandom,
    );
    expect(over.screen).toBe("gameOver");
    const paused = pause(over);
    expect(paused.screen).toBe("menu");
    const resumed = resume(paused);
    expect(resumed.screen).toBe("gameOver");
    expect(resumed.result).toEqual(over.result);
    expect(resumed.snakes).toEqual(over.snakes);
  });

  it("pausing does nothing from the start screen or the menu", () => {
    const start = initialState(scripted(FAR));
    expect(pause(start)).toBe(start);
    const paused = pause(playing());
    expect(pause(paused)).toBe(paused);
  });

  it("resuming does nothing unless paused", () => {
    const start = initialState(scripted(FAR));
    expect(resume(start)).toBe(start);
    const state = playing();
    expect(resume(state)).toBe(state);
  });

  it("starting a game from the menu discards the paused round and the match tally", () => {
    const paused = pause({ ...ticks(playing("two"), 2), matchWins: [3, 1] });
    const fresh = startGame(paused, "two", 0, scripted(FAR));
    expect(fresh.screen).toBe("playing");
    expect(fresh.matchWins).toEqual([0, 0]);
    expect(fresh.snakes).toEqual(playing("two").snakes);
  });

  it("the next round restarts snakes, scores and level, keeping the mode and match tally", () => {
    const state: GameState = {
      ...ticks(playing("two"), 2),
      matchWins: [2, 1],
      level: 3,
      screen: "gameOver",
    };
    const next = nextRound(state, 0, scripted(FAR));
    expect(next.screen).toBe("playing");
    expect(next.mode).toBe("two");
    expect(next.matchWins).toEqual([2, 1]);
    expect(next.level).toBe(1);
    expect(next.snakes).toEqual(playing("two").snakes);
  });

  it("two-player: the match tally counts round wins across rounds", () => {
    const redWins = (state: GameState) =>
      tick(
        {
          ...state,
          snakes: [
            state.snakes[0],
            snake(
              [
                [10, 10],
                [11, 10],
                [11, 11],
                [10, 11],
                [9, 11],
              ],
              "down",
            ),
          ],
        },
        noRandom,
      );
    let state = redWins(playing("two"));
    state = redWins(nextRound(state, 0, scripted(FAR)));
    expect(state.matchWins).toEqual([2, 0]);
  });
});

describe("transitions never mutate their input", () => {
  const frozenPlaying = () =>
    deepFreeze(queueDirection(playing("two", {}, { x: 6, y: 14 }), 1, "down"));

  const cases: [string, (state: GameState) => GameState][] = [
    ["startGame", (s) => startGame(s, "two", 5, scripted(FAR))],
    ["nextRound", (s) => nextRound(s, 5, scripted(FAR))],
    ["pause", (s) => pause(s)],
    ["resume", (s) => resume(pause(s))],
    ["queueDirection", (s) => queueDirection(s, 0, "up")],
    ["turn", (s) => turn(s, 1, "left")],
    ["tick (meal)", (s) => tick(s, scripted(FAR))],
    ["tick (move)", (s) => tick({ ...s, food: FAR }, noRandom)],
    [
      "tick (death)",
      (s) =>
        tick(
          {
            ...s,
            snakes: [
              s.snakes[0],
              snake(
                [
                  [10, 10],
                  [11, 10],
                  [11, 11],
                  [10, 11],
                  [9, 11],
                ],
                "down",
              ),
            ],
          },
          noRandom,
        ),
    ],
  ];

  it.each(cases)("%s", (_name, transition) => {
    const state = frozenPlaying();
    const before = structuredClone(state);
    const next = transition(state);
    expect(state).toEqual(before);
    expect(next).not.toBe(state);
  });

  it("a deep-frozen state can be ticked repeatedly", () => {
    let state = deepFreeze(
      startGame(initialState(scripted(FAR)), "one", 0, scripted(FAR)),
    );
    for (let index = 0; index < 30; index += 1) {
      state = deepFreeze(tick(state, noRandom));
    }
    expect(state.snakes[0].body).toHaveLength(3);
  });
});
