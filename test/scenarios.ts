// Shared game situations, built only from the harness's black-box inputs.
// Start positions (from the Requirements' "fixed position and heading"):
// player one (red) occupies (5,14) (4,14) (3,14) heading right; player two
// (blue) occupies (15,6) (16,6) (17,6) heading left.
import { type App, type BootOptions, bootApp, type Cell } from "./harness";

/** A cell neither snake reaches in any scenario below. */
export const FAR = { x: 20, y: 20 };

/** Boots and starts a single-player round with food placed at `food`. */
export function startOnePlayer(
  options: BootOptions = {},
  food: Cell = FAR,
): App {
  const app = bootApp(options);
  app.queueFood(food);
  app.press("1");
  return app;
}

/** Boots and starts a two-player round with food placed at `food`. */
export function startTwoPlayer(
  options: BootOptions = {},
  food: Cell = FAR,
): App {
  const app = bootApp(options);
  app.queueFood(food);
  app.press("2");
  return app;
}

/**
 * Single-player: eats twice along row 14, then turns up, left, down into its
 * own body, ending the round with a score of 20.
 */
export function onePlayerDiesOnOwnBody(app: App) {
  app.queueFood({ x: 7, y: 14 }, FAR);
  // The round's food must already be at (6,14).
  app.step(2);
  app.press("ArrowUp");
  app.step();
  app.press("ArrowLeft");
  app.step();
  app.press("ArrowDown");
  app.step();
}

/**
 * Two-player, from a fresh round: red turns up column 5 and crosses row 6
 * just ahead of blue, which runs into red's body on step 10. Red wins.
 */
export function redWinsRound(app: App) {
  app.press("ArrowUp");
  app.step(10);
}

/**
 * Two-player, from a fresh round: blue turns down column 15 and crosses row
 * 14 just ahead of red, which runs into blue's body on step 10. Blue wins.
 */
export function blueWinsRound(app: App) {
  app.press("s");
  app.step(10);
}

/** Two-player, from a fresh round: both heads enter (14,14) on step 9. */
export function drawRound(app: App) {
  app.press("s");
  app.step(8);
  app.press("a");
  app.step();
}
