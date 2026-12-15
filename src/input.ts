// Input shell (DESIGN.md → Architecture at a glance): turns raw keyboard,
// pointer, touch and swipe events into commands, and detects the input
// presentation. No game rules: whether a command applies is the core's call.
import type { Dom } from "./dom";
import type {
  Direction,
  Mode,
  PlayerIndex,
  Screen,
  TurnSide,
} from "./game-logic";
import type { InputMode } from "./storage";

export type Command =
  | { kind: "direction"; player: PlayerIndex; direction: Direction }
  | { kind: "turn"; player: PlayerIndex; side: TurnSide }
  | { kind: "start"; mode: Mode }
  | { kind: "continue" }
  | { kind: "nextRound" }
  | { kind: "pause" }
  | { kind: "inputMode"; mode: InputMode };

/** What the key handling needs to know about the game: its screen and mode. */
export type InputContext = Readonly<{ screen: Screen; mode: Mode }>;

/** The hover/pointer query whose match selects the keyboard presentation. */
export const keyboardPresentationQuery = "(hover: hover) and (pointer: fine)";

/**
 * A phone held sideways: too short for the board and controls, so the app
 * asks to be turned upright and play waits. Copied in styles.css.
 */
export const uprightPromptQuery =
  "(orientation: landscape) and (max-height: 500px) and (pointer: coarse)";

/** A swipe shorter than this, in CSS pixels on both axes, is a tap: no turn. */
export const swipeThresholdPx = 24;

const arrowKeys: Record<string, Direction> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
};

const wasdKeys: Record<string, Direction> = {
  w: "up",
  W: "up",
  s: "down",
  S: "down",
  a: "left",
  A: "left",
  d: "right",
  D: "right",
};

/**
 * What a keydown means. `null`: not ours, leave the default alone. Otherwise
 * the default is prevented and `command`, if any, is sent. Enter and Space on
 * a focused control are the control's own: its native activation clicks it,
 * so the screen's shortcut doesn't also fire.
 */
export function keyAction(
  key: string,
  context: InputContext,
  onFocusedControl = false,
): { command?: Command } | null {
  const { screen, mode } = context;
  if ((key === "Enter" || key === " ") && onFocusedControl) return null;
  if (key === "Escape") {
    return screen === "playing" || screen === "gameOver"
      ? { command: { kind: "pause" } }
      : null;
  }
  if (screen === "start" || screen === "menu") {
    if (screen === "menu" && (key === "Enter" || key === " "))
      return { command: { kind: "continue" } };
    if (key === "1") return { command: { kind: "start", mode: "one" } };
    if (key === "2") return { command: { kind: "start", mode: "two" } };
    return null;
  }
  if (key === " ")
    return screen === "gameOver" ? { command: { kind: "nextRound" } } : {};
  if (key === "Enter")
    return screen === "gameOver" ? { command: { kind: "nextRound" } } : null;
  if (key in arrowKeys)
    return {
      command: { kind: "direction", player: 0, direction: arrowKeys[key] },
    };
  if (key in wasdKeys)
    return {
      command: {
        kind: "direction",
        player: mode === "two" ? 1 : 0,
        direction: wasdKeys[key],
      },
    };
  return null;
}

/** The compass direction of a swipe by (dx, dy), or null if it is too short. */
export function swipeDirection(dx: number, dy: number): Direction | null {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < swipeThresholdPx) return null;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? "right" : "left";
  return dy > 0 ? "down" : "up";
}

type InputNodes = Pick<
  Dom,
  | "canvas"
  | "startButtons"
  | "inputModeButtons"
  | "continueButton"
  | "menuButtons"
  | "turnButtons"
  | "overlayPrimaryButtons"
  | "overlayMenuButtons"
>;

/**
 * Listens on `nodes` and their window, sending each input's command to
 * `send`. `context` is read at each key press.
 */
export function bindInput(
  nodes: InputNodes,
  context: () => InputContext,
  send: (command: Command) => void,
) {
  const win = nodes.canvas.ownerDocument.defaultView!;

  win.addEventListener("keydown", (event) => {
    const doc = nodes.canvas.ownerDocument;
    const target = event.target;
    const onFocusedControl =
      target instanceof win.Element &&
      target !== doc.body &&
      target !== doc.documentElement;
    const action = keyAction(event.key, context(), onFocusedControl);
    if (!action) return;
    event.preventDefault();
    if (action.command) send(action.command);
  });

  let swipeStart: { x: number; y: number } | null = null;
  nodes.canvas.addEventListener("pointerdown", (event) => {
    swipeStart = { x: event.clientX, y: event.clientY };
  });
  nodes.canvas.addEventListener("pointerup", (event) => {
    if (!swipeStart) return;
    const direction = swipeDirection(
      event.clientX - swipeStart.x,
      event.clientY - swipeStart.y,
    );
    swipeStart = null;
    if (direction) send({ kind: "direction", player: 0, direction });
  });

  const onClick = (buttons: HTMLButtonElement[], command: Command) => {
    for (const button of buttons) {
      button.addEventListener("click", () => send(command));
    }
  };
  for (const button of nodes.startButtons) {
    const mode = button.dataset.startMode;
    if (mode) onClick([button], { kind: "start", mode: mode as Mode });
  }
  for (const button of nodes.inputModeButtons) {
    onClick([button], {
      kind: "inputMode",
      mode: button.dataset.inputChoice as InputMode,
    });
  }
  onClick([nodes.continueButton], { kind: "continue" });
  onClick(nodes.menuButtons, { kind: "pause" });
  onClick(nodes.overlayPrimaryButtons, { kind: "nextRound" });
  onClick(nodes.overlayMenuButtons, { kind: "pause" });

  for (const button of nodes.turnButtons) {
    const command: Command = {
      kind: "turn",
      player: Number(button.dataset.player) as PlayerIndex,
      side: button.dataset.turn as TurnSide,
    };
    button.addEventListener("pointerdown", (event) => {
      // No focus, no text selection or zoom from rapid taps; the turn is
      // sent on press, not on release.
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      send(command);
    });
    // Enter or Space on a focused turn control: native activation clicks it
    // with detail 0. A pointer press's own click (detail >= 1) is skipped, as
    // pointerdown already turned.
    button.addEventListener("click", (event) => {
      if (event.detail === 0) send(command);
    });
  }
}

/**
 * The detected input presentation, from the hover/pointer media query.
 * `onChange` gets the new one whenever the device changes mid-session.
 */
export function detectInputPresentation(
  win: Window,
  onChange: (mode: InputMode) => void,
): InputMode {
  const query = win.matchMedia(keyboardPresentationQuery);
  const current = (): InputMode => (query.matches ? "keyboard" : "touch");
  query.addEventListener("change", () => onChange(current()));
  return current();
}
