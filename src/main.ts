import "./styles.css";

type Direction = "up" | "down" | "left" | "right";
type TurnSide = "left" | "right";
type PlayerIndex = 0 | 1;
type ScreenState = "start" | "menu" | "playing" | "gameOver";
type Cell = { x: number; y: number };
type SnakeState = {
  body: Cell[];
  direction: Direction;
  score: number;
  alive: boolean;
};

const gridSize = 21;
const baseStepMs = 116;
const pointsPerFood = 10;
const pointsPerLevel = 50;
const speedupPerLevelMs = 7;
const minimumStepMs = 58;
const startSnakes: SnakeState[] = [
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

const snakePaint = [
  { body: "#e11d48", head: "#fecdd3", glow: "#f4728b", headGlow: "#ffffff" },
  { body: "#2563eb", head: "#bfdbfe", glow: "#60a5fa", headGlow: "#ffffff" },
];

document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
  <main class="shell" data-mode="one" data-screen="start">
    <a class="home-link" href="/">Snota Snake</a>

    <section class="start-screen" aria-label="Choose game mode">
      <div class="input-mode-toggle" role="group" aria-label="Control type">
        <button type="button" data-input-choice="touch">Phone/tablet</button>
        <button type="button" data-input-choice="keyboard">Desktop/laptop</button>
      </div>
      <div class="start-card">
        <h1>Snota Snake</h1>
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
type InputMode = "touch" | "keyboard";
let inputModeOverride = readInputModeOverride();

stripModeQuery();
applyInputMode();
keyboardInputQuery.addEventListener("change", applyInputMode);
let screenState: ScreenState = "start";
let twoPlayer = false;
let snakes = cloneStartSnakes();
let food = placeFood();
let level = 1;
let best = Number(localStorage.getItem("snota-snake-best") ?? 0);
let bestAtRoundStart = best;
let matchWins: [number, number] = [0, 0];
let gameOver = false;
let hasStartedRound = false;
let pausedScreenState: "playing" | "gameOver" = "playing";
let lastTick = 0;
let touchStart: Cell | null = null;
let directionQueues: [Direction[], Direction[]] = [[], []];

iosInstallNote.hidden = !shouldShowIosInstallNote();
updateHud();
draw();
requestAnimationFrame(loop);

window.addEventListener("keydown", (event) => {
  if (
    event.key === "Escape" &&
    (screenState === "playing" || screenState === "gameOver")
  ) {
    event.preventDefault();
    showMenuScreen();
    return;
  }

  if (screenState === "start" || screenState === "menu") {
    if (
      screenState === "menu" &&
      (event.key === "Enter" || event.key === " ")
    ) {
      event.preventDefault();
      continueGame();
      return;
    }

    if (event.key === "1") {
      event.preventDefault();
      startGame(false);
    } else if (event.key === "2") {
      event.preventDefault();
      startGame(true);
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
    if (screenState === "gameOver") startNextRound();
    return;
  }

  if (event.key === "Enter" && gameOver) {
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
    queueDirection(twoPlayer ? 1 : 0, playerTwoDirection);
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
    startGame(button.dataset.startMode === "two");
  });
});
inputModeButtons.forEach((button) => {
  button.addEventListener("click", () => {
    inputModeOverride = button.dataset.inputChoice as InputMode;
    localStorage.setItem("snota-snake-input-mode", inputModeOverride);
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
    if (screenState !== "playing" || (!twoPlayer && player === 1)) return;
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
  if (
    screenState === "playing" &&
    !gameOver &&
    time - lastTick >= currentStepMs()
  ) {
    tick();
    lastTick = time;
  }

  draw();
  requestAnimationFrame(loop);
}

function tick() {
  const activeSnakes = getActiveSnakes();
  const planned = activeSnakes.map((snake, player) => {
    snake.direction = directionQueues[player].shift() ?? snake.direction;
    const vector = directionVectors[snake.direction];
    const head = snake.body[0];
    const nextHead = wrap({ x: head.x + vector.x, y: head.y + vector.y });
    return {
      player: player as PlayerIndex,
      snake,
      nextHead,
      willEat: nextHead.x === food.x && nextHead.y === food.y,
    };
  });

  const deadPlayers = new Set<PlayerIndex>();
  planned.forEach((plan, index) => {
    if (deadPlayers.has(plan.player)) return;

    planned.forEach((otherPlan, otherIndex) => {
      if (
        index !== otherIndex &&
        plan.nextHead.x === otherPlan.nextHead.x &&
        plan.nextHead.y === otherPlan.nextHead.y
      ) {
        deadPlayers.add(plan.player);
        deadPlayers.add(otherPlan.player);
      }
    });

    activeSnakes.forEach((otherSnake, otherPlayer) => {
      const body = otherSnake.body;
      const collisionBody =
        otherPlayer === plan.player && !plan.willEat ? body.slice(0, -1) : body;
      if (
        collisionBody.some(
          (cell) => cell.x === plan.nextHead.x && cell.y === plan.nextHead.y,
        )
      ) {
        deadPlayers.add(plan.player);
      }
    });
  });

  if (deadPlayers.size > 0) {
    deadPlayers.forEach((player) => {
      snakes[player].alive = false;
    });
    endGame();
    return;
  }

  let ateFood = false;
  planned.forEach((plan) => {
    plan.snake.body.unshift(plan.nextHead);
    if (plan.willEat) {
      plan.snake.score += pointsPerFood;
      ateFood = true;
    } else {
      plan.snake.body.pop();
    }
  });

  if (ateFood) {
    level = currentLevel();
    if (!twoPlayer && snakes[0].score > best) {
      best = snakes[0].score;
      localStorage.setItem("snota-snake-best", String(best));
    }
    food = placeFood();
  }

  updateHud();
}

function draw() {
  const cellSize = canvas.width / gridSize;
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
  for (let index = 1; index < gridSize; index += 1) {
    const offset = index * cellSize;
    context.beginPath();
    context.moveTo(offset, 0);
    context.lineTo(offset, canvas.height);
    context.moveTo(0, offset);
    context.lineTo(canvas.width, offset);
    context.stroke();
  }

  if (!hasStartedRound) return;

  drawCell(food, cellSize, "#22c55e", "#86efac");

  getActiveSnakes().forEach((snake, player) => {
    snake.body.forEach((cell, index) => {
      const paint = snakePaint[player];
      drawCell(
        cell,
        cellSize,
        index === 0 ? paint.head : paint.body,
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

function queueDirection(player: PlayerIndex, candidate: Direction) {
  const snake = snakes[player];
  if (!snake) return;
  const queue = directionQueues[player];
  const lastDirection = queue[queue.length - 1] ?? snake.direction;
  if (candidate === opposite[lastDirection] || candidate === lastDirection)
    return;
  // Reject once full rather than evicting the oldest queued turn: a turn the
  // player already committed to must never be silently dropped. 4 covers the
  // 2-3 deliberate turns a human can land inside one tick (58-116ms) with
  // headroom, while capping stale queued input at 4 ticks (<0.5s at top speed).
  if (queue.length >= 4) return;
  queue.push(candidate);
}

function turn(player: PlayerIndex, side: TurnSide) {
  const snake = snakes[player];
  const queue = directionQueues[player];
  const baseDirection = queue[queue.length - 1] ?? snake.direction;
  const turns: Record<Direction, { left: Direction; right: Direction }> = {
    up: { left: "left", right: "right" },
    right: { left: "up", right: "down" },
    down: { left: "right", right: "left" },
    left: { left: "down", right: "up" },
  };

  queueDirection(player, turns[baseDirection][side]);
}

function currentStepMs() {
  return Math.max(minimumStepMs, baseStepMs - (level - 1) * speedupPerLevelMs);
}

function currentLevel() {
  return Math.floor(totalScore() / pointsPerLevel) + 1;
}

function wrap(cell: Cell): Cell {
  return {
    x: (cell.x + gridSize) % gridSize,
    y: (cell.y + gridSize) % gridSize,
  };
}

function placeFood(): Cell {
  let candidate: Cell;
  do {
    candidate = {
      x: Math.floor(Math.random() * gridSize),
      y: Math.floor(Math.random() * gridSize),
    };
  } while (
    getActiveSnakes().some((snake) =>
      snake.body.some(
        (cell) => cell.x === candidate.x && cell.y === candidate.y,
      ),
    )
  );

  return candidate;
}

function endGame() {
  gameOver = true;
  screenState = "gameOver";
  if (twoPlayer) {
    const winner = roundWinner();
    if (winner !== null) matchWins[winner] += 1;
    overlayTitle.textContent =
      winner === null ? "Draw!" : `${winner === 0 ? "Red" : "Blue"} wins!`;
    overlayScore.textContent = `Red: ${matchWins[0]} - Blue: ${matchWins[1]}`;
    overlayPrimaryButtons.forEach((button) => {
      button.textContent = "Next round";
    });
  } else {
    overlayTitle.textContent =
      snakes[0].score > bestAtRoundStart ? "High score!" : "Nice try!";
    overlayScore.textContent = `Score: ${snakes[0].score}`;
    overlayPrimaryButtons.forEach((button) => {
      button.textContent = "Try again";
    });
  }
  overlay.classList.remove("hidden");
  updateHud();
}

function startNextRound() {
  resetRound();
  hasStartedRound = true;
  screenState = "playing";
  updateHud();
}

function startGame(selectedTwoPlayer: boolean) {
  twoPlayer = selectedTwoPlayer;
  matchWins = [0, 0];
  resetRound();
  hasStartedRound = true;
  screenState = "playing";
  updateHud();
}

function showMenuScreen() {
  if (screenState !== "playing" && screenState !== "gameOver") return;
  pausedScreenState = screenState;
  screenState = "menu";
  overlay.classList.add("hidden");
  updateHud();
}

function continueGame() {
  if (screenState !== "menu") return;
  screenState = pausedScreenState;
  lastTick = 0;
  overlay.classList.toggle("hidden", screenState !== "gameOver");
  updateHud();
}

function resetRound() {
  snakes = cloneStartSnakes();
  directionQueues = [[], []];
  level = 1;
  gameOver = false;
  lastTick = 0;
  food = placeFood();
  bestAtRoundStart = best;
  overlay.classList.add("hidden");
}

function updateHud() {
  shell.dataset.mode = twoPlayer ? "two" : "one";
  shell.dataset.screen = screenState;
  bottomScoreLabel.textContent = "Score";
  topScoreLabel.textContent = twoPlayer ? "Score" : "P2";
  bottomScoreNode.textContent = twoPlayer
    ? `${matchWins[0]}-${matchWins[1]}`
    : String(snakes[0].score);
  topScoreNode.textContent = twoPlayer
    ? `${matchWins[1]}-${matchWins[0]}`
    : String(snakes[1].score);
  bottomLevelNode.textContent = String(level);
  topLevelNode.textContent = String(level);
  bottomBestNode.textContent = String(best);
  topBestNode.textContent = String(best);
  continueButton.hidden = screenState !== "menu";
  turnButtons.forEach((button) => {
    button.disabled = screenState !== "playing";
  });
}

function roundWinner(): PlayerIndex | null {
  if (snakes[0].alive === snakes[1].alive) return null;
  return snakes[0].alive ? 0 : 1;
}

function totalScore() {
  return getActiveSnakes().reduce((sum, snake) => sum + snake.score, 0);
}

function getActiveSnakes() {
  return twoPlayer ? snakes : [snakes[0]];
}

function cloneStartSnakes() {
  return startSnakes.map((snake) => ({
    body: snake.body.map((cell) => ({ ...cell })),
    direction: snake.direction,
    score: 0,
    alive: true,
  })) as [SnakeState, SnakeState];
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

function readInputModeOverride(): InputMode | null {
  const savedMode = localStorage.getItem("snota-snake-input-mode");
  return savedMode === "touch" || savedMode === "keyboard" ? savedMode : null;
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
