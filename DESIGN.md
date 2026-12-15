# Snota Snake — Production Grade Rework

## Motivation

Snota Snake is a small browser Snake game (single-player and local two-player)
deployed at `https://snotalabs.com/snake/` as an installable PWA. It was built
quickly, exploratory/"vibe-coded" style: game state, input handling,
rendering, DOM templating, and HUD updates all lived together in one ~600 line
`src/main.ts`, with no tests, no lint/format tooling, and no CI. (The PWA
plumbing itself — generating the manifest and service worker — was already
handled by `vite-plugin-pwa` in `vite.config.ts`; the values fed into that
plugin were still subject to the same scattering problem as everything else.)

There is no specific incident, bug, or upcoming feature forcing this work.
The motivation is general code quality: bring the project up to a standard
of hygiene appropriate for a small side project we intend to keep working on,
so that future changes (bug fixes, tweaks, features) are easy and safe to
make, rather than continuing to accrete inside one large file.

This is a hobby project on a personal site, not a business-critical service
with real traffic/SLA concerns, so the bar we're aiming for is **solid
small-project hygiene, not enterprise-grade rigor** — the specifics of what
that means — what must be true of the result, and what must pass before a
change lands — belongs in Requirements; how the code is decomposed to achieve
it belongs in Design Overview.

One concrete symptom of that same hygiene problem: values identifying this
deployment were scattered rather than each having one home. Branding text was
repeated across three files, and the theme colour was declared twice with two
different values that had already drifted apart. Cleaning that up
is in scope as ordinary hygiene, the same as any other duplicated/scattered
logic would be. It is explicitly **not** a distinct "make this a reusable
template for others" goal — no forking/templating features, setup docs, or
licensing are in scope; anyone determined to fork it can do so with
ordinary editing (LLM-assisted or not) regardless of how centralized the
values are.

The rework should preserve the game as-is in spirit — same core gameplay,
modes, and UX. Small fixes and rough-edge cleanups are welcome where they
fall out of the restructuring, provided each is recorded in Requirements as
a deliberate deviation rather than left to be mistaken for a regression.

## Requirements

Except where a deviation is recorded below as deliberate, the reworked version
must match current behaviour. Deliberate deviations this round: controls that
can take keyboard focus become operable from the keyboard; every screen
change clears keyboard focus, and Enter or Space then does the new screen's
shortcut until the user moves focus to a control, which from then on gets
the key itself (today focus can survive screen changes, in some browsers
even onto hidden controls; on the pause screen Enter/Space always resume; on game over
Enter/Space start the next round, and Enter also activates whatever
control has focus, hidden or not; Space on a focused control during play
does nothing); the `?players=`
URL parameter is no longer stripped from the address bar (nothing reads it to
select a mode today, so only the stripping is real behaviour); the two
declared theme colours, which have drifted apart, collapse to one value —
changing whichever of the two loses; resuming a paused game no longer
advances the game by one step before play continues; and when browser
storage is unavailable or refuses writes the game still runs, just without
remembering anything (today the app fails to start, and a refused write
mid-game freezes play); and a URL under the app's path other than its root
(or `index`, which names the root document) and its own files gets a plain "not found" while online and never the app
offline, where the browser shows its offline error (today any such path
loads the app).

### Functional requirements

**Core gameplay:**

- Grid-based Snake on a 21×21 wrap-around board — leaving one edge re-enters
  the opposite edge.
- Two modes: single-player, and local two-player on one device.
- Each snake starts three cells long from a fixed position and heading.
- Food occupies an empty cell; eating it grows the snake, adds points, and
  respawns food elsewhere. In two-player there is a single item of food that
  both snakes compete for.
- Score rises in fixed increments per food. Level rises at score thresholds
  and increases snake speed, down to a minimum step time. In two-player,
  level and speed are a single shared meter driven by the combined score, so
  both snakes always move at the same speed.
- A round ends when a snake collides with its own body, with another snake's
  body, or when two heads collide. Moving into the cell its own tail is
  vacating is not a collision, except on a step where the snake grows; the
  same move into an opponent's vacating tail is fatal.
- A round ends for everyone the moment any snake dies; a survivor does not
  play on alone.
- If every surviving snake dies on the same step, the round is a draw and no
  win is awarded.
- In two-player, the game keeps a running count of round wins per player
  across a match — a match being however many rounds are played back to
  back. Starting a new game resets the count to zero, and it is never
  saved: closing the app loses it too.
- Each round restarts snake positions, scores and level; the match tally and
  the persisted best score carry across rounds.
- Players are identified by colour — player one red, player two blue — on the
  board, in round results which name the colours, on the game-over actions,
  and on the mode-choice buttons on the start screen. In the on-screen-control
  layout each player's HUD panel also carries their colour; in the keyboard
  layout the panels are neutral and the key hints are coloured instead.
- Best score persists across sessions and reflects single-player performance
  only. Two-player play cannot alter it.

**Controls:**

- Two input presentations exist — one built around on-screen touch controls,
  one built around a keyboard — auto-detected from the device and
  manually overridable; the override persists across sessions, and without
  one the detection reacts to the device changing mid-session. The two
  layouts differ in more than which controls are shown — including the
  player-colour presentation described above, and in two-player, only the
  keyboard layout shows the first player's panel alone rather than both.

  Keyboard:
  - Arrow keys control player one. WASD controls player two in two-player
    mode, and also controls player one in single-player mode.

  Touch:
  - Per-player on-screen turn controls, which turn left or right relative
    to a heading rather than steering to a fixed compass direction, and
    swipe on the board for player one. A swipe steers player one in the
    swiped compass direction, and registers only past a minimum distance
    so incidental taps do not steer.
  - A turn from the on-screen controls is relative to the most recently
    accepted turn, not to the direction currently drawn, so two quick turns
    the same way produce a U-turn.
  - Turn controls are inert outside active play.

  Shared, regardless of presentation or input method:
  - Non-playing-screen controls remain keyboard-operable regardless of the
    active input presentation: choosing one or two players, resuming a
    paused game, and starting the next round.
  - Turns that would reverse into the snake's own neck, and turns repeating
    the direction already travelled or already accepted, are not accepted.
  - Once a turn is accepted it must be honoured, and never displaced by
    later input. The number of accepted-but-unplayed turns may be bounded;
    at the bound, further input is refused rather than an accepted turn
    discarded.

**Screens and flow:**

- Start screen: choose input presentation, choose one or two players, or
  continue a paused game. The continue action is offered only when a paused
  game exists.
- Playing screen HUD: in single-player, score, level and best score, labelled
  as such. In two-player, the match tally labelled "Score" and the shared
  level, with no best score; in the on-screen-control layout the tally is
  shown to each player from their own perspective.
- In the on-screen-control layout, two-player presents the second player's
  panel rotated 180°, for two people sitting on opposite sides of one device.
  The second set of game-over actions is likewise rotated, in both layouts.
- A link back to the wider site is present while a round is in progress or
  just ended, except in two-player in the on-screen-control layout.
- A menu control to pause is present during play except in two-player in the
  on-screen-control layout — the one combination with no hardware Escape key
  either, so an in-progress two-player round on a phone cannot be paused
  (except by turning the phone sideways, see the upright prompt below).
  Where available, pausing and resuming returns to exactly where play left
  off, resuming play frozen at the paused instant rather than immediately
  advancing a step; pausing is also available from game-over, returning to
  the game-over result.
- Pausing and starting a game share one screen: from pause, every start-screen
  action remains available, including switching input presentation and
  starting a fresh game, which discards the paused round and, in two-player,
  the match tally.
- Game-over overlay: round or match result, an action to play again, and an
  action to return to the menu. In single-player the result distinguishes
  beating the previous best from not.

**Installability:**

- The game is a Progressive Web App. This is an explicit ask, not an
  implementation choice inferred from the current build: it is installable to
  the device as a standalone app, and playable with no network once its
  assets are cached.
- A new deployment applies without prompting the user.
- Install guidance on platforms that need an explicit nudge — currently iOS
  only — shown on the shared start/pause screen, and only while the app is
  not running as an installed app.

### Non-Functional requirements

**Maintainability:**

- Values identifying this particular deployment — branding text, theme
  colours, player-identity colours, the values identifying the app to the
  platform's install UI, the storage key prefix, the home-link target, and
  the path the app is served under — each have a single source of truth.
- No deployment-specific value is fixed at build time in a way that makes the
  produced artifact work only at one URL path.

**Self-containment:**

- The repo's correctness does not depend on configuration held in another
  repository.
- A new deployment reaches users promptly rather than being pinned by stale
  caching, while unchanged large assets are not re-fetched.
- The app's own URL loads the app, with or without a query string. Any
  other URL under the app's path that isn't one of the app's own files (or
  `index`, which names the root document) gets
  a plain "not found", never a page that only partly works.
- Whatever the serving environment must do to make prompt deployment, cache
  reuse, and root-URL loading true is defined within this repo.
- A clone of the repo on another machine builds and runs a playable game
  without access to any other repository or to snotalabs infrastructure.

**Visual result:**

- The reworked version presents the same placement, spacing and alignment as
  the current one, which is the product of manual iteration and has no other
  specification.
- Each snake's head is drawn distinctly from its body, so the direction of
  travel is readable at a glance.
- Landscape on phones and tablets has no dedicated layout, and still has none
  afterwards: a landscape layout was tried and didn't generalize — workable
  for single-player, awkward for two-player, and unworkable wherever the
  browser doesn't collapse its address bar — so the resulting cramped
  presentation is accepted rather than treated as a defect to fix here.
  Later change: phones are kept upright instead, best effort. The manifest
  asks for portrait (Android installs honour it, iOS ignores it), and a phone
  held sideways (`uprightPromptQuery` in `src/input.ts`) shows "Turn your
  phone upright to play", pauses play and ignores input. Tablets and
  desktops are unaffected.
- Browser gestures that would otherwise interfere with play — page scrolling
  and pull-to-refresh from a swipe on the board, and zoom or text selection
  from rapid tapping of the on-screen controls — remain suppressed, and
  controls remain clear of device insets.

**Automated verification:**

- Game rules are covered by automated tests: movement, wrap-around, collision
  against own body, another snake, and head-on, the legality of following
  one's own tail and the fatality of following an opponent's, draw handling,
  scoring, level and speed progression, turn acceptance and bounding, and
  that two-player play cannot alter the single-player best score.
- User-facing behaviour is covered by automated tests: transitions between
  start, playing, pause and game-over; the HUD reflecting game state in each
  mode; and player input producing the correct in-game effect.
- Every proposed change is automatically checked before it can land, and the
  check must pass.

**Accessibility:**

- Every control keeps a meaningful accessible name, and keyboard focus stays
  visibly indicated.
- Any control that can take keyboard focus can be operated from the keyboard,
  and Enter or Space on it activates that control. Every screen change
  clears keyboard focus; until the user moves focus to a control, Enter and
  Space do the current screen's shortcut. This is a deliberate deviation
  (see the list above).

**Browser/device compatibility:**

- Current, evergreen versions of the browsers in real use, on desktop and
  mobile: Chrome, Safari (including iOS Safari), Firefox, and Edge. Chrome
  and Edge share the same underlying rendering engine, so this is
  effectively three distinct engines to satisfy (Blink, WebKit, Gecko), not
  four independent browsers.

**Performance:**

- Gameplay is smooth on typical phones and desktops.
- Perceived speed and input responsiveness match the current game.

**Security:**

- No user-supplied content is rendered.
- No code served to the browser, including third-party code emitted into the
  build output, carries a known vulnerability. Advisories in tooling whose
  code never reaches the browser are acceptable, each recorded with the
  reason for accepting it.

### Constraints on replacing existing code

Whether any given part is rewritten or carried over is decided later; these
are the constraints that decision must respect. They differ by component.

- **Persisted user data** — the keys `snota-snake-best` and
  `snota-snake-input-mode`, and the format of their values, must be
  preserved: live users hold data under them and it cannot be recovered if
  lost.
- **PWA identity** — existing installations must remain the same installed
  app to their users. The platform derives installed identity from the
  identity the app declares, which today defaults to its declared start
  URL resolved against where that declaration is served, because no explicit
  identity is declared. Any change altering that resolved identity produces a
  separate installation and orphans the existing one. This fixes the
  production URL, which is a different question from the artifact not being
  hard-wired to one path.
- **Static assets** (icons) — no constraint on how they are referenced.
- **Game logic, rendering, input handling, DOM structure** — no constraints;
  these may be replaced wholesale.

### Non-Goals

- Not a reusable template for others: no fork or setup documentation, no
  LICENSE file, no templating or theming features. The clone-and-run
  requirement above concerns absence of hidden coupling, not support for
  reuse by others.
- No online or networked multiplayer; two-player stays local to one device.
- No accounts, cloud save, or online leaderboards.
- No analytics or telemetry.
- No internationalization; UI text stays English-only.
- No monetization or advertising.
- No new gameplay features or modes.
- No observability, monitoring, or engineering for concurrent traffic.
- No accessibility work beyond what is stated above.
- No formal performance budget, profiling, or optimization work.
- No support for legacy browsers.
- Selecting a game mode from the URL is not a requirement.

## Design Overview

### Architecture at a glance

`main.ts` is a thin **orchestrator** that wires together the single-purpose
modules below. Game rules live in one **pure** module with no
knowledge of the DOM, canvas, or storage; everything that actually touches
the browser (rendering, DOM/HUD, input, persistence) lives in a thin shell
around that core. This split — **functional core / imperative shell** — is
what makes both kinds of testing the Requirements demand possible: the
core's rules are unit-tested directly with plain data, and each
browser-facing piece of the shell is small and single-purpose enough to
test in isolation.

```mermaid
flowchart LR
    subgraph Input
        KB[Keyboard]
        PT[Pointer / touch / swipe]
        BTN[Turn / menu buttons]
    end

    KB --> input[input.ts]
    PT --> input
    BTN --> input

    input -->|commands| main[main.ts<br/>orchestrator]
    main -->|state, commands| core[game-logic.ts<br/>pure core]
    core -->|new state| main

    main -->|state| render[render.ts]
    render -->|draw commands| canvas[(canvas)]

    main -->|state| dom[dom.ts]
    dom -->|text / classes / hidden| screen[(HUD, screens, overlay)]

    main <-->|best score, input-mode| storage[storage.ts]
    storage <--> ls[(localStorage)]

    config[config.ts] -.->|colors| render
    config -.->|branding text| dom
    config -.->|key prefix| storage
    config -.->|name, colors, icons| vite[vite.config.ts]
```

**Pros:** the resume-step fix is confined to `main.ts`'s own small step-timing
code rather than buried in one large file; the input-queue-drop and
best-score-overwrite bugs, fixed ad hoc before the rework, are pure-logic
bugs whose fixes are pinned by core/storage unit tests with no mocking,
making them structurally regression-proof rather than one-off patches;
module boundaries map directly onto the Automated verification
requirement's two buckets (pure logic, user-facing behavior); low
conceptual overhead for a game this size.
**Cons:** the original `tick()` mutated snake/state objects in place
(`body.unshift`/`body.pop`); making it a true `state -> state` function
meant reworking that update logic, not just relocating side effects — a
real, bounded one-time cost, paid in Step 5.
**Rejected alternatives:** layered-modules-without-purity, MVU/event-bus,
class-based OOP, ECS — see [Alternatives Considered §1](#axis-1-modulearchitecture-decomposition).

| Module | Owns | Does not own |
|---|---|---|
| `game-logic.ts` | State shape; the transitions (`initialState`, `startGame`, `nextRound`, `pause`, `resume`, `queueDirection`, `turn`, `tick`) and queries (`stepMs`, `activeSnakes`, `roundStarted`, `wrap`) listed under [Core surface](#core-surface); collision detection, scoring/leveling, food placement, round/match bookkeeping, screen flow (start/menu/playing/game-over); and the gameplay-tuning constants those rules use (grid size, step times, points per food/level, turn-queue bound) | DOM, canvas, `localStorage`, time, randomness (injected) |
| `render.ts` | `computeDrawCommands`, deriving what to draw from state; `paint`, a thin executor that paints those commands to the 2D context; the board's gradient and grid colours, as painter design constants | Game rules |
| `dom.ts` | `mountDom(root)`: template markup and node refs, plus `updateHud` (which clears focus on a screen change), `showResult`, `setOverlayVisible`, `showInputMode`, `setIosInstallNoteVisible` and `clearFocus` | Game rules, input handling |
| `input.ts` | The `Command` type; `bindInput`, the keyboard/pointer/swipe/button listeners that turn raw events into commands sent to `main.ts`; the pure mappings `keyAction` (key → command) and `swipeDirection` (with the swipe threshold); `detectInputPresentation` (the hover/pointer media query and its change listener) | Game rules (whether a command applies is the core's call), DOM structure |
| `storage.ts` | `localStorage` read/write (`getBest`, `setBestIfHigher`, `getInputMode`, `setInputMode`), the best-score-overwrite guard, key-prefixing, and storage-failure handling | Game rules |
| `config.ts` | Branding text, theme + gameplay colors, PWA manifest name/short name/description/colors/icons, the icon paths `index.html` links to, storage key prefix, home-link target | Any logic; the manifest's `start_url`/`scope` (left as literals — see [Cross-cutting concerns](#cross-cutting-concerns)); the served base path (not a value in the build at all — see [Cross-cutting concerns](#cross-cutting-concerns)) |
| `main.ts` | Wiring the above: initial state, the browser's `requestAnimationFrame` ("rAF") loop and step timing (including the re-base on resume — see [Core surface](#core-surface)), `dispatch`ing input commands → core → render/dom, passing scores to the storage guard, choosing the input presentation (stored override, else detected) and clearing focus when a detected change applies, boot-time platform checks (whether to show the iOS install note) | Game rules, rendering, DOM structure |

### State & render flow

Two clocks drive this game, as before the rework: the canvas repaints on
**every** animation frame (cheap and unconditional, for a 21×21 grid),
while game state only advances — via `tick()` — once every
`stepMs(state)`, the level-dependent step interval. Input handlers send a
`Command` to `main.ts`'s `dispatch` immediately on keypress/tap; a steering
command becomes `queueDirection()` or `turn()`, which only updates a
pending-direction queue. It doesn't itself trigger a repaint or HUD
update, because the next unconditional frame-paint already shows current
state. The HUD (score/level/best text, screen visibility) only changes
after a step, or on a discrete screen-transition action (start, next
round, menu, continue) — so `updateHud()` is called from exactly those
places, not from the per-frame paint. This formalizes what the original
`main.ts`'s `loop()`/`draw()`/`updateHud()` did, not new behavior.

```mermaid
sequenceDiagram
    participant U as Player input
    participant IN as input.ts
    participant M as main.ts
    participant GL as game-logic.ts (pure)
    participant R as render.ts
    participant D as dom.ts

    U->>IN: keydown / pointer / tap
    IN->>M: dispatch(command)
    M->>GL: queueDirection(state, player, dir) or turn(state, player, side)
    GL-->>M: new state (pending-direction queue updated only)

    loop every animation frame
        M->>R: computeDrawCommands(state)
        R-->>M: draw commands
        M->>R: paint(ctx, commands, width, height)
    end

    Note over M,GL: every stepMs(state)
    M->>GL: tick(state, random)
    GL-->>M: new state (moved, scored, collided?)
    M->>D: updateHud(state, best)
```

Two decisions shape this flow:

**1. Explicit, named `render`/`updateHud` calls, not full re-render.**
Rendering and HUD updates stay two separate, narrowly-scoped functions
called from known places (the frame loop for rendering, `tick()`/screen
transitions for the HUD) rather than one function that redraws
everything on any change.
**Pros:** keeps the existing DOM node structure intact, protecting both
visual-stability and accessibility (focus continuity); minimal
behavior-change risk vs. today.
**Cons:** each state-changing call site still needs to remember to
trigger the HUD update — mitigated, not eliminated, by naming it
clearly and keeping the call sites few.
**Rejected alternatives:** naive re-templating (destroys/recreates DOM
nodes → layout and focus-loss risk), a vDOM/diffing library, signals,
pub-sub — see [§2](#axis-2-state-management--game-loop).

**2. Canvas rendering as a pure function of state.**
`render.ts` is split into a pure part that turns state into a plain list
of "what to draw" (cell positions and colors) and a thin, deliberately
untested executor that paints that list onto the 2D context — the exact
data shape is an implementation detail.
**Pros:** makes "what would be drawn" — the literal "correct in-game
effect" the Automated verification requirement asks for — unit-testable
in plain Vitest, with no browser or real canvas.
**Cons:** a small refactor of the render layer beyond what's otherwise
needed.
**Rejected alternatives:** testing state only (proxy, doesn't cover
draw-derivation bugs), Playwright browser tests (disproportionate,
overlaps with the manual visual check) — see
[§3](#axis-3-testing-stack).

### Core surface

The shape of the pure core, which the shell modules are built against:

- **State** is one plain value. It holds mode, snakes, food, level, per-player
  turn queues, match tally, screen (`start` / `menu` / `playing` / `gameOver`)
  plus the screen paused from, and the round result.
- **Transitions** are pure functions from state to new state: initial state,
  start game (mode), next round, pause, resume, queue direction (player,
  direction), turn (player, side, relative to the last accepted direction),
  and tick. None of them mutates its input, and one that doesn't apply
  returns its input unchanged (the same object). Queries: the step interval,
  the active snakes, whether a round has started, and wrapping a cell.
- **Randomness** is injected. Anything that places food takes a
  `() => number` source, and `main.ts` passes `Math.random`.
- **Time.** The core has no clock and only exposes the step interval for the
  current level. `main.ts` owns the `requestAnimationFrame` loop and the
  timestamp of the last step. On pause it keeps the part of the interval
  already elapsed, and on resume the next frame re-bases the last-step
  timestamp so that part is restored. This is the resume fix. Starting a
  round drops any pending re-base, and its first step falls due on the next
  frame.
- **Best score.** The core never reads or writes it. It reports mode and the
  single-player score, and `main.ts` passes those to `storage.ts`, whose guard
  decides (Persistence boundary, below). The previous best, which the
  game-over result compares against, is passed in at round start.

### Testing strategy

| What | How | Tool |
|---|---|---|
| Game rules (movement, collision, scoring, leveling, the input-queue-drop bug fix) | Unit tests on `game-logic.ts` | Vitest |
| "What would be drawn" (canvas-driven in-game effect) | Unit tests on `render.ts`'s `computeDrawCommands` | Vitest |
| Best-score-overwrite guard, storage failure handling | Unit tests on `storage.ts` | Vitest |
| Screen transitions, HUD text, button/keyboard interactions, the deliberate deviations, the booted markup (snapshot) | Simulated DOM events against the booted app (black-box, through the [boot contract](#boot-contract)), plus `dom.ts`/`input.ts` directly | Vitest + jsdom |
| Static copies of `config.ts` values in `index.html`/`styles.css` | Sync test comparing them | Vitest |
| Serving: headers, statuses, unknown paths, offline, update | Checked against the Docker image, preview and prod when deploying, with one-off headless browser scripts kept out of the repo | Manual |
| Visual layout (spacing, alignment, mobile/tablet polish) | Manual side-by-side comparison against prod | Manual |
| Cross-engine compatibility | One-time manual spot-check per rendering engine (Chrome for Blink, Safari for WebKit, Firefox for Gecko — Edge shares Blink with Chrome, so isn't separately checked), each on one desktop and one mobile device, before shipping | Manual |

No test runner touches a real browser or canvas — the automated rows above
are achievable because the architecture keeps rendering and DOM updates as
pure derivations of state, so tests supply state and assert on output.
`npm run check` runs them all, with lint, format check, typecheck, build and
audit.

### Cross-cutting concerns

**Config centralization.** One `config.ts` module — branding text, theme
colors (including the snake/food gameplay palette), the PWA manifest's
name/colors/icons, the `localStorage` key prefix, the home-link target —
imported by both app code and `vite.config.ts`'s Node-side manifest
config (which also takes `includeAssets` from its icon paths). This closed
two duplication bugs: `index.html`'s `<meta theme-color>` (`#111827`)
disagreed with the PWA manifest's `theme_color` (`#101318`), and is now
`#101318` too; and `styles.css`'s `--red-player`/`--blue-player` duplicated
the old `main.ts`'s `snakePaint` literals (`#e11d48`/`#2563eb`) — canvas
code now imports those colors from `config.ts`. The board's gradient and
grid colours are pure styling with one copy, so they stay as design
constants in `render.ts`, like the `#111827` design stops in `styles.css`.
**Con:** `index.html`'s own static `<meta>`/`<title>` tags (and
`styles.css`'s player-colour properties) can't `import` a TS module, so
they stay as copies kept honest by a sync test in the regular suite (this
includes `index.html`'s icon links, since iOS uses the apple-touch-icon as
the home-screen icon),
not new build machinery.
`config.ts` supplies the PWA manifest fields it owns (name, short name,
description, colors, icons), but deliberately leaves `start_url` and
`scope` as relative (`"."`) literals in `vite.config.ts`, next to a comment
naming the PWA identity constraint — changing them would change the
resolved installed-app identity and orphan existing installations, so
this is a "leave alone" decision, not an omission. Rejected: CSS custom
properties as the single mechanism — see
[§5](#axis-5-config-centralization); an explicit manifest `id` field, and
identity verification, for manifest identity — see
[§9](#axis-9-pwa-manifest-identity-stability).

**Base path.** `vite.config.ts` sets `base: "./"` instead of a hardcoded
or environment-sourced path, so the build artifact's asset references
are all relative and the same build works unmodified at any URL prefix —
production, a differently-pathed preview deployment, or a bare `docker
run` with nothing in front of it — rather than needing a value
centralized anywhere; there is no base-path value for `config.ts` or
anything else to own. Relative references only resolve correctly from
the app's root document, so the app only ever runs there. `nginx.conf`
serves `index.html` for the root URL (with or without a query string) and
answers any other path that matches no file with a plain 404: no SPA
fallback, and no redirects at all. A redirect to the root would need a
different relative target per path depth, and nginx's own directory
redirects carry an absolute path, which breaks behind a prefix-stripping
proxy. The service worker likewise has no navigation fallback. Its
precache serves the root document, matched with query parameters ignored,
so the root URL, `?players=` included, loads offline, and no navigation
other than to the app's own files is answered from cache (the precache
also answers `index`, which names the root document, as Requirements
allow). The service-worker
plugin turns a navigation fallback on by default, so it is switched off
explicitly. Rejected: a hardcoded literal (today's shape), an environment-sourced
build-time value, runtime path detection — see
[§8](#axis-8-base-path-determination).

**Entry-document caching.** `nginx.conf` sends `Cache-Control: no-cache`
on the root URL, `index.html` and `/icons/` (whose file names are not
content-hashed), the same as on the manifest and the service-worker files
(`sw.js`, `registerSW.js`, `workbox-*.js`), so a browser with no service
worker active yet (or ever) always revalidates against the server rather
than relying on unspecified browser-heuristic freshness rules.
Content-hashed `/assets/` get a one-year lifetime and `public, immutable`.
The CDN in front (Cloudflare) must respect the origin's `Cache-Control`:
Step 11 found its zone-wide Browser Cache TTL rewriting `no-cache` on the
file types it caches, and it is now set to "Respect Existing Headers". This is complementary to, not a
replacement for, the PWA's existing `autoUpdate` flow, with the root
document served from the precache (per Base path), which is the primary mechanism behind a
new deployment applying without prompting a returning, already-cached
user. Rejected: relying on nginx/browser defaults (today's shape),
versioned atomically-swapped deploy directories — see
[§10](#axis-10-entry-document-cache-control-strategy).

**Persistence boundary.** A small typed `storage.ts` API (`getBest()`,
`setBestIfHigher(score, { mode, best })`, `getInputMode()`,
`setInputMode(mode)`) is the only code touching `localStorage`, replacing
the old inline calls. This makes the already-fixed best-score-overwrite
guard a single, directly unit-tested function instead of an ad hoc patch,
and gives `localStorage` access-failure handling (Safari private browsing,
quota errors — unhandled before the rework) one home instead of none: a
failed read behaves as though nothing is stored, and a failed write is
skipped while play continues. Rejected: inline calls scattered across modules — see
[§6](#axis-6-persistencestorage-module-boundary).

**DOM template ownership.** The ~75-line template-literal string from the
old `main.ts` kept its shape; `dom.ts` owns it (only the branding text and
home-link target now come from `config.ts`) and, after mounting it, only
changes existing nodes (text, classes, attributes, `hidden`/`disabled`),
never re-templating. No Requirement demands restructuring it, and restructuring
it is exactly the kind of change that risks losing the manually-tuned
placement/spacing/alignment the Visual result requirement protects.
Rejected: moving markup into static `index.html`, a DOM-builder helper —
see [§7](#axis-7-dom-template-authoringownership).

**Lint/format, CI & vulnerability scanning.** Biome (single tool, single
config, `biome.json`; lint fails on warnings; Markdown is outside it) plus
a GitHub Actions workflow (`.github/workflows/ci.yml`, on pull requests and
pushes to `main`) running lint, format check, typecheck, test, build, and
the audit gate, as a single required check named `check`, enforced by
branch protection on `main` (which needs the repo public). `npm run check`
runs the same sequence locally. The audit gate (`scripts/audit.mjs`) runs
`npm audit` across the full dependency tree — everything in
`package.json` is a devDependency (no `dependencies` entry at all), so
there's no prod/dev split to scope the audit to. It fails on any advisory,
at any severity, not recorded with the reason it doesn't reach the browser
in the checked-in `audit-accepted.json`, per the Security requirement's
carve-out, and on any accepted entry no longer reported. Rejected: ESLint + Prettier for lint/format — see
[§4](#axis-4-lintformat-tooling); Dependabot alerts, a third-party
scanner, and manual review for vulnerability scanning — see
[§11](#axis-11-dependency-vulnerability-scanning-mechanism).

## Alternatives Considered

This rework's design decomposes into several largely-independent axes. For
each, the selected option is named with a pointer back to where it's
described in the Design Overview (no need to duplicate that description
here); every option that was *not* selected is kept with a short
description and an explicit reason it was rejected. These stay in the doc
deliberately — future work on this codebase should treat them as
already-considered-and-discarded, not fresh ideas to revisit without new
information.

### Axis 1. Module/architecture decomposition

How `main.ts` splits into units, and what pattern governs the split.

- **Chosen: functional core / imperative shell.** See [Design
  Overview](#architecture-at-a-glance).
- **Layered modules, no strict purity discipline** (e.g. `state.ts`,
  `render.ts`, `dom.ts`, `input.ts`, `config.ts`, `storage.ts`, plus an
  orchestrator) — separates concerns by file without formally enforcing
  that any one of them is pure.
  *Why discarded:* lower ceremony, but doesn't enforce the purity
  boundary that keeps the already-fixed input-queue-drop and
  best-score-overwrite bugs permanently, structurally unit-testable —
  looser boundaries can regress back into a mixed file over time, the
  exact problem this rework exists to fix.
- **MVU/reducer + event bus** (single `dispatch(event)` → reducer → new
  state → subscribers re-render).
  *Why discarded:* the event-type/subscription machinery is
  disproportionate to a ~600-line game with a handful of state-changing
  actions; the functional core gets the same testability more simply.
- **Class-based OOP** (`Game`, `Snake`, `Renderer` classes).
  *Why discarded:* mutable instance state is harder to unit-test in
  isolation than plain functions/data, and it's the largest stylistic
  departure from the current all-functions codebase of any option here,
  for no corresponding benefit.
- **ECS (entity-component-system).**
  *Why discarded:* built for many heterogeneous entities/systems; two
  snakes and one food cell don't need it — over-engineering against
  Motivation's "hygiene, not rigor" bar.

### Axis 2. State management / game loop

How game state changes propagate to canvas rendering and DOM/HUD updates.

- **Chosen: single mutable state + explicit `render`/`updateHud`
  calls.** See [Design Overview](#state--render-flow).
- **Full re-render via naive re-templating** (re-run the `innerHTML`
  template string on every state change, recreating every DOM node).
  *Why discarded:* recreating DOM nodes risks an unintentional layout
  change, which the Visual result requirement's placement/spacing/
  alignment preservation rules out, and destroys
  and recreates interactive elements on every update, breaking
  keyboard-focus continuity — conflicts with the Accessibility
  requirement.
- **Full re-render via a vDOM/diffing library** (e.g. Preact, lit-html —
  patches only changed nodes instead of recreating them).
  *Why discarded:* avoids the naive option's focus-loss risk, but adds a
  new rendering-library dependency and mental model for a UI that's a
  handful of text nodes and class toggles — disproportionate to this
  project's size.
- **Signals / fine-grained reactive bindings** (small library or
  hand-rolled).
  *Why discarded:* the selected option already removes the main problem
  signals would solve — remembering when to update the DOM — by
  centralizing HUD updates at the small, fixed set of state-changing call
  sites; a reactive-binding library would trade a new dependency for a
  benefit this project's actual DOM surface (a handful of text nodes and
  visibility toggles) is too small to need.
- **Pub-sub/event bus between input, tick, and view.**
  *Why discarded:* unnecessary indirection when there are only a
  handful of state-changing actions and module separation (axis 1)
  already isolates input from game logic.

### Axis 3. Testing stack

Framework/approach for both pure-logic unit tests and user-facing behavior
tests, including how to test canvas-rendered gameplay, since jsdom does
not implement canvas 2D drawing.

- **Chosen: Vitest for everything; canvas-testability closed via a pure
  draw-command view model.** See [Design Overview](#state--render-flow)
  and [Testing strategy](#testing-strategy).
- **Jest or `node:test`** as the general unit/DOM-test runner instead of
  Vitest.
  *Why discarded:* both work, but neither shares Vite's config/transform
  pipeline the way Vitest does — no material reason to add a second
  build/config path just for tests.
- **(a) Canvas-testability via state-only proxy testing** (assert on
  snake-body/score/collision state after an action, treating canvas
  drawing as an unverified pure function of that state).
  *Why discarded:* doesn't literally verify canvas output — the
  Automated verification requirement explicitly asks for coverage of
  "player input producing the correct in-game effect," alongside the
  screen transitions and HUD updates it also names; a bug purely inside
  draw-derivation (not state) could slip through untested.
- **(b) Canvas-testability via Playwright smoke tests** (a handful of
  real-browser e2e tests for key flows, alongside Vitest for everything
  else).
  *Why discarded:* real fidelity, but a second test runner and heavier
  CI is disproportionate to the "not enterprise-grade" bar, and overlaps
  with the manual visual check the Visual result requirement already needs.
  A plausible future addition if a real gap surfaces later — not needed
  to satisfy the Automated verification requirement now.
- **node-canvas/Cairo polyfill for jsdom, mocking `CanvasRenderingContext2D`
  and asserting on draw-call sequences, or canvas snapshot/`toDataURL`
  pixel-diffing** (three narrower variants of the canvas-testing
  question).
  *Why discarded:* each is dominated by the selected draw-command
  approach — same or weaker fidelity for equal or greater cost (a
  native-binding dependency, brittle coupling to drawing implementation
  details, or environment-dependent flakiness, respectively).

### Axis 4. Lint/format tooling

- **Chosen: Biome.** See [Design Overview](#cross-cutting-concerns).
- **ESLint + Prettier.**
  *Why discarded:* two tools and two configs is more setup and
  maintenance surface than a single-maintainer hobby project needs,
  without a corresponding need for the larger plugin ecosystem or rule
  coverage that justifies it elsewhere.

### Axis 5. Config centralization

Where branding text, theme colors, PWA manifest fields, the localStorage
key prefix, and the home-link target each live as a single source of
truth. Two live, verified instances of the underlying duplication problem
are described in the [Design Overview](#cross-cutting-concerns).

The Maintainability requirement's list of values needing a single source
of truth also names "the path the app is served under." That value is
addressed separately, in [Axis 8](#axis-8-base-path-determination):
depending which option is chosen there, it either remains a value this
axis's config module would own (a hardcoded or env-sourced base path), or
is removed from the build entirely, in which case there is nothing left
to centralize.

Not every PWA manifest field ends up centralized here: `start_url` and
`scope` are addressed separately, in
[Axis 9](#axis-9-pwa-manifest-identity-stability), which resolves in
favor of leaving them as literals precisely so this axis's config module
doesn't become a place a future edit could change them without noticing
the installed-app-identity consequence.

- **Chosen: a single `config.ts` module.** See [Design
  Overview](#cross-cutting-concerns).
- **CSS custom properties for theme and player-identity colors**,
  referenced by both `styles.css` and canvas fill code (via
  `getComputedStyle`).
  *Why discarded:* would close the color duplication too, but adds a
  second config mechanism (CSS vars + TS module) instead of one, and
  routes canvas color reads through `getComputedStyle` — an indirection
  that also cuts against the functional core's DOM-free rendering
  boundary (axis 1), versus importing a plain constant.

### Axis 6. Persistence/storage module boundary

Where `localStorage` read/write (best score, input-mode override) and
their guard logic — including the already-fixed guard that a two-player
round's combined score must never overwrite the single-player best score —
live as a module.

- **Chosen: a dedicated `storage.ts` module.** See [Design
  Overview](#cross-cutting-concerns).
- **Inline `localStorage` calls within whichever module needs them** (the
  current shape, just relocated alongside the relevant logic/shell code).
  *Why discarded:* the best-score-overwrite guard is an explicit
  top-priority correctness requirement; leaving it embedded in game-loop
  or UI-shell code makes it harder to unit-test in isolation and easier
  to regress later, and any storage-failure handling would be applied
  inconsistently across scattered call sites instead of once.

### Axis 7. DOM template authoring/ownership

How the markup itself is authored — independent of axis 1's logic
decomposition, and directly implicated by the Visual result requirement
(the reworked version must present the same placement, spacing and
alignment as today's, which came from manual iteration with no other
specification) and by axis 5 (static `index.html` markup can't `import`
a config module the way JS-built markup can).

- **Chosen: keep the current template-literal string.** See [Design
  Overview](#cross-cutting-concerns).
- **Move more markup into static `index.html`**, with JS only
  toggling/populating what genuinely changes at runtime.
  *Why discarded:* a genuine structural refactor of the DOM template —
  exactly the kind of change that risks losing the manually-tuned
  placement/spacing/alignment the Visual result requirement protects —
  for a benefit (shared static markup, less JS-templated text) no
  Requirement actually demands.
- **A small DOM-builder/templating helper** (e.g. a tiny `h(tag, props,
  children)`-style function, hand-rolled, no framework), replacing the
  template-literal string with equivalent JS calls.
  *Why discarded:* the same visual-regression risk as above, for
  benefits (typo-checking, in-isolation DOM testability) the selected
  architecture already achieves elsewhere (axis 1) without touching the
  template.

### Axis 8. Base-path determination

How the path the app is served under (`/snake/` in production today) is
decided and threaded into the Vite build, the built asset URLs, and the
PWA manifest. Ground truth before the rework: `vite.config.ts` hardcoded `base: "/snake/"`.
Production reaches the app's container through host-level Caddy, which
strips the `/snake/` prefix (`handle_path`) before proxying to the
container on its own loopback port — so the container's own `nginx.conf`
never sees or needs to know the `/snake/` prefix, but the HTML/JS/CSS the
container serves already has `/snake/...` baked into every asset URL by
the `base` build setting, which only resolves correctly because Caddy's
stripping happens to match it. This is exactly what the Maintainability
requirement now forbids ("No deployment-specific value is fixed at build
time in a way that makes the produced artifact work only at one URL
path") and what the Self-containment requirement's clone-and-run test
would catch: building and running this repo's own Docker image with
nothing else in front of it (no Caddy, no prefix-stripping), a request
for `/assets/main.js` doesn't match `nginx.conf`'s `/assets/` location
(the built HTML asks for `/snake/assets/main.js`), so nginx's catch-all
falls through to serving `index.html` itself — HTTP 200 with the wrong
content type, which the browser refuses to execute as a script/stylesheet
— rather than a clean 404, but the practical result is the same broken,
blank app.

- **Keep a hardcoded build-time literal** (today's `base: "/snake/"`).
  **Pros:** simplest possible code; matches production exactly with zero
  indirection.
  **Cons:** directly contradicts the Maintainability requirement's
  anti-requirement; fails the Self-containment clone-and-run test today,
  as described above; a single build artifact can only ever be correct
  behind a proxy that strips exactly that prefix.
  *Why discarded:* contradicts the Maintainability anti-requirement and
  fails the clone-and-run test outright — the exact problem this axis
  exists to fix.
- **Build-time value from an environment variable or config file**,
  consumed by `vite.config.ts`, defaulting to `/snake/` for production
  but overridable per build.
  **Pros:** single source of truth for the value; makes a differently-
  pathed build (e.g. a preview deployment at a different prefix)
  possible without editing source, only re-running the build with a
  different variable.
  **Cons:** still produces one artifact fixed to whichever path it was
  built for — the produced artifact still only works at one URL path,
  just a configurable one rather than a literal one; still fails the
  Self-containment clone-and-run test unless the default happens to
  match however the cloner runs it (e.g. without a stripping proxy in
  front).
  *Why discarded:* still bakes a single artifact to a single path per
  build, so it doesn't clear the Maintainability anti-requirement's bar
  any better than a literal does, and still fails clone-and-run unless
  the default happens to match the cloner's setup.
- **Chosen: a fully relative, path-agnostic build** (Vite's `base: "./"`, so
  every asset reference is relative to wherever `index.html` itself was
  loaded from, with no path value baked in anywhere).
  **Pros:** one build artifact is correct at any base path — production,
  a differently-pathed preview deployment, or a bare `docker run` with no
  proxy in front — satisfying the Maintainability anti-requirement by
  construction and passing the Self-containment clone-and-run test
  without needing Caddy's prefix-stripping to line up with anything;
  removes the value from the build entirely rather than centralizing it,
  which is a stronger answer to "single source of truth" than having one
  correct source, since there's then nothing that could drift; verified
  against the plugin version pinned in this repo (`vite-plugin-pwa`
  1.3.x) that `base: "./"` alone, with no further change, produces a
  relative manifest link, a relative service-worker registration URL,
  and relative icon references — this isn't a detail still to work out.
  **Cons:** `nginx.conf`'s catch-all fallback (`try_files ... /index.html`)
  is an internal rewrite — the browser's address bar keeps whatever path
  was requested — so a request for a path with a trailing slash or more
  than one segment nested under the app's root (e.g. `/snake/foo/`, or
  `/snake/foo/bar`) would get back an `index.html` whose relative asset
  references then resolve against that deeper address-bar path instead of
  the app's root, breaking asset loading (a request for `/snake/foo`,
  with no trailing slash and only one segment, happens to still resolve
  correctly, since relative-URL resolution drops everything after the
  last `/` in the base). So this option needs the app served only at its
  root URL, with no catch-all fallback (Design Overview → Base path).
  *Why chosen:* the only option that satisfies the Maintainability
  anti-requirement by construction rather than by discipline, and the
  only one that passes the Self-containment clone-and-run test without
  depending on an external proxy's stripping behavior lining up with a
  baked-in value. Its nested-path interaction is handled by serving only
  the root document (Design Overview → Base path) — not a reason to
  keep a build-time path value both Requirements already rule out.
- **Runtime path detection** (app reads its own mount path at runtime,
  e.g. from `document.baseURI` or a `<base>` tag, to construct resource
  URLs itself instead of relying on build-time-resolved relative URLs).
  **Pros:** none identified beyond the relative-build option — the game
  has no client-side routing or other logic that needs to know its own
  absolute path at runtime.
  **Cons:** solves the same problem as the relative-build option with
  more moving parts (explicit path-detection code to write and test)
  for no capability the simpler option lacks.
  *Why discarded:* strictly dominated by the chosen option — same
  outcome, more hand-rolled code and tests, no added capability.

### Axis 9. PWA manifest identity stability

Whether and how to keep the app's installed identity stable, given the
PWA identity constraint: the platform derives an installed app's identity
from its manifest's `start_url` resolved against wherever the manifest
itself was served from (there is no explicit `id` field declared today),
and changing that resolved identity orphans existing installations.
Today's manifest declares `start_url: "."` and `scope: "."`, and
`vite-plugin-pwa` colocates `manifest.webmanifest` with `index.html` at
the base path, so the resolved identity today is
`https://snotalabs.com/snake/`.
This is a live constraint regardless of axis 8's outcome, because the
constraint separately fixes the production URL itself as a given, not
something this rework decides.

- **Chosen: keep the current implicit, relative `start_url`/`scope`**
  (today's mechanism, unchanged).
  **Pros:** zero change from today's code; standards-compliant (the Web
  App Manifest spec's own fallback for identity when no `id` is
  declared); regardless of axis 8's outcome, none of its options change
  what path production actually serves the manifest from, so the
  resolved identity stays byte-identical to today's, satisfying the
  constraint without any new mechanism.
  **Cons:** the identity stays implicit — a future change to `scope`,
  `start_url`, or where the manifest is served, made without realizing
  the identity implication, could silently orphan installs, and nothing
  in the codebase calls that risk out explicitly.
  *Why chosen:* the identity constraint fixes the production URL as a
  given this round — a different question from base-path portability
  (axis 8) — and nothing in this round's Requirements touches
  `start_url`, `scope`, or hosting. There is no identity-affecting change
  this round to protect against, so the implicit mechanism just needs to
  keep resolving correctly, not be replaced.
- **Add an explicit manifest `id` field**, pinned to today's resolved
  identity, decoupling installed identity from `start_url`/`scope` going
  forward.
  **Pros:** makes identity explicit and independent of any future
  `start_url`/`scope`/hosting change, closing the implicit option's risk
  for good.
  **Cons:** solves a problem this round's Requirements don't pose — the
  production URL is already fixed as a constraint this round, so there
  is no planned change for an explicit `id` to protect against yet;
  adding it now is hedging against a hypothetical future rework, which
  the Motivation's "hygiene, not rigor" bar doesn't call for.
  *Why discarded:* hedges against a hypothetical future host/URL change
  no Requirement poses this round — over the "hygiene, not rigor" line.
- **Keep the implicit mechanism, but add explicit verification** (e.g. a
  documented manual check, or a test asserting the manifest's declared
  `start_url`/`scope` haven't changed) instead of changing the manifest
  itself.
  **Pros:** closes the "could silently regress" risk of the first option
  without adding a manifest field nothing currently needs.
  **Cons:** the actual resolved identity depends on where the manifest
  is *served* (production URL), not just its declared content, which a
  build-time or unit test can't observe — it could only ever check the
  declared relative values stay `"."`, which is a weaker guarantee than
  it sounds.
  *Why discarded:* the thing actually worth verifying — resolved
  identity at production's real serving location — isn't observable from
  a build-time or unit test; it would only buy false confidence at
  nonzero cost.

### Axis 10. Entry-document cache-control strategy

How `index.html` itself is cached, given the Self-containment
requirement that "a new deployment reaches users promptly... while
unchanged large assets are not re-fetched." Ground truth before the
rework: `nginx.conf`
already sets `Cache-Control: no-cache` on the manifest and service-worker
files, and long-lived `immutable` caching on `/assets/` (content-hashed)
and `/icons/` (not hashed, so a changed icon stays stale for up to a
year), but the catch-all `location /` block that ultimately
serves `index.html` sets no explicit header at all, leaving its caching
behavior to nginx's and browsers' defaults.

For a visitor with an already-installed/cached service worker, `vite.config.ts`'s
`registerType: "autoUpdate"` means the
generated service worker precaches and serves `index.html` from its own
cache and updates it in the background on the next visit — that flow, not
HTTP cache-control, is the primary mechanism behind the Installability
requirement that "a new deployment applies without prompting the user,"
and it's already in place, unchanged by this axis. What HTTP
cache-control on `index.html` governs is the first load before any
service worker is active (or if it's ever unavailable) — a narrower,
complementary case, which is what the options below actually compare.

- **Chosen: add an explicit `no-cache` header on
  `index.html`, and use it on `/icons/` instead of `immutable`**, matching the pattern already used for the manifest and
  service worker.
  **Pros:** guarantees every load revalidates against the server before
  using a cached copy, directly satisfying "reaches users promptly";
  cheap — a conditional GET against an unchanged file still returns 304
  with no body, so it doesn't defeat the "unchanged large assets are not
  re-fetched" half of the same requirement; consistent with the existing
  pattern for the other non-hashed, must-be-current files.
  **Cons:** none identified beyond the one line of config it takes to
  add.
  *Why chosen:* it's a one-line addition with no identified downside,
  gives a positive guarantee for the first-load/no-service-worker-yet
  case the autoUpdate flow above doesn't cover, and closes an
  inconsistency rather than opening a new mechanism — the manifest and
  service worker already get this treatment.
- **Rely on nginx/browser defaults** (today's status quo: no explicit
  header on `index.html`).
  **Pros:** no change needed.
  **Cons:** leaves prompt-deployment behavior to browser-specific
  heuristic freshness rules for responses with no explicit
  `Cache-Control`, which can serve a stale `index.html` from disk cache
  without even a revalidation round-trip — an unverified assumption
  standing in for an explicit guarantee the requirement asks for.
  *Why discarded:* leaves the requirement's guarantee to unspecified
  browser heuristics instead of the explicit guarantee the requirement
  and the Self-containment "defined within this repo" wording both ask
  for.
- **Versioned, atomically-swapped deploy directories** (each deploy
  writes to a fresh content-addressed path; a symlink or server-config
  swap flips which one is live), removing the need to ever cache-control
  `index.html` specially since "current" always points at the latest.
  **Pros:** strongest possible guarantee — no cache to ever be stale.
  **Cons:** new deploy-tooling infrastructure (build-and-swap scripting,
  or a different serving mechanism than a single static `dist/` in a
  Docker image) disproportionate to what one `Cache-Control` header
  already achieves.
  *Why discarded:* new deploy infrastructure to solve a problem one
  config line already solves — disproportionate to the "hygiene, not
  rigor" bar.

### Axis 11. Dependency vulnerability-scanning mechanism

How the Security requirement — "No code served to the browser... carries
a known vulnerability. Advisories in tooling whose code never reaches the
browser are acceptable, each recorded with the reason for accepting it"
— is checked, distinct from axis 4's lint/format tooling choice.

- **Chosen: `npm audit` as a CI-blocking gate**, run alongside
  lint/typecheck/test/build in the same required-check pipeline.
  **Pros:** built into the existing package manager, no new account or
  service; naturally produces a pass/fail result that fits the
  Automated-verification requirement's "every proposed change is
  automatically checked... must pass."
  **Cons:** `npm audit --omit=dev` can't do the "code served to the
  browser" narrowing the Security requirement's carve-out invites —
  `package.json` has no `dependencies` entry at all, every package
  including `vite-plugin-pwa` is a devDependency, and `vite-plugin-pwa`'s
  own transitive dependencies generate the service-worker/workbox runtime
  that ships to and runs in the browser. So the full dependency tree has
  to be audited, and the Security requirement's own accept-with-reason
  carve-out — recording, per advisory, whether that package's code
  reaches the browser — has to be applied by hand rather than mechanically
  via a prod/dev split.
  *Why chosen:* the only option producing the pass/fail result the
  Automated-verification requirement demands without a new external
  account, disproportionate for a hobby project on a single ecosystem.
  The full-tree-audit-by-hand con is a property of this project's flat
  devDependency structure and the Security requirement's own wording,
  not something a different tool would avoid — the requirement already
  anticipates by-hand accept-with-reason triage.
- **GitHub Dependabot alerts** (passive advisory notifications on the
  repo, no CI gate).
  **Pros:** zero setup beyond enabling a repo setting; catches the same
  advisories `npm audit` would.
  **Cons:** advisory only — nothing stops a vulnerable change from
  landing, which doesn't satisfy "every proposed change is automatically
  checked... must pass"; would need pairing with a CI gate anyway to
  meet the requirement, at which point it's redundant with the first
  option.
  *Why discarded:* advisory-only, so it can't alone satisfy "must pass";
  pairing it with a gate anyway makes it redundant with the chosen option
  rather than an alternative to it.
- **A third-party scanning service** (e.g. Snyk).
  **Pros:** broader vulnerability database and remediation guidance than
  `npm audit` alone in some ecosystems.
  **Cons:** a new external account/service and its own config for a
  hobby project where `npm audit` already covers the same npm-ecosystem
  dependencies this project has — disproportionate to the "hygiene, not
  rigor" bar.
  *Why discarded:* new external account/config duplicating coverage
  `npm audit` already provides over this project's npm-only dependency
  tree — disproportionate to the stated bar.
- **Manual periodic review** (e.g. checking for advisories by hand before
  releases, no automation).
  **Pros:** no tooling to set up.
  **Cons:** directly contradicts the Automated-verification requirement,
  which requires every proposed change to be automatically checked, not
  reviewed on some other cadence.
  *Why discarded:* directly contradicts the requirement that every
  proposed change be automatically checked, not reviewed on a separate
  cadence.

## Implementation Plan

The steps run in order. Each one ends with the whole check suite green.
The Design Overview says *what* is built; this section says in what order,
how each step is checked, and the test harness's contract with the app.

### Conventions

- **Branch and PR.** All work is on `production-grade-rework` (PR #2, retitled
  once implementation starts). Commit at every substep. Push at the end of
  every step so CI runs on it. It stays the only open PR on this repo until
  it merges in Step 10. Any fix PRs in Step 11 and the docs PR in Step 12 then
  reuse the same branch name, restarted from `main` each time.
- **Who.** Items marked **Nils** need Nils, on real devices. Everything else
  is the agent's. The agent has no browser of its own, so its browser checks
  ("headless check" below) run in a throwaway headless Chromium container
  started for the check and removed afterwards, on host networking. Local
  checks reach the app at `localhost`, so service workers register (they
  need a secure context), and "network off" means stopping the app's
  container. Checks of preview and prod go to the origin server directly
  (as `curl --resolve` does), still through Caddy and TLS, so Cloudflare's
  bot challenge doesn't interfere; the Cloudflare path is checked
  separately, after the purge, in Step 11. The headless check drives the app, plays a
  few moves of each mode in each layout, and looks at the screenshots. This
  is a one-off check, not a test suite, and nothing is added to the repo.
- **Step gate.** A step's box is ticked only when all of these hold: lint,
  typecheck, test, build and audit pass locally and in CI on the pushed head;
  a fresh read-only subagent has reviewed the step's diff against Requirements
  and the Design Overview, looping until it reports only nits; and the
  step-specific checks below pass. Coding subagents work in a git worktree,
  and their diff is reviewed before it is kept.
- **Deliberate deviations.** Each deviation in the Requirements is first
  written as an expected-failing test, or, for serving behaviour jsdom
  can't see, a check (Step 2, or the step named below where
  jsdom can't observe it). It switches to a normal passing test in the step
  that rewrites the code it lives in, never earlier or later:

  | Deviation | Expected-failing test written in | Switches to passing in |
  |---|---|---|
  | Theme colours collapse to one value | Step 4 (config sync test) | Step 4 |
  | Game stays playable when storage is unavailable at boot, or refuses a write mid-game (best-score update, layout override) | Step 2 | Step 4 |
  | On-screen turn controls operable from the keyboard | Step 2 | Step 8 |
  | Screen changes clear focus; Enter/Space then do the screen's shortcut, and a control the user focuses gets the key (pause, game over, Menu during play) | Step 2 | Step 8 |
  | `?players=` no longer stripped | Step 2 | Step 8 |
  | Resume doesn't advance a step | Step 2 | Step 8 |
  | Unknown paths under the app: 404 online, never the app offline | Step 3 (Docker image and headless checks) | Step 3 |

  If a deviation fix changes markup, the booted-markup snapshot is updated
  in the same switch, and only for that change.

- **Earlier sections.** If a step shows that Requirements or the Design
  Overview is wrong, fix that section in the same branch before continuing,
  and propagate the fix forward. Don't build around the error.
- **Audit advisories.** An advisory is accepted only with a recorded reason
  it doesn't reach the browser. One that can't be shown to stay out of the
  browser is fixed in the step where it surfaces, with the build output
  compared against the previous build. A new one published mid-plan is
  handled in the step where it turns CI red.

### Deploy procedures

Defined once here, used by Steps 1, 3, 9 and 11. The mechanics are in
`~/src/snota-labs-setup/README.md`; fetch and fast-forward it before relying
on it.

- **Preview** (Steps 3 and 9): use the README's "Publish a manual preview",
  at `https://preview.snotalabs.com/snake/`. Builds are published as built,
  with no base override. Check the slot's `_meta.json` before overwriting
  it. If there is none, ask Nils once before the first overwrite. A preview is plain static files
  served by the root site's nginx, so it shows nothing about this repo's
  `nginx.conf`. That is checked against the Docker image instead.
- **Production** (Steps 1 and 11): use the README's "Deploy a production
  application", building from a clean checkout of the exact commit, with a
  SHA-tagged image and `compose.yaml` pinned to that tag. The Caddy route
  stays as it is. Keep the previously deployed image. **Rollback** means
  pointing `compose.yaml` back at that tag and running `up -d`. After each
  deploy, rollback included, first: **Nils** (or Zoidberg, which holds a
  zone token) purges Cloudflare's whole cache for the zone (the site is
  small, and a single-URL purge would miss `sw.js`, the manifest and
  icons). Preview needs no purge: Caddy sends `no-store, no-cache` on the
  preview host, so Cloudflare doesn't cache it. Then: the container is up with clean logs, a direct-origin `curl` gets
  200 for `/snake/`, and a headless check passes.
- **Devices.** Preview is its own origin, so it shares no stored data or
  service worker with prod, and any device can be used for it.
  - **Existing-install device:** the iPhone holding the long-lived prod
    copy, both as a home-screen app and in Safari (on iOS these two keep
    separate data). Right before each prod deploy, **Nils** notes the stored
    values in both (Best, and the control-type override if any); they are
    compared right after. The plan was to read them from `localStorage`, and
    the loaded script's file name, in a Mac's Safari Web Inspector. Without a
    Mac, Nils agreed to reading them in-app instead (start one player, read
    Best, pause at once, read the selected layout), which Steps 1 and 11
    used.
  - **Test devices** for Step 9: at least an Android phone, an iPhone, an
    iPad and a Mac.

### Testing approach

The baseline for behaviour is `main` at `33e1eb8`. The baseline for visuals
is prod, which Step 1 brings to `33e1eb8`. Its predecessor `5e088d1` already
looked identical, since `5e088d1..33e1eb8` changes only logic in `main.ts`.

| Suite | Scope | Written in | Then |
|---|---|---|---|
| Characterization (jsdom, black-box) | The booted app, driven through the [boot contract](#boot-contract): screen flow, HUD per mode and layout, input → in-game effect, persistence, input-mode detection and override, iOS note, rule outcomes visible in the DOM (points per food, level threshold, round end, draw, tally), and a snapshot of the booted markup | Step 2, passing on today's `main.ts` unmodified | Runs unchanged through Steps 3–8, apart from the deviation switches. Kept for good as the user-facing-behaviour suite |
| Config sync | Static copies in `index.html` and `styles.css` that can't import `config.ts` must equal its values | Step 4 | Permanent |
| Storage unit | Exact key names and value formats, the best-score guard (two-player can't change it), failure handling at read and at write | Step 4 | Permanent |
| Core unit | Every game rule listed under Automated verification except the best-score guard (Storage unit), plus turning relative to the last accepted direction, screen-flow transitions, and that food never lands on a snake. Written from the Requirements, not from the new code | Step 5 | Permanent |
| Render unit | Draw commands: board only before the first round; food; one snake in single-player, two in two-player, each in its player colour; head distinct from body | Step 6 | Permanent |
| `dom.ts` / `input.ts` unit | Only what the black-box suite reaches awkwardly: in `dom.ts`, branding from `config.ts`, updates never replacing or adding elements, focus cleared only on a screen change; in `input.ts`, `keyAction`'s key mapping and the swipe threshold | Steps 7–8 | Permanent |

Where CSS decides whether something is visible (panels, best tile, menu
button, home link), the jsdom tests assert on the state attributes the CSS
selects on. The CSS itself is covered by the visual check. Things that are not
automated, by design: visual result, cross-engine behaviour, PWA install,
offline and update, perceived speed, and real-server headers. Steps 3, 9 and
11 check these. Steps 5–8 also need a headless check of both modes in both
layouts before the gate, because they touch state or what's drawn and shown,
which nothing automated covers until Step 9.

### Boot contract

This is what the characterization harness (`test/harness.ts`) relies on.
It needs no test hook in the app. Evaluating the entry
module in a document that contains `#app` boots the app. While running, the
app reads only the following inputs, all of which the harness stubs or
controls:

- `localStorage`: seeded, inspected, or made to throw at read or at write.
- `matchMedia`: answered per query (the hover/pointer query and
  `(display-mode: standalone)`), and able to fire `change`.
- `navigator`: platform, `userAgent`, `maxTouchPoints`, and the standalone
  flag.
- The URL: `location.search` set before boot; `history.replaceState`
  observed.
- `requestAnimationFrame` timestamps: a manual clock.
- `Math.random`: scripted so food lands on the cell the test wants. The
  draw protocol is part of the contract and the core keeps it: two draws
  per try, x then y, retrying while the cell is occupied by an active
  snake. Food is placed once at boot, at every round start and after every
  meal, so the scripted sequence lines up across the rewrite.
- `canvas.getContext("2d")`: a no-op sink. Draw output is not asserted here.
- `Element.setPointerCapture` and pointer events, which jsdom lacks.
- Focus and native activation, which jsdom lacks: the harness sets focus
  with `focus()` (as Chromium does on click) and models a button's native
  activation. Enter: a click after the keydown, unless its default was
  prevented. Space: a click on keyup, unless the default of the keydown or
  the keyup was prevented. The click goes to the keydown's target, with
  `detail` 0. A pointer press is pointerdown, pointerup, then a click with
  `detail` 1. `document.activeElement` is observed.

Tests observe the app through the DOM (`data-screen`, `data-mode` and
`data-input-mode`, HUD and overlay text, `hidden`/`disabled`), the URL, and
`localStorage`. Start timing is pinned loosely, as the original behaviour: a
round's first step falls due no later than one step interval after the
last frame before the start input (in practice, on the very next frame). Exact
step timing is asserted only after a step has been observed. Each test gets
its own window (Vitest's jsdom environment
gives one per file by default, so the harness creates them), so no
listener, animation frame or `<html>` attribute from an earlier app
instance can reach it. The harness loads `src/`'s modules itself, one
evaluation per window, so app modules import only each other and
stylesheets, and don't use `import.meta`. Steps
3–8 kept this contract, so the suite ran unchanged; later changes keep it
too.

### Step 1. Tooling, CI, repo protection, prod at `main`

- [x] Add Vitest (jsdom), Biome and the scripts for lint, format check,
      typecheck, test, build and audit. Exclude today's source files from
      Biome, and let the test run pass with no tests, both until Step 2. The
      code being characterized stays byte-identical until then. Ignore
      `.claude/` (subagent worktrees) in git, Biome and Vitest.
      *Done: `npm run check` runs them all. Markdown is also kept out of
      Biome.*
- [x] Audit triage of whatever `npm audit` reports at that point, at any
      severity, per Conventions → Audit advisories. Build-time-only ones go
      in a checked-in accepted list with their reason; the audit gate fails
      on anything not on it. Clearing those by refreshing the lockfile waits
      until Step 3, where the build output is checked.
      *Done: `audit-accepted.json` (35 advisories, all build- or dev-server-only,
      none from the workbox runtime packages that ship in `sw.js`);
      `scripts/audit.mjs` also fails on stale entries. Adding the new tools
      bumped three build-time packages in the lockfile; `dist/` was checked
      byte-identical to `33e1eb8`'s build.*
- [x] One CI workflow on pull requests and on pushes to `main`. It runs every
      check above and gives one stable check name for branch protection to
      require. Let it run once on PR #2, so the check name exists to select.
      *Done: `.github/workflows/ci.yml`, check name `check`, green on PR #2.*
- [x] **Nils:** make `snota-labs/snota-snake` public, then protect `main`:
      changes only through a PR, and the CI check required, with no bypass
      for administrators. Beforehand, scan
      the full git history for secrets, and accept that commit author names
      and emails become public. Making the repo public can't be undone in
      practice, because anything published may already be cached or copied.
      *Done 2026-12-13: gitleaks over all 93 commits found nothing. Ruleset
      "Protect main" (id 29421949) on the default branch: PR required (0
      approvals), required check `check`, deletions and force pushes
      blocked, empty bypass list. To recover from a stuck state, disable the
      ruleset temporarily rather than adding a bypass.*
- [x] Deploy `main` (`33e1eb8`) to prod per [Deploy
      procedures](#deploy-procedures), keeping the `5e088d1` image. This
      ships PR #3's fixes on their own, separately from the rework.
      *Done 2026-12-13: image `snotalabs-snake:33e1eb8`, previous compose
      kept as `/srv/snotalabs/snake/compose.yaml.5e088d1.bak`, `5e088d1`
      image kept. Origin serves `assets/index-Cvlx32SP.js`. Zoidberg purged
      the zone. Headless check passed (both modes, both layouts, no page
      errors).*
- [x] **Nils**, on the existing-install device (Deploy procedures →
      Devices): the new build is loaded without a prompt, and the stored
      values are unchanged.
      *Done 2026-12-13, without a Mac: values read in-app instead (start one
      player, read Best, pause at once, read the selected layout). Safari
      Best 10, home-screen app Best 20, both Phone/tablet layout, unchanged
      after the deploy, no prompt. The loaded script name wasn't checked on
      the device; this deploy changes logic only. Step 11 used the same
      in-app reading, agreed with Nils as the substitute for the Web
      Inspector.*

### Step 2. Characterization tests against today's `main.ts`

- [x] Harness per the [boot contract](#boot-contract).
- [x] Cover everything in the Characterization row of [Testing
      approach](#testing-approach), working through Requirements →
      Functional, item by item, for each mode and each layout where they
      differ. Observe in-game effects through outcomes the DOM shows (score,
      level, round end, result text), with food placed via the randomness
      control.
- [x] Write the five Step 2 deviations from the [Conventions
      table](#conventions) as expected-failing tests, and check that they do
      fail on today's code.
- [x] Confirm the whole suite passes on `33e1eb8`'s `main.ts`, unmodified.
- [x] Then bring every file under Biome (format and lint fixes). This is the
      first source change, and the suite stays green across it.

      *Done: `test/` (harness, four characterization files, deviations).
      194 tests: 168 pass, 26 expected-fail (`test/app-deviations.test.ts`,
      each commented with the step that switches it). Three fresh review
      rounds; mutation runs showed 28 of 30 rule mutations caught (the two
      survivors are unobservable in play). Biome: formatting plus three
      `forEach`→`for…of` in `main.ts`, built CSS byte-identical; lint fails
      on warnings. `index.html` is linted but not formatted (Biome's HTML
      formatter is off by default). Findings that shaped later steps: a
      non-numeric stored best shows "NaN" forever (pinned as today's
      behaviour); a head swap is a draw; any resume fix must drop a pending
      re-base when a new round starts.*

### Step 3. Build and serving

- [x] Relative base (Design Overview, Base path). Add a `.dockerignore`.
      Without one, `COPY . .` copies the host's `node_modules` and `dist`
      over the image's `npm ci` result, so the image depends on the machine
      that built it.
- [x] Root-only serving, per Design Overview → Base path: `nginx.conf` drops
      the catch-all fallback, so any other path that matches no file is a
      404 and nginx never redirects. The service worker's navigation
      fallback is set explicitly to off (the plugin enables it by default),
      and its precache ignores query parameters. The app never
      runs at a nested document URL; serving it there would resolve the
      manifest's `start_url` and the service worker's scope against the
      nested path, an identity hazard, not just broken assets.
- [x] `index.html` and `icons/` cache headers (Design Overview,
      Entry-document caching).
- [x] Refresh the lockfile to clear the build-tool advisories, and prune the
      accepted list to match. If `vite-plugin-pwa` moves off 1.3.x, re-check
      the relative-references finding the Design relies on (Axis 8).
- [x] Build output: every reference is relative (HTML, manifest link,
      service-worker registration, icons, precache list), and nothing in it,
      `sw.js` included, contains the app's path. `sw.js` registers no
      navigation route. The generated
      `manifest.webmanifest` equals `main`'s field for field. This is the
      identity check, and `start_url` and `scope` must still be `"."`.
- [x] Docker image from a fresh clone, with nothing in front of it. (First
      confirm the unknown-path checks fail on today's image.) Headers
      are as `nginx.conf` defines (no-cache for `index.html`, `icons/`, the
      manifest and the service worker, checked on `/` and `/?players=2` too;
      immutable for `assets/`; the manifest content type). The root, with
      and without `?players=2`, is 200. Unknown paths at each depth (`/foo`,
      `/foo/`, `/foo/bar`, `/foo/bar/`) and the asset directories with and
      without a trailing slash (`/assets`, `/assets/`, `/icons`, `/icons/`)
      are 404,
      never a redirect. Headless check: the game is playable. With the
      service worker active, `/foo` and `/foo/bar/` give the 404 while the
      network is on and the browser's offline error while it is off, never
      the app or a blank page; the root and `?players=2` load offline.
- [x] First preview deploy per [Deploy procedures](#deploy-procedures),
      published without `--base`. Headless check.
      *Done at `e4c2420`, CI green. Today's image served the app at every
      unknown path and redirected `/assets`, `/icons`; the new image gives
      404 with no `Location` anywhere, with headers as specified. Headless
      (service worker active): `/foo`, `/foo/bar/` 404 online and the
      browser's error offline; root and `?players=2` load offline; `/index`
      serves the app from the precache (Workbox `cleanURLs`, allowed by
      Requirements). Lockfile refresh cleared 31 advisories with output
      byte-identical; 4 remain accepted (glob/minimatch in workbox-build).
      Preview published at `https://preview.snotalabs.com/snake/` without
      `--base`, replacing Zoidberg's `5e088d1` test publish.*

### Step 4. `config.ts` and `storage.ts`

- [x] `config.ts` holds the values the Design Overview's module table
      assigns to it, including the icon paths. `vite.config.ts` takes the
      manifest's name, short name, description, colours and icons, and
      `includeAssets`, from it.
      `start_url` and `scope` stay literals in `vite.config.ts`, next to a
      comment naming the PWA identity constraint.
- [x] Theme colour collapses to `#101318`, the manifest's value, which is
      also the page background. The `<meta theme-color>` moves from
      `#111827`, which also changes the title or status bar colour of
      Chromium-based installed apps. That is part of the accepted deviation.
      The generated manifest is otherwise unchanged from Step 3.
- [x] Config sync test for the copies in `index.html` (title, app title,
      description, theme colour, icon links) and `styles.css` (the player
      colour variables, their `-strong` variants and `rgba()` copies, and the
      page background). The `#111827` values in gradients and `color-mix()`
      are design colours, not the theme colour; they stay as they are and
      are not synced. The test starts as expected-failing on the theme colour
      and passes once the colour collapse lands.
- [x] `storage.ts` per Design Overview → Persistence boundary. Key names are
      built from the config prefix and come out exactly
      `snota-snake-best` / `snota-snake-input-mode`. Value formats and the
      handling of invalid stored values stay as today. If storage fails at
      read, it behaves as though nothing is stored; a failed write is
      skipped and play continues. Unit tests.
- [x] `main.ts` uses both modules. Switch the storage-failure test to
      passing.
      *Done at `c9ca51c` plus review nits. Manifest and built CSS
      byte-identical to Step 3; only `<meta theme-color>` changed. The sync
      test catches a mutated copy. Board gradient and grid colours stay in
      `main.ts` for now; Step 6 settles them (into `config.ts`, or kept as
      painter design constants). `setBestIfHigher` compares against the
      in-memory best, as today. Vitest needed `css.include` for
      `styles.css?raw`.*

### Step 5. Pure core: `game-logic.ts`

- [x] Build the core per Design Overview → [Core surface](#core-surface).
      `tick` is rewritten as a function from state to new state (Design
      Overview Cons). The tuning constants move with it.
- [x] Core unit tests per [Testing approach](#testing-approach).
- [x] `main.ts` drives game state only through the core. Rendering and DOM
      code stay inline for now. Headless check.
      *Done at `b3f012e` plus review tests. API: `initialState`,
      `startGame`, `nextRound`, `pause`, `resume`, `queueDirection`, `turn`,
      `tick` (all state→state, random injected), queries `stepMs`,
      `activeSnakes`, `roundStarted`, `wrap`; tuning constants exported.
      `main.ts` holds one reference to the immutable state. The previous
      best passed at round start is the in-memory best, as today.
      `queueDirection` stays unguarded by screen (today's behaviour; only
      on-screen turn controls must be inert outside play, enforced in
      `turn`). Review mutation run: 28 of 34 caught, then the level-persist,
      level-on-death and `roundStarted` gaps got tests; the other three are
      unobservable. Headless check passed.*

### Step 6. `render.ts`

- [x] Split into a function that turns state into draw commands, with colours
      from `config.ts` (the board gradient and grid colours left in
      `main.ts` by Step 4 go there too, or are kept as named painter design
      constants), and a thin painter that reproduces today's look
      (gradient, grid, glow, rounded cells). Render unit tests.
- [x] Headless check against prod: same board appearance in both modes.
      *Done at `b4e8d3e` plus a game-over render test. Commands: `board`,
      then food, then each active snake head-first, colours from
      `config.ts`; `paint(ctx, commands, width, height)`. Board gradient
      and grid colours are named painter design constants in `render.ts`
      (styling only, one copy). Deterministic headless comparison (scripted
      `Math.random`, manual frame clock) is pixel-identical to prod for
      start, single-player and two-player in both layouts; Step 5's build
      was too.*

### Step 7. `dom.ts`

- [x] Move the template over unchanged, apart from branding text and the
      home-link target, which now come from `config.ts`. Then add the node
      references, `updateHud`, and the screen and overlay toggles. The
      booted-markup snapshot from Step 2 must still match.
- [x] Unit tests where useful. Headless check of every screen in both
      layouts.
      *Done at `538dc5f`. `mountDom(root)` returns node refs plus
      `updateHud`, `showResult`, `setOverlayVisible`, `showInputMode`,
      `setIosInstallNoteVisible`; template byte-identical, snapshot
      unchanged. Deterministic headless comparison pixel-identical to prod
      on start, both modes, pause, two-player game over and the menu from
      game over, in both layouts. Device-detection ownership added to the
      module table (`input.ts` / `main.ts`).*

### Step 8. `input.ts` and thin `main.ts`

- [x] `input.ts` turns raw events into commands. The on-screen turn controls
      become keyboard-operable: Enter and Space on a focused turn button
      each produce one turn during play, despite the global key handling
      (which today blocks Space's default action), and one pointer press
      still produces exactly one turn. The tests send the keys through the
      harness's native-activation model, so a double turn shows. Unit
      tests. The headless check, in the Phone/tablet layout (the keyboard
      layout hides the turn controls), confirms in Chromium that Enter,
      Space and a pointer tap each give exactly one turn, not two.
- [x] Every screen change clears keyboard focus. Enter/Space then do the
      screen's shortcut; once the user focuses a control, that control gets
      the key. Tests, each with both Enter and Space, each asserting focus is
      cleared after every screen change and that each action fires once:
      - focus and activate "1 player", Escape, key → the round resumes;
      - focus and activate "2 player", end the round, key → next round,
        tally kept (today Enter here also clicks the hidden button and
        resets the tally);
      - at pause, focus "2 player", key → a new two-player game, not a
        resume;
      - focus "Menu" at game over, key → menu, and resuming returns to the
        same game-over overlay (today Enter also starts a fresh round);
      - focus "Menu" during play (keyboard layout, one player), key → menu.

      Those that behave the same today are ordinary characterization tests
      apart from the focus-cleared assertion, which is what makes them fail
      today. The headless check confirms the same in Chromium.
- [x] `main.ts` shrinks to wiring plus the loop. It no longer strips
      `?players=`, and resume restores the part of the step already elapsed
      ([Core surface](#core-surface)). Remove leftover dead code. Headless
      check.
- [x] Switch the four Step 8 deviation tests to passing.
- [x] Whole-branch review by a fresh read-only subagent against Requirements
      and the Design Overview, looping until it reports only nits. It also
      explicitly confirms the requirements no test or check covers: no
      user-supplied content is rendered, every single-source-of-truth value
      has one home, correctness doesn't depend on another repository's
      configuration, and each Non-Goal still holds. Acceptance then runs on
      the code that will merge. Any later code change re-runs the checks it
      affects.

      *Done at `b63e9a3`. `input.ts` exports `keyAction`, `swipeDirection`,
      `bindInput` and `detectInputPresentation`; `main.ts` is wiring, the
      loop and step timing (`pendingRebase` restores the elapsed part on
      resume). Headless: Enter, Space and a tap on a turn control each give
      one turn; every focus case passes; `?players=` kept; pixel-identical
      to prod on the same six screens as Step 7, in both layouts.
      Whole-branch review: no
      blocking findings, and all four uncovered requirements confirmed. Its
      nits were fixed: `input.ts` unit tests, `passWithNoTests` removed, and
      a detected layout change (not a user's choice) clears focus.*

### Step 9. Acceptance

- [x] Preview deploy of the reviewed head.
      *Done: `78c8e5c` published to preview without `--base`.*
- [x] Re-run Step 3's build-output and Docker image checks on the final
      build and image.
      *Done at `78c8e5c`. Build output: all references relative, no app
      path anywhere, no navigation route in `sw.js`, manifest equal to
      `main`'s (`start_url`, `scope` `"."`). Image from a fresh clone:
      headers and statuses as in Step 3, no `Location` anywhere, its JS
      byte-identical to the preview's; both modes playable in both layouts
      with no console errors; with the service worker active, `/foo` and
      `/foo/bar/` 404 online and the browser's error offline, root and
      `?players=2` load offline.*
- [x] **Nils, upgrade rehearsal** on one iPhone, both in Safari and as a
      home-screen app. First remove any preview home-screen app and clear
      the preview site's data in Safari. Publish `33e1eb8` to preview, add
      it to the home screen, and in both Safari and the home-screen app play
      once so there is a Best and pick the non-default control type. Publish the
      reviewed head over it. Then: the new build loads without a prompt, it
      is the same home-screen app, the stored values are kept, and with the
      network off it launches (and, in Safari, `?players=2` reloads).
      *Done: `33e1eb8` then `78c8e5c` on preview; all four checks passed
      in Safari and the home-screen app.*
- [x] **Nils, preview next to prod**, on the test devices (Deploy
      procedures → Devices).
      *Headless support so far (not a substitute for the devices): both
      modes playable with no console errors, and Enter, Space and a tap on
      a turn control each give one turn, focus cases pass and `?players=`
      kept, in Chromium, WebKit and Firefox. Phone landscape (844×390,
      932×430, 1000×460): board and controls at the same boxes as prod.
      Nils's iPhone landscape screenshot of preview shows the same layout. Nils: visual
      result, device matrix, accessibility and deviations all OK on the
      devices; the only differences seen were phone landscape and the
      desktop layout on a phone, neither of them a goal.*
  - [x] Visual result. Placement, spacing and alignment match prod for
        start, single-player, two-player, pause, and game over (both modes),
        in both layouts, on a phone in portrait, a tablet and a desktop. Phone
        landscape looks as it does on prod, which is cramped by design.
        Controls clear the insets on a notched phone. A swipe on the board
        doesn't scroll or pull-to-refresh, and rapid taps on the controls
        don't zoom or select text. Heads are readable as heads.
  - [x] Device matrix: Blink (Chrome on desktop and Android), WebKit (Safari
        on macOS and iOS), Gecko (Firefox on desktop and Android). On each,
        play both modes in the device's natural layout and switch layout
        manually. Speed and input responsiveness feel like prod.
  - [x] Accessibility: a keyboard-only pass through every screen on desktop
        Chrome, Safari and Firefox. Enter and Space on a focused turn button
        (Phone/tablet layout) each give exactly one turn. The Step 8 focus cases behave as
        specified, with each key firing once. (Safari only Tabs to buttons
        with "Press Tab to highlight each item" on.) Focus is always
        visible. Accessible names make sense in the browser's accessibility
        tree.
  - [x] Deviations as specified: keyboard turns, focus cleared on screen
        change (including Menu during play), `?players=` kept in the
        URL, resume without a jump, one theme colour.
  - [x] PWA on preview. Add it to the home screen on Android and on iOS. It
        runs offline once cached. Publish another preview build that visibly
        differs (a marker on a throwaway local commit, never pushed), confirm
        it applies without a prompt, then republish the reviewed head. The
        iOS install note appears in Safari and not in the installed app.
- [x] Fix whatever comes up on the branch, each fix with a test where one can
      express it. Re-run the affected checks.

      *Done. PWA: installed on Android and iOS and runs offline; a
      throwaway marker build (local commit `1ba0a63`, never pushed) applied
      without a prompt in the Android app, the iOS home-screen app and iOS
      Safari, and `78c8e5c` was republished over it the same way. The install
      note does not show in the installed app. (The long marker title
      overflowed the start screen at phone width; the real title fits.)
      Nothing came up that needed a fix.*

### Step 10. Requirements traceability, review, merge

- [x] Traceability matrix in PR #2's description. Each item under
      Requirements, its Constraints and its Non-Goals gets its evidence: a
      named test, a Step 3 or 9 check, a finding of the Step 8 whole-branch
      review, or *pending prod* (PWA identity, data preserved, update without
      prompt on the existing install, headers through Caddy and Cloudflare).
      Any item without evidence goes back to the step that owns it.
- [x] Audit: every remaining accepted advisory has its reason, and none
      reaches the browser.
      *Done: matrix in PR #2's description, every item with evidence or
      pending prod. Audit: 4 accepted (glob, minimatch under
      `workbox-build`), each with its reason; none of their code is in
      `dist/`.*
- [x] **Nils** reviews PR #2 and gives an explicit LGTM. Merge with CI green,
      as branch protection requires. CI then passes on `main`.
      *Done 2026-12-15: Nils's LGTM; merged with a merge commit, CI green,
      and CI also passed on `main` at `3ae598d`.*

### Step 11. Production deploy and post-deploy verification

- [x] Deploy `main`'s merge commit per [Deploy
      procedures](#deploy-procedures), keeping the `33e1eb8` image.
- [x] Through Caddy, using a direct-origin `curl`: the Step 3 header and
      status checks pass under `/snake/`, the unknown paths are 404 and
      nothing redirects outside `/snake/`.
- [x] **Nils**, after the deploy's Cloudflare purge, through Cloudflare in a
      fresh private window's devtools: `index.html`, `sw.js`, the manifest
      and an icon arrive with the no-cache headers, not served stale from
      Cloudflare's cache (`cf-cache-status`).
- [x] **Nils**, on the existing-install device:
  - [x] the update applies without a prompt (it may take a relaunch);
  - [x] it is still the same installed app: same home-screen entry, launches
        standalone, no second install offered;
  - [x] the stored values match those noted right before this deploy;
  - [x] with the network off, it launches (and, in Safari, `?players=2`
        reloads).
- [x] Fill in the *pending prod* rows of the matrix.
- [x] **On failure:** roll back, fix on a new PR (Conventions), redeploy,
      verify again. Step 12 waits until this step passes.

      *Done 2026-12-15: `3ae598d` deployed. Image `snotalabs-snake:3ae598d`
      built from a clean clone of GitHub `main` after `npm run check` passed
      (304 tests); `/srv/snotalabs/snake/compose.yaml` pinned to it, the
      previous compose kept as `compose.yaml.33e1eb8.bak`, `33e1eb8` image
      kept. Container up, logs clean. Direct to origin through Caddy: every
      Step 3 header and status check passes under `/snake/`, the unknown
      paths are 404, and the only redirect is Caddy's own `/snake` →
      `/snake/`. Headless check against prod passed: both modes, both
      layouts, no errors, service worker registered. Zoidberg purged the
      whole zone. Through Cloudflare (checked by the agent with `curl` and
      a browser user agent rather than in Nils' devtools) the page, `?players=2`, `index.html`
      and the manifest arrived `no-cache` (`cf-cache-status` DYNAMIC), but
      `sw.js`, `registerSW.js`, the workbox file and the icons arrived as
      `max-age=14400`: the zone-wide Browser Cache TTL (4 h) was rewriting
      the origin's `no-cache` on file types Cloudflare caches, as it already
      did before the rework. Zoidberg set Browser Cache TTL to "Respect
      Existing Headers" and purged again; after that all of them arrived
      `no-cache`, nothing was served stale, and `assets/` stayed
      `public, max-age=31536000, immutable`. Existing-install iPhone,
      checked by Nils with values read in-app as in Step 1 (agreed as the
      substitute for the Web Inspector): before the deploy, Safari Best 40
      and home-screen app Best 20, both Phone/tablet; after it the update
      applied without a prompt, it is the same installed app, the values are
      unchanged, it launches with the network off, and `?players=2` reloads
      in Safari. The prod rows of PR #2's matrix are filled in.*

### Step 12. Final reconciliation

- [x] Bring `DESIGN.md` in line with what was built: module table, core
      surface, boot contract, testing strategy, CI and serving. Every box
      before Step 12 is ticked.
- [x] README: how to run the checks.
- [x] `snota-labs-setup`: correct anything this rework made untrue, such as
      the claim that frontend builds need the matching base path, or the
      preview `--base` step for snake. Do it in that repo's own PR.
      *snota-labs/snota-labs-setup#37: relative base and previews without
      `--base`, plus Cloudflare's "Respect Existing Headers" setting.*
- [x] Delete `WA.md`, the pointer to it at the top of this file, and any
      other mention of it.
- [x] Docs-only PR, then **Nils**' LGTM, then merge.
      *Done 2026-12-15: PR #4 and snota-labs/snota-labs-setup#37, Nils's
      LGTM on both, merged.*
