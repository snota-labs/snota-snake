// DOM shell (DESIGN.md → DOM template ownership): the template markup, the
// node references, and the HUD/screen/overlay toggles. After mounting it only
// changes text and attributes on existing nodes, never re-templates.
import { branding } from "./config";

const template = `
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

/** Mounts the template into `root` and returns references to its nodes. */
export function mountDom(root: HTMLElement) {
  root.innerHTML = template;
  const one = <T extends Element>(selector: string) =>
    root.querySelector<T>(selector)!;
  const all = <T extends Element>(selector: string) => [
    ...root.querySelectorAll<T>(selector),
  ];
  return {
    shell: one<HTMLElement>(".shell"),
    canvas: one<HTMLCanvasElement>("#board"),
    bottomScoreLabel: one<HTMLElement>("#bottomScoreLabel"),
    topScoreLabel: one<HTMLElement>("#topScoreLabel"),
    bottomScore: one<HTMLElement>("#bottomScore"),
    topScore: one<HTMLElement>("#topScore"),
    bottomLevel: one<HTMLElement>("#bottomLevel"),
    topLevel: one<HTMLElement>("#topLevel"),
    bottomBest: one<HTMLElement>("#bottomBest"),
    topBest: one<HTMLElement>("#topBest"),
    overlay: one<HTMLElement>("#overlay"),
    overlayTitle: one<HTMLElement>("#overlayTitle"),
    overlayScore: one<HTMLElement>("#overlayScore"),
    overlayPrimaryButtons: all<HTMLButtonElement>(".overlay-primary"),
    overlayMenuButtons: all<HTMLButtonElement>(".overlay-menu"),
    startButtons: all<HTMLButtonElement>(".start-button"),
    continueButton: one<HTMLButtonElement>(".continue-button"),
    menuButtons: all<HTMLButtonElement>(".menu-button"),
    turnButtons: all<HTMLButtonElement>(".turn-button"),
    iosInstallNote: one<HTMLElement>(".ios-install-note"),
    inputModeButtons: all<HTMLButtonElement>("[data-input-choice]"),
  };
}

export type DomNodes = ReturnType<typeof mountDom>;
