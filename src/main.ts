import "./styles.css";
import { mountDom } from "./dom";
import * as core from "./game-logic";
import {
  bindInput,
  type Command,
  detectInputPresentation,
  uprightPromptQuery,
} from "./input";
import { computeDrawCommands, paint } from "./render";
import {
  getBest,
  getInputMode,
  setBestIfHigher,
  setInputMode,
} from "./storage";

const dom = mountDom(document.querySelector<HTMLDivElement>("#app")!);
const context = dom.canvas.getContext("2d")!;
let inputModeOverride = getInputMode();
let detectedInputMode = detectInputPresentation(window, (mode) => {
  detectedInputMode = mode;
  // A device change can hide the focused control (e.g. Menu in two-player).
  if (inputModeOverride === null) dom.clearFocus();
  applyInputMode();
});

applyInputMode();
// Turning a phone sideways covers the game with a prompt (styles.css), so
// pause, and ignore input until it is upright again.
const sideways = window.matchMedia(uprightPromptQuery);
dom.setCovered(sideways.matches);
sideways.addEventListener("change", () => {
  dom.setCovered(sideways.matches);
  if (sideways.matches && state.screen === "playing") showMenuScreen();
});
let state: core.GameState = core.initialState(Math.random);
let best = getBest();
// Step timing (DESIGN.md → Core surface → Time). All times are rAF timestamps.
/** When the last step ran; -Infinity makes a new round's first step due on the next frame. */
let lastStep = -Infinity;
/** The timestamp of the most recent frame. */
let lastFrame = 0;
/** How far into the current step play was when it was paused. */
let pausedElapsed = 0;
/** Set on resume: the next frame re-bases `lastStep` so this much of the step has elapsed. */
let pendingRebase: number | null = null;

dom.setIosInstallNoteVisible(shouldShowIosInstallNote());
dom.updateHud(state, best);
draw();
requestAnimationFrame(loop);
bindInput(dom, () => state, dispatch);

function dispatch(command: Command) {
  if (sideways.matches) return;
  switch (command.kind) {
    case "direction":
      state = core.queueDirection(state, command.player, command.direction);
      break;
    case "turn":
      state = core.turn(state, command.player, command.side);
      break;
    case "start":
      startGame(command.mode);
      break;
    case "continue":
      continueGame();
      break;
    case "nextRound":
      startNextRound();
      break;
    case "pause":
      showMenuScreen();
      break;
    case "inputMode":
      inputModeOverride = command.mode;
      setInputMode(command.mode);
      applyInputMode();
      break;
  }
}

function loop(time: number) {
  lastFrame = time;
  if (pendingRebase !== null) {
    lastStep = time - pendingRebase;
    pendingRebase = null;
  }
  if (state.screen === "playing" && time - lastStep >= core.stepMs(state)) {
    tick();
    lastStep = time;
  }

  draw();
  requestAnimationFrame(loop);
}

function tick() {
  const scoreBefore = state.snakes[0].score;
  state = core.tick(state, Math.random);
  const score = state.snakes[0].score;
  if (score !== scoreBefore) {
    best = setBestIfHigher(score, { mode: state.mode, best });
  }
  if (state.screen === "gameOver") dom.showResult(state);
  dom.updateHud(state, best);
}

function draw() {
  paint(
    context,
    computeDrawCommands(state),
    dom.canvas.width,
    dom.canvas.height,
  );
}

function startNextRound() {
  state = core.nextRound(state, best, Math.random);
  startStepTiming();
  dom.setOverlayVisible(false);
  dom.updateHud(state, best);
}

function startGame(mode: core.Mode) {
  state = core.startGame(state, mode, best, Math.random);
  startStepTiming();
  dom.setOverlayVisible(false);
  dom.updateHud(state, best);
}

/** A new round's first step falls due on the next frame. */
function startStepTiming() {
  lastStep = -Infinity;
  pendingRebase = null;
}

function showMenuScreen() {
  const paused = core.pause(state);
  if (paused === state) return;
  if (state.screen === "playing") {
    // Resumed but not yet re-based by a frame: the step is where it was.
    pausedElapsed = pendingRebase ?? lastFrame - lastStep;
    pendingRebase = null;
  }
  state = paused;
  dom.setOverlayVisible(false);
  dom.updateHud(state, best);
}

function continueGame() {
  const resumed = core.resume(state);
  if (resumed === state) return;
  state = resumed;
  if (state.screen === "playing") pendingRebase = pausedElapsed;
  dom.setOverlayVisible(state.screen === "gameOver");
  dom.updateHud(state, best);
}

function applyInputMode() {
  dom.showInputMode(inputModeOverride ?? detectedInputMode);
}

function shouldShowIosInstallNote() {
  const platform = navigator.platform || "";
  const userAgent = navigator.userAgent || "";
  const isIos =
    /iPad|iPhone|iPod/.test(userAgent) ||
    (platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  return isIos && !isStandalone;
}
