import "./styles.css";
import { branding, foodColor, playerColors } from "./config";
import type { Cell, Direction, PlayerIndex, TurnSide } from "./game-logic";
import * as core from "./game-logic";
import {
  getBest,
  getInputMode,
  type InputMode,
  setBestIfHigher,
  setInputMode,
} from "./storage";

document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
  <main class="shell" data-mode="one" data-screen="start">
    <a class="home-link" href="${branding.homeHref}">${branding.title}</a>

    <section class="start-screen" aria-label="Choose game mode">
      <div class="input-mode-toggle" role="group" aria-label="Control type">
        <button type="button" data-input-choice="touch">Phone/tablet</button>
        <button type="button" data-input-choice="keyboard">Desktop/laptop</button>
      </div>
      <div class="start-card">
        <h1>${branding.title}</h1>
        <div class="start-actions">
          <button class="start-button continue-button" type="button">Continue</button>
          <button class="start-button" data-start-mode="one" type="button">1 player</button>
          <button class="start-button" data-start-mode="two" type="button">2 player</button>
        </div>
        <p class="ios-install-note">Tip: To add this to your Home Screen, tap Share, Add to Home Screen, leave Open as Web App on, then tap Add.</p>
      </div>
    </section>

    <section class="player-panel player-panel-top" aria-label="Player two controls">
      <button class="menu-button" type="button">Menu</button>
      <div class="scores">
        <span class="score-tile"><span class="score-label" id="topScoreLabel">P2</span><strong id="topScore">0</strong></span>
        <span class="score-tile level-tile"><span class="score-label">Level</span><strong id="topLevel">1</strong></span>
        <span class="score-tile best-tile"><span class="score-label">Best</span><strong id="topBest">0</strong></span>
      </div>
      <section class="turn-controls" aria-label="Player two turn controls">
        <button class="turn-button" data-player="1" data-turn="left" type="button" aria-label="Player two turn left">Left</button>
        <button class="turn-button" data-player="1" data-turn="right" type="button" aria-label="Player two turn right">Right</button>
      </section>
    </section>

    <section class="stage" aria-label="Snake game">
      <canvas id="board" width="630" height="630" aria-label="Snake board"></canvas>
      <div class="overlay hidden" id="overlay">
        <div class="overlay-actions overlay-actions-top" aria-label="Player two round actions">
          <button class="overlay-primary" type="button">Next round</button>
          <button class="overlay-menu" type="button">Menu</button>
        </div>
        <div class="overlay-message">
          <p id="overlayTitle">Game over</p>
          <p class="overlay-score" id="overlayScore"></p>
        </div>
        <div class="overlay-actions overlay-actions-bottom" aria-label="Player one round actions">
          <button class="overlay-primary" type="button">Try again</button>
          <button class="overlay-menu" type="button">Menu</button>
        </div>
      </div>
    </section>

    <section class="player-panel player-panel-bottom" aria-label="Player one controls">
      <button class="menu-button" type="button">Menu</button>
      <div class="scores">
        <span class="score-tile"><span class="score-label" id="bottomScoreLabel">Score</span><strong id="bottomScore">0</strong></span>
        <span class="score-tile level-tile"><span class="score-label">Level</span><strong id="bottomLevel">1</strong></span>
        <span class="score-tile best-tile"><span class="score-label">Best</span><strong id="bottomBest">0</strong></span>
      </div>
      <section class="turn-controls" aria-label="Player one turn controls">
        <button class="turn-button" data-player="0" data-turn="left" type="button" aria-label="Player one turn left">Left</button>
        <button class="turn-button" data-player="0" data-turn="right" type="button" aria-label="Player one turn right">Right</button>
      </section>
    </section>

    <div class="keyboard-help keyboard-help-p2" aria-label="Player two uses W A S D">
      <span class="key-cluster key-cluster-wasd" aria-hidden="true">
        <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>
      </span>
    </div>
    <div class="keyboard-help keyboard-help-p1" aria-label="Player one uses the arrow keys">
      <span class="key-cluster key-cluster-arrows" aria-hidden="true">
        <kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd>
      </span>
    </div>
  </main>
`;

const shell = document.querySelector<HTMLElement>(".shell")!;
const canvas = document.querySelector<HTMLCanvasElement>("#board")!;
const context = canvas.getContext("2d")!;
const bottomScoreLabel =
  document.querySelector<HTMLElement>("#bottomScoreLabel")!;
const topScoreLabel = document.querySelector<HTMLElement>("#topScoreLabel")!;
const bottomScoreNode = document.querySelector<HTMLElement>("#bottomScore")!;
const topScoreNode = document.querySelector<HTMLElement>("#topScore")!;
const bottomLevelNode = document.querySelector<HTMLElement>("#bottomLevel")!;
const topLevelNode = document.querySelector<HTMLElement>("#topLevel")!;
const bottomBestNode = document.querySelector<HTMLElement>("#bottomBest")!;
const topBestNode = document.querySelector<HTMLElement>("#topBest")!;
const overlay = document.querySelector<HTMLElement>("#overlay")!;
const overlayTitle = document.querySelector<HTMLElement>("#overlayTitle")!;
const overlayScore = document.querySelector<HTMLElement>("#overlayScore")!;
const overlayPrimaryButtons = [
  ...document.querySelectorAll<HTMLButtonElement>(".overlay-primary"),
];
const overlayMenuButtons = [
  ...document.querySelectorAll<HTMLButtonElement>(".overlay-menu"),
];
const startButtons = [
  ...document.querySelectorAll<HTMLButtonElement>(".start-button"),
];
const continueButton =
  document.querySelector<HTMLButtonElement>(".continue-button")!;
const menuButtons = [
  ...document.querySelectorAll<HTMLButtonElement>(".menu-button"),
];
const turnButtons = [
  ...document.querySelectorAll<HTMLButtonElement>(".turn-button"),
];
const iosInstallNote =
  document.querySelector<HTMLElement>(".ios-install-note")!;
const inputModeButtons = [
  ...document.querySelectorAll<HTMLButtonElement>("[data-input-choice]"),
];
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

iosInstallNote.hidden = !shouldShowIosInstallNote();
updateHud();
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
  if (state.screen === "gameOver") showResult();
  updateHud();
}

function draw() {
  const cellSize = canvas.width / core.gridSize;
  context.clearRect(0, 0, canvas.width, canvas.height);

  const gradient = context.createLinearGradient(
    0,
    0,
    canvas.width,
    canvas.height,
  );
  gradient.addColorStop(0, "#13242a");
  gradient.addColorStop(1, "#1d332b");
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.strokeStyle = "rgba(255,255,255,0.045)";
  context.lineWidth = 1;
  for (let index = 1; index < core.gridSize; index += 1) {
    const offset = index * cellSize;
    context.beginPath();
    context.moveTo(offset, 0);
    context.lineTo(offset, canvas.height);
    context.moveTo(0, offset);
    context.lineTo(canvas.width, offset);
    context.stroke();
  }

  if (!core.roundStarted(state)) return;

  drawCell(state.food, cellSize, foodColor.fill, foodColor.glow);

  core.activeSnakes(state).forEach((snake, player) => {
    snake.body.forEach((cell, index) => {
      const paint = playerColors[player];
      drawCell(
        cell,
        cellSize,
        index === 0 ? paint.head : paint.color,
        index === 0 ? paint.headGlow : paint.glow,
      );
    });
  });
}

function drawCell(cell: Cell, size: number, fill: string, glow: string) {
  const padding = Math.max(4, size * 0.12);
  const x = cell.x * size + padding;
  const y = cell.y * size + padding;
  const length = size - padding * 2;
  const radius = Math.max(6, length * 0.25);

  context.shadowColor = glow;
  context.shadowBlur = 12;
  context.fillStyle = fill;
  roundedRect(x, y, length, length, radius);
  context.fill();
  context.shadowBlur = 0;
}

function roundedRect(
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

function queueDirection(player: PlayerIndex, direction: Direction) {
  state = core.queueDirection(state, player, direction);
}

function turn(player: PlayerIndex, side: TurnSide) {
  state = core.turn(state, player, side);
}

function showResult() {
  const result = state.result!;
  if (result.mode === "two") {
    const { winner } = result;
    overlayTitle.textContent =
      winner === null ? "Draw!" : `${winner === 0 ? "Red" : "Blue"} wins!`;
    overlayScore.textContent = `Red: ${state.matchWins[0]} - Blue: ${state.matchWins[1]}`;
    overlayPrimaryButtons.forEach((button) => {
      button.textContent = "Next round";
    });
  } else {
    overlayTitle.textContent = result.beatBest ? "High score!" : "Nice try!";
    overlayScore.textContent = `Score: ${result.score}`;
    overlayPrimaryButtons.forEach((button) => {
      button.textContent = "Try again";
    });
  }
  overlay.classList.remove("hidden");
}

function startNextRound() {
  state = core.nextRound(state, best, Math.random);
  lastTick = 0;
  overlay.classList.add("hidden");
  updateHud();
}

function startGame(mode: core.Mode) {
  state = core.startGame(state, mode, best, Math.random);
  lastTick = 0;
  overlay.classList.add("hidden");
  updateHud();
}

function showMenuScreen() {
  const paused = core.pause(state);
  if (paused === state) return;
  state = paused;
  overlay.classList.add("hidden");
  updateHud();
}

function continueGame() {
  const resumed = core.resume(state);
  if (resumed === state) return;
  state = resumed;
  lastTick = 0;
  overlay.classList.toggle("hidden", state.screen !== "gameOver");
  updateHud();
}

function updateHud() {
  const twoPlayer = state.mode === "two";
  const { snakes, matchWins } = state;
  shell.dataset.mode = state.mode;
  shell.dataset.screen = state.screen;
  bottomScoreLabel.textContent = "Score";
  topScoreLabel.textContent = twoPlayer ? "Score" : "P2";
  bottomScoreNode.textContent = twoPlayer
    ? `${matchWins[0]}-${matchWins[1]}`
    : String(snakes[0].score);
  topScoreNode.textContent = twoPlayer
    ? `${matchWins[1]}-${matchWins[0]}`
    : String(snakes[1].score);
  bottomLevelNode.textContent = String(state.level);
  topLevelNode.textContent = String(state.level);
  bottomBestNode.textContent = String(best);
  topBestNode.textContent = String(best);
  continueButton.hidden = state.screen !== "menu";
  turnButtons.forEach((button) => {
    button.disabled = state.screen !== "playing";
  });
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
  document.documentElement.dataset.inputMode = inputMode;
  inputModeButtons.forEach((button) => {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.inputChoice === inputMode),
    );
  });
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
