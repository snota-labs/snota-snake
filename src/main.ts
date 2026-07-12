import "./styles.css";

type Direction = "up" | "down" | "left" | "right";
type Cell = { x: number; y: number };

const gridSize = 21;
const stepMs = 110;
const startSnake: Cell[] = [
  { x: 10, y: 10 },
  { x: 9, y: 10 },
  { x: 8, y: 10 },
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

document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
  <main class="shell">
    <section class="topbar" aria-label="Game status">
      <a class="home-link" href="/">Snota Labs</a>
      <div class="scores">
        <span>Score <strong id="score">0</strong></span>
        <span>Best <strong id="best">0</strong></span>
      </div>
    </section>

    <section class="stage" aria-label="Snake game">
      <canvas id="board" width="630" height="630" aria-label="Snake board"></canvas>
      <div class="overlay hidden" id="overlay">
        <p id="overlayTitle">Paused</p>
        <button id="overlayButton" type="button">Resume</button>
      </div>
    </section>

    <section class="controls" aria-label="Game controls">
      <button id="pauseButton" type="button">Pause</button>
      <button id="restartButton" type="button">Restart</button>
    </section>
  </main>
`;

const canvas = document.querySelector<HTMLCanvasElement>("#board")!;
const context = canvas.getContext("2d")!;
const scoreNode = document.querySelector<HTMLElement>("#score")!;
const bestNode = document.querySelector<HTMLElement>("#best")!;
const overlay = document.querySelector<HTMLElement>("#overlay")!;
const overlayTitle = document.querySelector<HTMLElement>("#overlayTitle")!;
const overlayButton = document.querySelector<HTMLButtonElement>("#overlayButton")!;
const pauseButton = document.querySelector<HTMLButtonElement>("#pauseButton")!;
const restartButton = document.querySelector<HTMLButtonElement>("#restartButton")!;

let snake: Cell[] = startSnake.map((cell) => ({ ...cell }));
let food = placeFood();
let direction: Direction = "right";
let nextDirection: Direction = "right";
let score = 0;
let best = Number(localStorage.getItem("snota-snake-best") ?? 0);
let paused = false;
let gameOver = false;
let lastTick = 0;
let touchStart: Cell | null = null;

bestNode.textContent = String(best);
draw();
requestAnimationFrame(loop);

window.addEventListener("keydown", (event) => {
  const keyDirections: Record<string, Direction> = {
    ArrowUp: "up",
    w: "up",
    W: "up",
    ArrowDown: "down",
    s: "down",
    S: "down",
    ArrowLeft: "left",
    a: "left",
    A: "left",
    ArrowRight: "right",
    d: "right",
    D: "right",
  };

  if (event.key === " ") {
    event.preventDefault();
    togglePause();
    return;
  }

  if (event.key === "Enter" && gameOver) {
    restart();
    return;
  }

  const candidate = keyDirections[event.key];
  if (candidate) {
    event.preventDefault();
    queueDirection(candidate);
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
    queueDirection(dx > 0 ? "right" : "left");
  } else {
    queueDirection(dy > 0 ? "down" : "up");
  }
});

pauseButton.addEventListener("click", togglePause);
restartButton.addEventListener("click", restart);
overlayButton.addEventListener("click", () => {
  if (gameOver) restart();
  else togglePause();
});

function loop(time: number) {
  if (!paused && !gameOver && time - lastTick >= stepMs) {
    tick();
    lastTick = time;
  }

  draw();
  requestAnimationFrame(loop);
}

function tick() {
  direction = nextDirection;
  const vector = directionVectors[direction];
  const head = snake[0];
  const nextHead = wrap({ x: head.x + vector.x, y: head.y + vector.y });

  if (snake.some((cell) => cell.x === nextHead.x && cell.y === nextHead.y)) {
    endGame();
    return;
  }

  snake.unshift(nextHead);

  if (nextHead.x === food.x && nextHead.y === food.y) {
    score += 10;
    scoreNode.textContent = String(score);
    if (score > best) {
      best = score;
      bestNode.textContent = String(best);
      localStorage.setItem("snota-snake-best", String(best));
    }
    food = placeFood();
  } else {
    snake.pop();
  }
}

function draw() {
  const cellSize = canvas.width / gridSize;
  context.clearRect(0, 0, canvas.width, canvas.height);

  const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height);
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

  drawCell(food, cellSize, "#ff6b4a", "#ffd66b");

  snake.forEach((cell, index) => {
    drawCell(cell, cellSize, index === 0 ? "#d9ff70" : "#7ee787", index === 0 ? "#ffffff" : "#b7f7c4");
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

function roundedRect(x: number, y: number, width: number, height: number, radius: number) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
}

function queueDirection(candidate: Direction) {
  if (candidate !== opposite[direction]) {
    nextDirection = candidate;
  }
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
  } while (snake.some((cell) => cell.x === candidate.x && cell.y === candidate.y));

  return candidate;
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  pauseButton.textContent = paused ? "Resume" : "Pause";
  overlayTitle.textContent = "Paused";
  overlayButton.textContent = "Resume";
  overlay.classList.toggle("hidden", !paused);
}

function endGame() {
  gameOver = true;
  pauseButton.disabled = true;
  overlayTitle.textContent = "Game over";
  overlayButton.textContent = "Restart";
  overlay.classList.remove("hidden");
}

function restart() {
  snake = startSnake.map((cell) => ({ ...cell }));
  food = placeFood();
  direction = "right";
  nextDirection = "right";
  score = 0;
  paused = false;
  gameOver = false;
  lastTick = 0;
  scoreNode.textContent = "0";
  pauseButton.textContent = "Pause";
  pauseButton.disabled = false;
  overlay.classList.add("hidden");
}

