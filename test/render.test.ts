// Render unit tests: what would be drawn (DESIGN.md → Implementation Plan →
// Testing approach, Render unit row). Asserts on draw commands, not pixels.
import { describe, expect, it } from "vitest";
import { foodColor, playerColors } from "../src/config";
import {
  type Cell,
  type GameState,
  gridSize,
  initialState,
  type Mode,
  pause,
  startGame,
} from "../src/game-logic";
import {
  type CellCommand,
  computeDrawCommands,
  type DrawCommand,
} from "../src/render";

/** Places food on `cell` (two draws, x then y), then fails on any more. */
function foodAt(cell: Cell) {
  const values = [(cell.x + 0.5) / gridSize, (cell.y + 0.5) / gridSize];
  return () => {
    const value = values.shift();
    if (value === undefined) throw new Error("unexpected random draw");
    return value;
  };
}

const FOOD: Cell = { x: 10, y: 0 };

function started(mode: Mode): GameState {
  return startGame(initialState(foodAt(FOOD)), mode, 0, foodAt(FOOD));
}

function cells(commands: DrawCommand[]): CellCommand[] {
  return commands.filter((command) => command.kind === "cell");
}

function snakeCells(commands: DrawCommand[], player: 0 | 1): CellCommand[] {
  return cells(commands).filter((command) => command.player === player);
}

describe("computeDrawCommands", () => {
  it("draws the board only before the first round", () => {
    expect(computeDrawCommands(initialState(foodAt(FOOD)))).toEqual([
      { kind: "board" },
    ]);
  });

  it("draws the board first, then food, then snakes, once a round has started", () => {
    const commands = computeDrawCommands(started("one"));
    expect(commands[0]).toEqual({ kind: "board" });
    expect(commands.filter((command) => command.kind === "board")).toHaveLength(
      1,
    );
    expect(commands[1]).toMatchObject({ kind: "cell", role: "food" });
  });

  it("keeps drawing the final board behind the game-over result", () => {
    const state: GameState = { ...started("two"), screen: "gameOver" };
    const commands = computeDrawCommands(state);
    expect(cells(commands).filter((c) => c.role === "food")).toHaveLength(1);
    expect(snakeCells(commands, 0)).toHaveLength(3);
    expect(snakeCells(commands, 1)).toHaveLength(3);
  });

  it("keeps drawing the game behind the menu", () => {
    const commands = computeDrawCommands(pause(started("two")));
    expect(snakeCells(commands, 0).length).toBeGreaterThan(0);
    expect(snakeCells(commands, 1).length).toBeGreaterThan(0);
  });

  it("draws the food on its cell in the food colours", () => {
    const state = started("one");
    const food = cells(computeDrawCommands(state)).filter(
      (command) => command.role === "food",
    );
    expect(food).toEqual([
      {
        kind: "cell",
        role: "food",
        cell: state.food,
        fill: foodColor.fill,
        glow: foodColor.glow,
      },
    ]);
  });

  it("draws one snake in single-player, in player one's colour", () => {
    const state = started("one");
    const commands = computeDrawCommands(state);
    expect(snakeCells(commands, 1)).toEqual([]);
    const snake = snakeCells(commands, 0);
    expect(snake.map((command) => command.cell)).toEqual(state.snakes[0].body);
    for (const command of snake.slice(1)) {
      expect(command).toMatchObject({
        role: "body",
        fill: playerColors[0].color,
        glow: playerColors[0].glow,
      });
    }
  });

  it("draws two snakes in two-player, each in its player colour", () => {
    const state = started("two");
    const commands = computeDrawCommands(state);
    for (const player of [0, 1] as const) {
      const snake = snakeCells(commands, player);
      expect(snake.map((command) => command.cell)).toEqual(
        state.snakes[player].body,
      );
      for (const command of snake.slice(1)) {
        expect(command).toMatchObject({
          role: "body",
          fill: playerColors[player].color,
          glow: playerColors[player].glow,
        });
      }
    }
    expect(playerColors[0].color).not.toBe(playerColors[1].color);
  });

  it("draws each head distinctly from its body", () => {
    const state = started("two");
    const commands = computeDrawCommands(state);
    for (const player of [0, 1] as const) {
      const [head, ...body] = snakeCells(commands, player);
      expect(head).toEqual({
        kind: "cell",
        role: "head",
        player,
        cell: state.snakes[player].body[0],
        fill: playerColors[player].head,
        glow: playerColors[player].headGlow,
      });
      for (const command of body) {
        expect(command.fill).not.toBe(head.fill);
      }
    }
  });
});
