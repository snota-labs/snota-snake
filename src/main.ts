import "./styles.css";
import { mountDom } from "./dom";
import * as core from "./game-logic";
import { bindInput, type Command, detectInputPresentation } from "./input";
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
  applyInputMode();
});

stripModeQuery();
applyInputMode();
let state: core.GameState = core.initialState(Math.random);
let best = getBest();
let lastTick = 0;

dom.setIosInstallNoteVisible(shouldShowIosInstallNote());
dom.updateHud(state, best);
draw();
requestAnimationFrame(loop);
bindInput(dom, () => state, dispatch);

function dispatch(command: Command) {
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
  if (state.screen === "playing" && time - lastTick >= core.stepMs(state)) {
    tick();
    lastTick = time;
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
  lastTick = 0;
  dom.setOverlayVisible(false);
  dom.updateHud(state, best);
}

function startGame(mode: core.Mode) {
  state = core.startGame(state, mode, best, Math.random);
  lastTick = 0;
  dom.setOverlayVisible(false);
  dom.updateHud(state, best);
}

function showMenuScreen() {
  const paused = core.pause(state);
  if (paused === state) return;
  state = paused;
  dom.setOverlayVisible(false);
  dom.updateHud(state, best);
}

function continueGame() {
  const resumed = core.resume(state);
  if (resumed === state) return;
  state = resumed;
  lastTick = 0;
  dom.setOverlayVisible(state.screen === "gameOver");
  dom.updateHud(state, best);
}

function stripModeQuery() {
  const params = new URLSearchParams(window.location.search);
  if (params.has("players")) {
    params.delete("players");
    const nextSearch = params.toString();
    window.history.replaceState(
      {},
      document.title,
      `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`,
    );
  }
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
