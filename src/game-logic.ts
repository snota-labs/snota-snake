// Pure game core (DESIGN.md → Core surface). Game rules, screen flow and
// gameplay tuning live here; no DOM, canvas, storage, clock or global
// randomness. Every transition takes a state and returns a new one without
// touching its input; a transition that doesn't apply returns its input
// unchanged (the same object), so callers can tell a no-op by identity.

// ---------- tuning ----------

/** The board is gridSize × gridSize cells and wraps at every edge. */
export const gridSize = 21;
/** Step interval at level 1. */
export const baseStepMs = 116;
/** How much shorter the step gets per level above 1. */
export const speedupPerLevelMs = 7;
/** The step interval never drops below this. */
export const minimumStepMs = 58;
export const pointsPerFood = 10;
/** The level rises by one every pointsPerLevel points (combined, in two-player). */
export const pointsPerLevel = 50;
/**
 * Bound on accepted-but-unplayed turns per player. At the bound further input
 * is refused rather than an accepted turn discarded: a turn the player already
 * committed to must never be silently dropped. 4 covers the 2-3 deliberate
 * turns a human can land inside one step (58-116 ms) with headroom, while
 * capping stale queued input at 4 steps (<0.5 s at top speed).
 */
export const maxQueuedTurns = 4;

// ---------- types ----------

export type Direction = "up" | "down" | "left" | "right";
export type TurnSide = "left" | "right";
export type PlayerIndex = 0 | 1;
export type Mode = "one" | "two";
export type Screen = "start" | "menu" | "playing" | "gameOver";
/** A source of uniform numbers in [0, 1), like Math.random. */
export type Random = () => number;

export type Cell = Readonly<{ x: number; y: number }>;

export type Snake = Readonly<{
  /** Head first. */
  body: readonly Cell[];
  direction: Direction;
  score: number;
  alive: boolean;
}>;

export type RoundResult =
  | Readonly<{ mode: "one"; score: number; beatBest: boolean }>
  /** `winner` is null for a draw. */
  | Readonly<{ mode: "two"; winner: PlayerIndex | null }>;

export type GameState = Readonly<{
  mode: Mode;
  screen: Screen;
  /** The screen `resume` returns to; meaningful while `screen` is "menu". */
  pausedFrom: "playing" | "gameOver";
  /** Both snakes always exist; only player one's is active in single-player. */
  snakes: readonly [Snake, Snake];
  food: Cell;
  level: number;
  /** Accepted-but-unplayed turns per player, oldest first. */
  queues: readonly [readonly Direction[], readonly Direction[]];
  /** Round wins per player in the current two-player match. */
  matchWins: readonly [number, number];
  /** The best score when the round started, for the game-over result. */
  bestAtRoundStart: number;
  /** The last round's result; null until a round has ended. */
  result: RoundResult | null;
}>;

// ---------- rules data ----------

const startSnakes: readonly [Snake, Snake] = [
  {
    body: [
      { x: 5, y: 14 },
      { x: 4, y: 14 },
      { x: 3, y: 14 },
    ],
    direction: "right",
    score: 0,
    alive: true,
  },
  {
    body: [
      { x: 15, y: 6 },
      { x: 16, y: 6 },
      { x: 17, y: 6 },
    ],
    direction: "left",
    score: 0,
    alive: true,
  },
];

const directionVectors: Record<Direction, Cell> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const opposite: Record<Direction, Direction> = {
  up: "down",
  down: "up",
  left: "right",
  right: "left",
};

const turns: Record<Direction, Record<TurnSide, Direction>> = {
  up: { left: "left", right: "right" },
  right: { left: "up", right: "down" },
  down: { left: "right", right: "left" },
  left: { left: "down", right: "up" },
};

// ---------- queries ----------

/** The snakes in play: player one's alone in single-player, both in two-player. */
export function activeSnakes(state: GameState): readonly Snake[] {
  return state.mode === "two" ? state.snakes : [state.snakes[0]];
}

/** Whether a round has ever started, i.e. there is a board to draw. */
export function roundStarted(state: GameState): boolean {
  return state.screen !== "start";
}

/** The step interval for the current level, in ms. */
export function stepMs(state: GameState): number {
  return Math.max(
    minimumStepMs,
    baseStepMs - (state.level - 1) * speedupPerLevelMs,
  );
}

export function wrap(cell: Cell): Cell {
  return {
    x: (cell.x + gridSize) % gridSize,
    y: (cell.y + gridSize) % gridSize,
  };
}

// ---------- transitions ----------

/** The state at boot: start screen, single-player, food already placed. */
export function initialState(random: Random): GameState {
  const base: GameState = {
    mode: "one",
    screen: "start",
    pausedFrom: "playing",
    snakes: startSnakes,
    food: { x: 0, y: 0 },
    level: 1,
    queues: [[], []],
    matchWins: [0, 0],
    bestAtRoundStart: 0,
    result: null,
  };
  return { ...base, food: placeFood(base, random) };
}

/**
 * Starts a fresh game in `mode`, from any screen: resets the match tally and
 * starts a round. `previousBest` is the best score now, which the round's
 * single-player result compares against.
 */
export function startGame(
  state: GameState,
  mode: Mode,
  previousBest: number,
  random: Random,
): GameState {
  return newRound({ ...state, mode, matchWins: [0, 0] }, previousBest, random);
}

/** Starts the next round of the current game, keeping mode and match tally. */
export function nextRound(
  state: GameState,
  previousBest: number,
  random: Random,
): GameState {
  return newRound(state, previousBest, random);
}

/** Pauses to the menu, from play or from game over. */
export function pause(state: GameState): GameState {
  if (state.screen !== "playing" && state.screen !== "gameOver") return state;
  return { ...state, screen: "menu", pausedFrom: state.screen };
}

/** Returns from the menu to the screen paused from. */
export function resume(state: GameState): GameState {
  if (state.screen !== "menu") return state;
  return { ...state, screen: state.pausedFrom };
}

/**
 * Queues `direction` for `player`, unless it reverses or repeats the last
 * accepted direction (the newest queued one, else the current heading), or
 * the queue is full. Applies on any screen; a new round clears the queues.
 */
export function queueDirection(
  state: GameState,
  player: PlayerIndex,
  direction: Direction,
): GameState {
  const queue = state.queues[player];
  const last = lastAccepted(state, player);
  if (direction === opposite[last] || direction === last) return state;
  if (queue.length >= maxQueuedTurns) return state;
  return withQueue(state, player, [...queue, direction]);
}

/**
 * Turns `player` to `side` of the last accepted direction, so two quick
 * turns the same way make a U-turn. Inert outside play and for a player
 * not in the game.
 */
export function turn(
  state: GameState,
  player: PlayerIndex,
  side: TurnSide,
): GameState {
  if (state.screen !== "playing" || (state.mode === "one" && player === 1))
    return state;
  return queueDirection(
    state,
    player,
    turns[lastAccepted(state, player)][side],
  );
}

/**
 * Advances play by one step: each active snake takes its next queued turn
 * and moves. If any snake dies the round ends for everyone, nothing moves,
 * and the result is recorded. Otherwise a snake reaching the food grows and
 * scores, the level follows the (combined) score, and food is placed anew.
 */
export function tick(state: GameState, random: Random): GameState {
  if (state.screen !== "playing") return state;

  const active = activeSnakes(state);
  const queues = [...state.queues] as [Direction[], Direction[]];
  const planned = active.map((snake, index) => {
    const player = index as PlayerIndex;
    const [next, ...rest] = state.queues[player];
    queues[player] = rest;
    const direction = next ?? snake.direction;
    const vector = directionVectors[direction];
    const head = snake.body[0];
    const nextHead = wrap({ x: head.x + vector.x, y: head.y + vector.y });
    return {
      player,
      snake: { ...snake, direction },
      nextHead,
      willEat: sameCell(nextHead, state.food),
    };
  });

  const dead = new Set<PlayerIndex>();
  for (const plan of planned) {
    for (const other of planned) {
      if (other !== plan && sameCell(plan.nextHead, other.nextHead)) {
        dead.add(plan.player);
      }
    }
    for (const other of planned) {
      // A snake's own tail moves out of the way unless it grows this step;
      // an opponent's tail is still there when the move is judged.
      const body =
        other.player === plan.player && !plan.willEat
          ? other.snake.body.slice(0, -1)
          : other.snake.body;
      if (body.some((cell) => sameCell(cell, plan.nextHead))) {
        dead.add(plan.player);
      }
    }
  }

  const snakes = [...state.snakes] as [Snake, Snake];
  for (const plan of planned) {
    snakes[plan.player] = dead.has(plan.player)
      ? { ...plan.snake, alive: false }
      : plan.snake;
  }

  if (dead.size > 0) {
    const ended = { ...state, snakes, queues };
    return {
      ...ended,
      screen: "gameOver",
      matchWins: tallied(ended),
      result: roundResult(ended),
    };
  }

  let ate = false;
  for (const plan of planned) {
    const body = [plan.nextHead, ...plan.snake.body];
    if (plan.willEat) {
      ate = true;
      snakes[plan.player] = {
        ...plan.snake,
        body,
        score: plan.snake.score + pointsPerFood,
      };
    } else {
      snakes[plan.player] = { ...plan.snake, body: body.slice(0, -1) };
    }
  }

  const moved: GameState = { ...state, snakes, queues };
  if (!ate) return moved;
  const level = Math.floor(totalScore(moved) / pointsPerLevel) + 1;
  return { ...moved, level, food: placeFood(moved, random) };
}

// ---------- helpers ----------

function newRound(
  state: GameState,
  previousBest: number,
  random: Random,
): GameState {
  const reset: GameState = {
    ...state,
    screen: "playing",
    snakes: startSnakes,
    queues: [[], []],
    level: 1,
    bestAtRoundStart: previousBest,
  };
  return { ...reset, food: placeFood(reset, random) };
}

/**
 * Draw protocol, part of the Boot contract: two draws per try, x then y,
 * retried while the cell is on an active snake.
 */
function placeFood(state: GameState, random: Random): Cell {
  const occupied = activeSnakes(state);
  for (;;) {
    const x = Math.floor(random() * gridSize);
    const y = Math.floor(random() * gridSize);
    const candidate = { x, y };
    if (
      !occupied.some((snake) =>
        snake.body.some((cell) => sameCell(cell, candidate)),
      )
    )
      return candidate;
  }
}

function lastAccepted(state: GameState, player: PlayerIndex): Direction {
  const queue = state.queues[player];
  return queue[queue.length - 1] ?? state.snakes[player].direction;
}

function withQueue(
  state: GameState,
  player: PlayerIndex,
  queue: readonly Direction[],
): GameState {
  const queues: [readonly Direction[], readonly Direction[]] = [
    ...state.queues,
  ];
  queues[player] = queue;
  return { ...state, queues };
}

function totalScore(state: GameState): number {
  return activeSnakes(state).reduce((sum, snake) => sum + snake.score, 0);
}

function roundWinner(state: GameState): PlayerIndex | null {
  const [one, two] = state.snakes;
  if (one.alive === two.alive) return null;
  return one.alive ? 0 : 1;
}

function roundResult(state: GameState): RoundResult {
  if (state.mode === "two") return { mode: "two", winner: roundWinner(state) };
  const score = state.snakes[0].score;
  return { mode: "one", score, beatBest: score > state.bestAtRoundStart };
}

function tallied(state: GameState): readonly [number, number] {
  if (state.mode !== "two") return state.matchWins;
  const winner = roundWinner(state);
  if (winner === null) return state.matchWins;
  const wins: [number, number] = [...state.matchWins];
  wins[winner] += 1;
  return wins;
}

function sameCell(a: Cell, b: Cell): boolean {
  return a.x === b.x && a.y === b.y;
}
