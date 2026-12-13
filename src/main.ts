import "./styles.css";
import { mountDom } from "./dom";
import type { Cell, Direction, PlayerIndex, TurnSide } from "./game-logic";
import * as core from "./game-logic";
import { computeDrawCommands, paint } from "./render";
import {
  getBest,
  getInputMode,
  type InputMode,
  setBestIfHigher,
  setInputMode,
} from "./storage";

const dom = mountDom(document.querySelector<HTMLDivElement>("#app")!);
const {
  canvas,
  overlayPrimaryButtons,
  overlayMenuButtons,
  startButtons,
  continueButton,
  menuButtons,
  turnButtons,
  inputModeButtons,
} = dom;
const context = canvas.getContext("2d")!;
const keyboardInputQuery = window.matchMedia(
  "(hover: hover) and (pointer: fine)",
);
let inputModeOverride = getInputMode();

stripModeQuery();
applyInputMode();
keyboardInputQuery.addEventListener("change", applyInputMode);
let state: core.GameState = core.initialState(Math.random);
let best = getBest();
let lastTick = 0;
let touchStart: Cell | null = null;

dom.setIosInstallNoteVisible(shouldShowIosInstallNote());
dom.updateHud(state, best);
draw();
requestAnimationFrame(loop);

window.addEventListener("keydown", (event) => {
  if (
    event.key === "Escape" &&
    (state.screen === "playing" || state.screen === "gameOver")
  ) {
    event.preventDefault();
    showMenuScreen();
    return;
  }

  if (state.screen === "start" || state.screen === "menu") {
    if (
      state.screen === "menu" &&
      (event.key === "Enter" || event.key === " ")
    ) {
      event.preventDefault();
      continueGame();
      return;
    }

    if (event.key === "1") {
      event.preventDefault();
      startGame("one");
    } else if (event.key === "2") {
      event.preventDefault();
      startGame("two");
    }
    return;
  }

  const playerOneKeys: Record<string, Direction> = {
    ArrowUp: "up",
    ArrowDown: "down",
    ArrowLeft: "left",
    ArrowRight: "right",
  };
  const playerTwoKeys: Record<string, Direction> = {
    w: "up",
    W: "up",
    s: "down",
    S: "down",
    a: "left",
    A: "left",
    d: "right",
    D: "right",
  };

  if (event.key === " ") {
    event.preventDefault();
    if (state.screen === "gameOver") startNextRound();
    return;
  }

  if (event.key === "Enter" && state.screen === "gameOver") {
    startNextRound();
    return;
  }

  const playerOneDirection = playerOneKeys[event.key];
  if (playerOneDirection) {
    event.preventDefault();
    queueDirection(0, playerOneDirection);
    return;
  }

  const playerTwoDirection = playerTwoKeys[event.key];
  if (playerTwoDirection) {
    event.preventDefault();
    queueDirection(state.mode === "two" ? 1 : 0, playerTwoDirection);
  }
});

canvas.addEventListener("pointerdown", (event) => {
  touchStart = { x: event.clientX, y: event.clientY };
});

canvas.addEventListener("pointerup", (event) => {
  if (!touchStart) return;
  const dx = event.clientX - touchStart.x;
  const dy = event.clientY - touchStart.y;
  touchStart = null;

  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
  if (Math.abs(dx) > Math.abs(dy)) {
    queueDirection(0, dx > 0 ? "right" : "left");
  } else {
    queueDirection(0, dy > 0 ? "down" : "up");
  }
});

startButtons.forEach((button) => {
  button.addEventListener("click", () => {
    if (!button.dataset.startMode) return;
    startGame(button.dataset.startMode === "two" ? "two" : "one");
  });
});
inputModeButtons.forEach((button) => {
  button.addEventListener("click", () => {
    inputModeOverride = button.dataset.inputChoice as InputMode;
    setInputMode(inputModeOverride);
    applyInputMode();
  });
});
continueButton.addEventListener("click", continueGame);
for (const button of menuButtons) {
  button.addEventListener("click", showMenuScreen);
}
turnButtons.forEach((button) => {
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    const player = Number(button.dataset.player) as PlayerIndex;
    const side = button.dataset.turn as TurnSide;
    turn(player, side);
  });
});
for (const button of overlayPrimaryButtons) {
  button.addEventListener("click", startNextRound);
}
for (const button of overlayMenuButtons) {
  button.addEventListener("click", showMenuScreen);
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
  paint(context, computeDrawCommands(state), canvas.width, canvas.height);
}

function queueDirection(player: PlayerIndex, direction: Direction) {
  state = core.queueDirection(state, player, direction);
}

function turn(player: PlayerIndex, side: TurnSide) {
  state = core.turn(state, player, side);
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
  const inputMode =
    inputModeOverride ?? (keyboardInputQuery.matches ? "keyboard" : "touch");
  dom.showInputMode(inputMode);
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
