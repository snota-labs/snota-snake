// Canvas rendering (DESIGN.md → State & render flow, decision 2): a pure
// derivation of what to draw from state, plus a thin painter that executes
// it on the 2D context. Only the derivation is unit-tested; the painter is
// deliberately kept free of decisions.

import { foodColor, playerColors } from "./config";
import type { Cell, GameState, PlayerIndex } from "./game-logic";
import { activeSnakes, gridSize, roundStarted } from "./game-logic";

/** One rounded, glowing cell. `role`/`player` say what it is, for tests. */
export type CellCommand = Readonly<{
  kind: "cell";
  role: "food" | "head" | "body";
  /** Set for snake cells, absent for food. */
  player?: PlayerIndex;
  cell: Cell;
  fill: string;
  glow: string;
}>;

/** The empty board: background gradient and grid, `gridSize` cells a side. */
export type BoardCommand = Readonly<{ kind: "board" }>;

/** Draw commands, in paint order. The board always comes first. */
export type DrawCommand = BoardCommand | CellCommand;

/**
 * What to draw for `state`: the board alone before the first round has
 * started, then the food, then each active snake head-first in its player
 * colour.
 */
export function computeDrawCommands(state: GameState): DrawCommand[] {
  const commands: DrawCommand[] = [{ kind: "board" }];
  if (!roundStarted(state)) return commands;

  commands.push({
    kind: "cell",
    role: "food",
    cell: state.food,
    fill: foodColor.fill,
    glow: foodColor.glow,
  });

  activeSnakes(state).forEach((snake, index) => {
    const player = index as PlayerIndex;
    const colors = playerColors[player];
    snake.body.forEach((cell, position) => {
      const head = position === 0;
      commands.push({
        kind: "cell",
        role: head ? "head" : "body",
        player,
        cell,
        fill: head ? colors.head : colors.color,
        glow: head ? colors.headGlow : colors.glow,
      });
    });
  });

  return commands;
}

// ---------- painter ----------

// Board design constants. Kept here rather than in config.ts: config.ts owns
// colours that identify the deployment or carry gameplay meaning (theme,
// player identity, food); these are pure board styling with no other copy,
// like the #111827 design stops in styles.css.
const boardGradientStart = "#13242a";
const boardGradientEnd = "#1d332b";
const gridLineColor = "rgba(255,255,255,0.045)";

/**
 * Paints `commands` onto `context`, sized `width` × `height` (the canvas's
 * backing-store size). Clears first. Untested by design: no decisions here.
 */
export function paint(
  context: CanvasRenderingContext2D,
  commands: readonly DrawCommand[],
  width: number,
  height: number,
) {
  const cellSize = width / gridSize;
  context.clearRect(0, 0, width, height);
  for (const command of commands) {
    if (command.kind === "board") {
      paintBoard(context, cellSize, width, height);
    } else {
      paintCell(context, command, cellSize);
    }
  }
}

function paintBoard(
  context: CanvasRenderingContext2D,
  cellSize: number,
  width: number,
  height: number,
) {
  const gradient = context.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, boardGradientStart);
  gradient.addColorStop(1, boardGradientEnd);
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);

  context.strokeStyle = gridLineColor;
  context.lineWidth = 1;
  for (let index = 1; index < gridSize; index += 1) {
    const offset = index * cellSize;
    context.beginPath();
    context.moveTo(offset, 0);
    context.lineTo(offset, height);
    context.moveTo(0, offset);
    context.lineTo(width, offset);
    context.stroke();
  }
}

function paintCell(
  context: CanvasRenderingContext2D,
  { cell, fill, glow }: CellCommand,
  size: number,
) {
  const padding = Math.max(4, size * 0.12);
  const x = cell.x * size + padding;
  const y = cell.y * size + padding;
  const length = size - padding * 2;
  const radius = Math.max(6, length * 0.25);

  context.shadowColor = glow;
  context.shadowBlur = 12;
  context.fillStyle = fill;
  roundedRect(context, x, y, length, length, radius);
  context.fill();
  context.shadowBlur = 0;
}

function roundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
}
