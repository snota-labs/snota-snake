/// <reference types="vite/client" />
// Characterization harness: boots the app in a fresh jsdom window per call and
// controls every input the Boot contract in DESIGN.md lists. Tests observe the
// app only through the DOM, the URL and localStorage.
import { JSDOM, VirtualConsole } from "jsdom";
import ts from "typescript";
import indexHtml from "../index.html?raw";

export const GRID_SIZE = 21;
export const KEYBOARD_QUERY = "(hover: hover) and (pointer: fine)";
export const STANDALONE_QUERY = "(display-mode: standalone)";
export const BEST_KEY = "snota-snake-best";
export const INPUT_MODE_KEY = "snota-snake-input-mode";
export const APP_URL = "https://snotalabs.com/snake/";

/** Longer than any step interval, so each `step()` frame advances exactly one step. */
const STEP_FRAME_MS = 200;

export type Cell = { x: number; y: number };

export const UA = {
  desktopChrome:
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
  iPhone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  iPad: "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  macSafari:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
  android:
    "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36",
};

export interface StorageFailure {
  /** Accessing `window.localStorage` itself throws (e.g. storage disabled). */
  unavailable?: boolean;
  /** `getItem` throws. */
  read?: boolean;
  /** `setItem` throws (e.g. quota exceeded, or storage refusing writes). */
  write?: boolean;
}

export interface BootOptions {
  /** `location.search` at boot, e.g. `"?players=2"`. Hash may follow. */
  search?: string;
  /** Seed values for localStorage. */
  storage?: Record<string, string>;
  storageFailure?: StorageFailure;
  /** True selects the keyboard layout via detection; default false (touch). */
  keyboardDevice?: boolean;
  /** Extra media query answers, keyed by the exact query string. */
  media?: Record<string, boolean>;
  navigator?: {
    platform?: string;
    userAgent?: string;
    maxTouchPoints?: number;
    standalone?: boolean;
  };
  /** Cells for food placements, in order, starting with the one made at boot. */
  food?: Cell[];
  /** Skip the automatic "no uncaught errors" check at dispose. */
  allowErrors?: boolean;
}

// ---------- module loader ----------
// A tiny CommonJS loader over every module in src/, so the app can be split
// into modules (Steps 4-8) without changing the harness. Each module is
// transpiled once per process and evaluated once per window.

/** Thrown for harness misuse or unsupported app code; never recorded as an app error. */
class HarnessError extends Error {}

const ENTRY = "src/main.ts";

const sources: Record<string, string> = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>("../src/**/*.ts", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  ).map(([path, source]) => [path.replace(/^\.\.\//, ""), source]),
);

const compiled = new Map<string, string>();

function usesImportMeta(path: string, source: string): boolean {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest);
  let found = false;
  const visit = (node: ts.Node) => {
    if (
      ts.isMetaProperty(node) &&
      node.keywordToken === ts.SyntaxKind.ImportKeyword
    ) {
      found = true;
    }
    if (!found) ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

function compileModule(path: string): string {
  let code = compiled.get(path);
  if (code === undefined) {
    const source = sources[path];
    if (usesImportMeta(path, source)) {
      throw new HarnessError(
        `${path} uses import.meta, which the characterization harness cannot ` +
          "evaluate (it runs app modules as CommonJS). The Boot contract says " +
          "app modules don't use import.meta.",
      );
    }
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
      },
      fileName: path,
    });
    code = `(function (require, exports, module) {\n${outputText}\n})`;
    compiled.set(path, code);
  }
  return code;
}

/** Resolves `./x`/`../x` against the importing module's path, POSIX-style. */
function resolveModule(specifier: string, fromPath: string): string {
  if (!specifier.startsWith("./") && !specifier.startsWith("../")) {
    throw new HarnessError(
      `${fromPath} imports "${specifier}": the harness only loads relative ` +
        "src/ modules and .css files, not bare or virtual specifiers",
    );
  }
  const parts = fromPath.split("/").slice(0, -1);
  for (const part of specifier.split("/")) {
    if (part === "..") parts.pop();
    else if (part !== ".") parts.push(part);
  }
  const base = parts.join("/");
  for (const candidate of [base, `${base}.ts`, `${base}/index.ts`]) {
    if (candidate in sources) return candidate;
  }
  throw new HarnessError(
    `${fromPath} imports "${specifier}", not found in src/`,
  );
}

type Module = { exports: unknown };

/** Evaluates the entry module in `win`, loading each src module once. */
function loadApp(win: Window & typeof globalThis) {
  const modules = new Map<string, Module>();
  const load = (path: string): unknown => {
    const cached = modules.get(path);
    if (cached) return cached.exports;
    const module: Module = { exports: {} };
    modules.set(path, module);
    const factory = win.eval(compileModule(path)) as (
      require: (specifier: string) => unknown,
      exports: unknown,
      module: Module,
    ) => void;
    factory(
      (specifier) =>
        specifier.endsWith(".css") ? {} : load(resolveModule(specifier, path)),
      module.exports,
      module,
    );
    return module.exports;
  };
  load(ENTRY);
}

class FakeStorage {
  constructor(
    readonly data: Map<string, string>,
    readonly failure: StorageFailure,
  ) {}
  get length() {
    return this.data.size;
  }
  key(index: number) {
    return [...this.data.keys()][index] ?? null;
  }
  getItem(key: string) {
    if (this.failure.read)
      throw new Error("SecurityError: storage read refused");
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    if (this.failure.write)
      throw new Error("QuotaExceededError: storage write refused");
    this.data.set(key, String(value));
  }
  removeItem(key: string) {
    if (this.failure.write)
      throw new Error("QuotaExceededError: storage write refused");
    this.data.delete(key);
  }
  clear() {
    if (this.failure.write)
      throw new Error("QuotaExceededError: storage write refused");
    this.data.clear();
  }
}

/** US-layout `KeyboardEvent.code` for each key the tests send. */
function keyCode(key: string): string {
  if (/^[a-z]$/i.test(key)) return `Key${key.toUpperCase()}`;
  if (/^[0-9]$/.test(key)) return `Digit${key}`;
  const named: Record<string, string> = {
    " ": "Space",
    Enter: "Enter",
    Escape: "Escape",
    ArrowUp: "ArrowUp",
    ArrowDown: "ArrowDown",
    ArrowLeft: "ArrowLeft",
    ArrowRight: "ArrowRight",
  };
  const code = named[key];
  if (!code)
    throw new Error(
      `no KeyboardEvent.code known for key ${JSON.stringify(key)}`,
    );
  return code;
}

/**
 * Serializes markup for snapshots independently of indentation and attribute
 * order: one element per line, attributes sorted, whitespace-only text
 * dropped and other text whitespace-collapsed.
 */
export function normalizeMarkup(root: Element): string {
  const lines: string[] = [];
  const walk = (node: Node, depth: number) => {
    const indent = "  ".repeat(depth);
    if (node.nodeType === 3) {
      const text = (node.textContent ?? "").replace(/\s+/g, " ").trim();
      if (text) lines.push(`${indent}${JSON.stringify(text)}`);
      return;
    }
    if (node.nodeType !== 1) return;
    const element = node as Element;
    const tag = element.tagName.toLowerCase();
    const attributes = [...element.attributes]
      .map(
        (attribute) => `${attribute.name}=${JSON.stringify(attribute.value)}`,
      )
      .sort();
    lines.push(`${indent}<${[tag, ...attributes].join(" ")}>`);
    for (const child of element.childNodes) walk(child, depth + 1);
  };
  for (const child of root.childNodes) walk(child, 0);
  return lines.join("\n");
}

const liveApps: App[] = [];

/** Boots a fresh app instance in its own window. */
export function bootApp(options: BootOptions = {}): App {
  const app = new App(options);
  liveApps.push(app);
  app.boot();
  return app;
}

/**
 * Closes every window booted since the last call and returns the uncaught
 * errors of those not booted with `allowErrors`. Call from `afterEach`.
 */
export function disposeApps(): string[] {
  const unexpected: string[] = [];
  for (const app of liveApps.splice(0)) {
    if (!app.allowErrors) unexpected.push(...app.errors);
    app.window.close();
  }
  return unexpected;
}

export class App {
  readonly window: Window & typeof globalThis;
  readonly document: Document;
  /** Uncaught errors: from boot, event listeners and animation frames. */
  readonly errors: string[] = [];
  readonly storage: Map<string, string>;
  readonly storageFailure: StorageFailure;
  readonly replaceStateCalls: unknown[][] = [];
  readonly allowErrors: boolean;
  /**
   * Current manual-clock time, the timestamp passed to the last frame. It
   * starts at a realistic, large value, as rAF timestamps are in a browser.
   * Start timing is pinned only loosely, as current behaviour: a round's first
   * step falls due no later than one step interval after the last frame
   * before the start input (today it falls due on the very next frame), so
   * the first 200 ms `step()` after a start moves the snake. Exact step
   * timing is measured only after a step has been observed (`frameUntil`).
   */
  now = 10_000;

  private frameCallbacks: FrameRequestCallback[] = [];
  private randomQueue: number[] = [];
  private randomDraws = 0;
  private fallbackCell = 0;
  private media = new Map<string, boolean>();
  private mediaLists: { query: string; target: EventTarget }[] = [];

  constructor(private readonly options: BootOptions) {
    this.allowErrors = options.allowErrors ?? false;
    const virtualConsole = new VirtualConsole();
    virtualConsole.on("jsdomError", (error) => {
      this.errors.push(error.message);
    });
    const html = indexHtml.split("%BASE_URL%").join("/snake/");
    const dom = new JSDOM(html, {
      url: APP_URL + (options.search ?? ""),
      runScripts: "outside-only",
      virtualConsole,
    });
    this.window = dom.window;
    this.document = dom.window.document;
    this.storage = new Map(Object.entries(options.storage ?? {}));
    this.storageFailure = { ...options.storageFailure };
    this.media.set(KEYBOARD_QUERY, options.keyboardDevice ?? false);
    this.media.set(STANDALONE_QUERY, false);
    for (const [query, matches] of Object.entries(options.media ?? {})) {
      this.media.set(query, matches);
    }
    if (options.food) this.queueFood(...options.food);
    this.installStubs();
  }

  boot() {
    try {
      loadApp(this.window);
    } catch (error) {
      if (error instanceof HarnessError) throw error;
      this.errors.push(`Uncaught ${String(error)}`);
    }
  }

  private installStubs() {
    const win = this.window;
    const storage = new FakeStorage(this.storage, this.storageFailure);
    const failure = this.storageFailure;
    Object.defineProperty(win, "localStorage", {
      configurable: true,
      get() {
        if (failure.unavailable)
          throw new Error("SecurityError: localStorage is unavailable");
        return storage;
      },
    });

    win.matchMedia = (query: string) => {
      const target = new win.EventTarget();
      this.mediaLists.push({ query, target });
      const media = this.media;
      const list = Object.assign(target, {
        media: query,
        onchange: null,
        addListener: (listener: EventListener) =>
          target.addEventListener("change", listener),
        removeListener: (listener: EventListener) =>
          target.removeEventListener("change", listener),
      });
      Object.defineProperty(list, "matches", {
        get: () => media.get(query) ?? false,
      });
      return list as unknown as MediaQueryList;
    };

    const nav = this.options.navigator ?? {};
    const navValues: Record<string, unknown> = {
      platform: nav.platform ?? "Linux x86_64",
      userAgent: nav.userAgent ?? UA.desktopChrome,
      maxTouchPoints: nav.maxTouchPoints ?? 0,
      standalone: nav.standalone,
    };
    for (const [name, value] of Object.entries(navValues)) {
      Object.defineProperty(win.navigator, name, {
        configurable: true,
        get: () => value,
      });
    }

    const replaceState = win.history.replaceState.bind(win.history);
    win.history.replaceState = (
      ...args: Parameters<History["replaceState"]>
    ) => {
      this.replaceStateCalls.push(args);
      replaceState(...args);
    };

    let frameId = 0;
    win.requestAnimationFrame = (callback: FrameRequestCallback) => {
      this.frameCallbacks.push(callback);
      frameId += 1;
      return frameId;
    };
    win.cancelAnimationFrame = () => {};

    win.Math.random = () => this.nextRandom();

    const sink: object = new Proxy(() => {}, {
      get: (_target, property) => (property === "canvas" ? undefined : sink),
      set: () => true,
      apply: () => sink,
    });
    win.HTMLCanvasElement.prototype.getContext = (() => sink) as never;

    win.Element.prototype.setPointerCapture = () => {};
    win.Element.prototype.releasePointerCapture = () => {};
    win.Element.prototype.hasPointerCapture = () => false;
  }

  // ---------- randomness ----------

  /**
   * Queues food placement tries. Each cell is two draws, x then y; the app
   * retries while the cell is occupied, so an occupied cell consumes one try.
   * Once the queue runs out, tries walk the bottom row from (20, 20) leftwards.
   */
  queueFood(...cells: Cell[]) {
    for (const cell of cells) {
      this.randomQueue.push(
        (cell.x + 0.5) / GRID_SIZE,
        (cell.y + 0.5) / GRID_SIZE,
      );
    }
  }

  private nextRandom(): number {
    const queued = this.randomQueue.shift();
    const draw = this.randomDraws;
    this.randomDraws += 1;
    if (queued !== undefined) return queued;
    const index =
      GRID_SIZE * GRID_SIZE - 1 - (this.fallbackCell % (GRID_SIZE * GRID_SIZE));
    if (draw % 2 === 0) return ((index % GRID_SIZE) + 0.5) / GRID_SIZE;
    this.fallbackCell += 1;
    return (Math.floor(index / GRID_SIZE) + 0.5) / GRID_SIZE;
  }

  // ---------- clock ----------

  /** Advances the manual clock by `ms` and runs one animation frame. */
  frame(ms: number) {
    this.now += ms;
    const callbacks = this.frameCallbacks;
    this.frameCallbacks = [];
    for (const callback of callbacks) {
      try {
        callback(this.now);
      } catch (error) {
        this.errors.push(`Uncaught ${String(error)}`);
      }
    }
  }

  /**
   * Runs 1 ms frames until `condition` holds, so the frame it holds on is
   * the exact moment the observed change fell due. Throws after `limitMs`.
   */
  frameUntil(condition: () => boolean, limitMs = 1000) {
    for (let elapsed = 0; elapsed < limitMs; elapsed += 1) {
      if (condition()) return;
      this.frame(1);
    }
    if (!condition()) throw new Error(`condition not met within ${limitMs} ms`);
  }

  /** Runs `count` frames, each long enough for exactly one game step during play. */
  step(count = 1) {
    for (let index = 0; index < count; index += 1) this.frame(STEP_FRAME_MS);
  }

  // ---------- environment ----------

  /** Changes a media query's answer and fires `change` on its lists. */
  setMedia(query: string, matches: boolean) {
    this.media.set(query, matches);
    for (const list of this.mediaLists) {
      if (list.query !== query) continue;
      const event = new this.window.Event("change");
      Object.defineProperty(event, "matches", { value: matches });
      Object.defineProperty(event, "media", { value: query });
      list.target.dispatchEvent(event);
    }
  }

  // ---------- DOM queries ----------

  $<T extends Element = HTMLElement>(selector: string): T {
    const element = this.document.querySelector<T>(selector as never);
    if (!element) throw new Error(`No element matches ${selector}`);
    return element;
  }

  /** The one button whose accessible name (aria-label, else text) is `name`. */
  button(name: string): HTMLButtonElement {
    const matches = [...this.document.querySelectorAll("button")].filter(
      (button) =>
        (button.getAttribute("aria-label") ?? button.textContent?.trim()) ===
        name,
    );
    if (matches.length !== 1)
      throw new Error(`${matches.length} buttons named ${name}`);
    return matches[0];
  }

  /** Game-over primary action ("Try again"/"Next round") for player one (bottom) or two (top). */
  overlayPrimary(player: 1 | 2 = 1): HTMLButtonElement {
    return this.$(
      `.overlay-actions-${player === 1 ? "bottom" : "top"} .overlay-primary`,
    );
  }

  /** Game-over "Menu" action for player one (bottom) or two (top). */
  overlayMenu(player: 1 | 2 = 1): HTMLButtonElement {
    return this.$(
      `.overlay-actions-${player === 1 ? "bottom" : "top"} .overlay-menu`,
    );
  }

  /** The "Menu" pause control in player one's (bottom) or two's (top) panel. */
  menuButton(player: 1 | 2 = 1): HTMLButtonElement {
    return this.$(
      `.player-panel-${player === 1 ? "bottom" : "top"} .menu-button`,
    );
  }

  text(selector: string): string {
    return this.$(selector).textContent ?? "";
  }

  get shell(): HTMLElement {
    return this.$(".shell");
  }

  get screen() {
    return this.shell.dataset.screen;
  }

  get mode() {
    return this.shell.dataset.mode;
  }

  get inputMode() {
    return this.document.documentElement.dataset.inputMode;
  }

  /** Player one's (bottom) panel. */
  get hud() {
    return {
      scoreLabel: this.text("#bottomScoreLabel"),
      score: this.text("#bottomScore"),
      level: this.text("#bottomLevel"),
      best: this.text("#bottomBest"),
    };
  }

  /** Player two's (top) panel. */
  get topHud() {
    return {
      scoreLabel: this.text("#topScoreLabel"),
      score: this.text("#topScore"),
      level: this.text("#topLevel"),
      best: this.text("#topBest"),
    };
  }

  get overlay() {
    return {
      visible: !this.$("#overlay").classList.contains("hidden"),
      title: this.text("#overlayTitle"),
      score: this.text("#overlayScore"),
    };
  }

  /** The focused element, or null when focus is on the body (cleared). */
  get focused(): Element | null {
    const active = this.document.activeElement;
    return active === this.document.body ? null : active;
  }

  // ---------- input ----------

  focus(element: HTMLElement) {
    element.focus();
    if (this.document.activeElement !== element)
      throw new Error("element did not take focus");
  }

  private activates(target: Element): target is HTMLButtonElement {
    return target instanceof this.window.HTMLButtonElement && !target.disabled;
  }

  private click(target: Element, detail: number) {
    target.dispatchEvent(
      new this.window.MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        detail,
      }),
    );
  }

  /**
   * Presses and releases a key on the focused element (or the body), with a
   * button's native activation: Enter clicks after keydown unless its default
   * was prevented; Space clicks on keyup unless keydown's or keyup's default
   * was prevented. The click goes to the keydown target, with detail 0;
   * Space's click happens only if that target still has focus at keyup
   * (browsers send keyup to the newly focused element).
   */
  press(key: string) {
    const target = this.document.activeElement ?? this.document.body;
    const init = { key, code: keyCode(key), bubbles: true, cancelable: true };
    const keydown = new this.window.KeyboardEvent("keydown", init);
    target.dispatchEvent(keydown);
    if (key === "Enter" && !keydown.defaultPrevented && this.activates(target))
      this.click(target, 0);
    const keyup = new this.window.KeyboardEvent("keyup", init);
    (this.document.activeElement ?? this.document.body).dispatchEvent(keyup);
    if (
      key === " " &&
      !keydown.defaultPrevented &&
      !keyup.defaultPrevented &&
      this.document.activeElement === target &&
      this.activates(target)
    ) {
      this.click(target, 0);
    }
  }

  private pointer(
    target: Element,
    type: string,
    point: { x: number; y: number },
  ) {
    const event = new this.window.PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: 1,
      pointerType: "touch",
      isPrimary: true,
      clientX: point.x,
      clientY: point.y,
    });
    target.dispatchEvent(event);
    return event;
  }

  /**
   * A pointer press: pointerdown (focusing, as Chromium does, unless
   * pointerdown's default was prevented), pointerup,
   * click with detail 1. Models a press on an enabled button only: on a
   * disabled one it still sends the pointer events but no focus or click,
   * which is not checked against any browser.
   */
  tap(target: HTMLElement) {
    const point = { x: 10, y: 10 };
    const down = this.pointer(target, "pointerdown", point);
    if (!down.defaultPrevented && this.activates(target)) target.focus();
    this.pointer(target, "pointerup", point);
    if (this.activates(target)) this.click(target, 1);
  }

  /** A swipe on the board from (100, 100) by (dx, dy) pixels. */
  swipe(dx: number, dy: number) {
    const board = this.$("#board");
    this.pointer(board, "pointerdown", { x: 100, y: 100 });
    this.pointer(board, "pointerup", { x: 100 + dx, y: 100 + dy });
  }
}
