# Snota Snake — Production Grade Rework

See `WA.md` for how we are working on this. That file is temporary;
this one is the durable record.

## Motivation

Snota Snake is a small browser Snake game (single-player and local two-player)
deployed at `https://snotalabs.com/snake/` as an installable PWA. It was built
quickly, exploratory/"vibe-coded" style: game state, input handling,
rendering, DOM templating, and HUD updates all live together in one ~600 line
`src/main.ts`, with no tests, no lint/format tooling, and no CI. (The PWA
plumbing itself — generating the manifest and service worker — is already
handled by `vite-plugin-pwa` in `vite.config.ts`; the values fed into that
plugin are still subject to the same scattering problem as everything else.)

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
deployment are scattered rather than each having one home. Branding text is
repeated across three files, and the theme colour is declared twice with two
different values that have already drifted apart. Cleaning that up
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
can take keyboard focus become operable from the keyboard; the `?players=`
URL parameter is no longer stripped from the address bar (nothing reads it to
select a mode today, so only the stripping is real behaviour); the two
declared theme colours, which have drifted apart, collapse to one value —
changing whichever of the two loses; and resuming a paused game no longer
advances the game by one step before play continues.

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
  either, so an in-progress two-player round on a phone cannot be paused.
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
- Any URL under the app's path loads the app.
- Whatever the serving environment must do to make prompt deployment, cache
  reuse, and any-URL loading true is defined within this repo.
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
- Any control that can take keyboard focus can be operated from the keyboard.
  This is a deliberate deviation: the on-screen turn controls cannot be
  operated from the keyboard today.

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

`main.ts` shrinks to a thin **orchestrator** that wires together five
single-purpose modules. Game rules live in one **pure** module with no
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

    input -->|direction / turn commands| main[main.ts<br/>orchestrator]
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

**Pros:** the resume-step bug — the one fix still required — is confined
to `main.ts`'s own small, isolated loop-scheduling code rather than
buried in a 600-line file, which is what makes it findable in the first
place; the input-queue-drop and best-score-overwrite bugs, already fixed
ad hoc in the current code, are pure-logic bugs whose fixes land as
core/storage unit tests with no mocking, making them structurally
regression-proof rather than one-off patches; module boundaries map
directly onto the Automated verification requirement's two buckets (pure
logic, user-facing behavior); low conceptual overhead for a ~600-line
game.
**Cons:** today's `tick()` mutates snake/state objects in place
(`body.unshift`/`body.pop`); making it a true `state -> state` function
means reworking that update logic, not just relocating side effects — a
real, bounded one-time cost.
**Rejected alternatives:** layered-modules-without-purity, MVU/event-bus,
class-based OOP, ECS — see [Alternatives Considered §1](#axis-1-modulearchitecture-decomposition).

| Module | Owns | Does not own |
|---|---|---|
| `game-logic.ts` | State shape, `tick`, `queueDirection`, `wrap`, collision detection, scoring/leveling, round/match bookkeeping, and the gameplay-tuning constants those rules use (grid size, speeds, points per food/level) | DOM, canvas, `localStorage` |
| `render.ts` | Deriving what to draw from state; a thin executor that paints those commands to the 2D context | Game rules |
| `dom.ts` | Template markup, DOM node refs, `updateHud`, screen-visibility toggles | Game rules, input handling |
| `input.ts` | Keyboard/pointer/touch listeners, translating raw events to direction/turn commands | Game rules, DOM structure |
| `storage.ts` | `localStorage` read/write, the best-score-overwrite guard, key-prefixing | Game rules |
| `config.ts` | Branding text, theme + gameplay colors, PWA manifest name/colors/icons, storage key prefix, home-link target | Any logic; the manifest's `start_url`/`scope` (left as literals — see [Cross-cutting concerns](#cross-cutting-concerns)); the served base path (not a value in the build at all — see [Cross-cutting concerns](#cross-cutting-concerns)) |
| `main.ts` | Wiring the above: initial state, the browser's `requestAnimationFrame` ("rAF") loop, dispatching input → core → render/dom | Game rules, rendering, DOM structure |

### State & render flow

Two clocks drive this game, same as today: the canvas repaints on
**every** animation frame (cheap and unconditional, for a 21×21 grid),
while game state only advances — via `tick()` — once every
`currentStepMs`, the level-dependent step interval. Input handlers call
`queueDirection()` immediately on keypress/tap, but that only updates a
pending-direction queue; it doesn't itself trigger a repaint or HUD
update, because the next unconditional frame-paint already shows current
state. The HUD (score/level/best text, screen visibility) only changes
when `tick()` actually mutates state, or on a discrete screen-transition
action (start, menu, game over, continue) — so `updateHud()` is called
from exactly those places, not from the per-frame paint. This is a
formalization of what `main.ts`'s `loop()`/`draw()`/`updateHud()` already
do today, not new behavior.

```mermaid
sequenceDiagram
    participant U as Player input
    participant IN as input.ts
    participant M as main.ts
    participant GL as game-logic.ts (pure)
    participant R as render.ts
    participant D as dom.ts

    U->>IN: keydown / pointer / tap
    IN->>M: queueDirection(player, dir)
    M->>GL: queueDirection(state, player, dir)
    GL-->>M: new state (pending-direction queue updated only)

    loop every animation frame
        M->>R: computeDrawCommands(state)
        R-->>M: draw instructions
        M->>R: paint(ctx, instructions)
    end

    Note over M,GL: every currentStepMs
    M->>GL: tick(state)
    GL-->>M: new state (moved, scored, collided?)
    M->>D: updateHud(state)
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
`render.ts` splits into a pure part that turns state into a plain list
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
overlaps with required manual screenshots) — see
[§3](#axis-3-testing-stack).

### Testing strategy

| What | How | Tool |
|---|---|---|
| Game rules (movement, collision, scoring, leveling, the input-queue-drop and best-score-overwrite bug fixes) | Unit tests on `game-logic.ts` | Vitest |
| "What would be drawn" (canvas-driven in-game effect) | Unit tests on `render.ts`'s `computeDrawCommands` | Vitest |
| Best-score-overwrite guard, storage failure handling | Unit tests on `storage.ts` | Vitest |
| Screen transitions, HUD text, button/keyboard interactions | Simulated DOM events against `dom.ts`/`input.ts` | Vitest + jsdom |
| Visual layout (spacing, alignment, mobile/tablet polish) | Manual before/after screenshot comparison (per Requirements) | Manual |
| Cross-engine compatibility | One-time manual spot-check per rendering engine (Chrome for Blink, Safari for WebKit, Firefox for Gecko — Edge shares Blink with Chrome, so isn't separately checked), each on one desktop and one mobile device, before shipping | Manual |

No test runner touches a real browser or canvas — everything above is
achievable because the architecture keeps rendering and DOM updates as
pure derivations of state, so tests supply state and assert on output.

### Cross-cutting concerns

**Config centralization.** One `config.ts` module — branding text, theme
colors (including the snake/food gameplay palette), the PWA manifest's
name/colors/icons, the `localStorage` key prefix, the home-link target —
imported by both app code and `vite.config.ts`'s Node-side manifest
config. This closes two
live, verified duplication bugs: `index.html`'s `<meta theme-color>`
(`#111827`) already disagrees with the PWA manifest's `theme_color`
(`#101318`), and `styles.css`'s `--red-player`/`--blue-player` already
duplicate `main.ts`'s `snakePaint` literals (`#e11d48`/`#2563eb`) — canvas
code should import those colors from `config.ts` instead of hardcoding
them. **Con:** `index.html`'s own static `<meta>`/`<title>` tags can't
`import` a TS module, so keeping them in sync needs a documented
convention or a lightweight CI check, not new build machinery.
`config.ts` supplies the PWA manifest fields it owns (name, colors,
icons), but deliberately leaves `start_url` and `scope` untouched at
their current relative (`"."`) values — changing them would change the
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
anything else to own. Accepted gap: `nginx.conf`'s SPA-fallback rewrite
keeps the browser's address bar at whatever path was requested, so a
request nested more than one segment (or with a trailing slash) under
the app's root would get back relative asset references that resolve
against the wrong depth — not a problem in current real usage, since the
app has no nested URLs, but worth keeping in mind if that ever changes.
Rejected: a hardcoded literal (today's shape), an environment-sourced
build-time value, runtime path detection — see
[§8](#axis-8-base-path-determination).

**Entry-document caching.** `nginx.conf` gains an explicit
`Cache-Control: no-cache`/`must-revalidate` header on `index.html`,
matching the treatment its manifest and service-worker files already
get, so a browser with no service worker active yet (or ever) always
revalidates against the server rather than relying on unspecified
browser-heuristic freshness rules. This is complementary to, not a
replacement for, the PWA's existing `autoUpdate`/`navigateFallback` flow
(unchanged, already in place), which is the primary mechanism behind a
new deployment applying without prompting a returning, already-cached
user. Rejected: relying on nginx/browser defaults (today's shape),
versioned atomically-swapped deploy directories — see
[§10](#axis-10-entry-document-cache-control-strategy).

**Persistence boundary.** A small typed `storage.ts` API (e.g. `getBest()`,
`setBestIfHigher(score, opts)`) replaces inline `localStorage` calls. This
makes the already-fixed best-score-overwrite guard a single, directly
unit-tested function instead of an ad hoc patch, and gives `localStorage`
access-failure handling
(Safari private browsing, quota errors — unhandled today) one home instead
of none. Rejected: inline calls scattered across modules — see
[§6](#axis-6-persistencestorage-module-boundary).

**DOM template ownership.** The ~75-line template-literal string in
`main.ts` stays in its current shape; `dom.ts` takes ownership of it and
thereafter only toggles existing nodes (text/classes/`hidden`), never
re-templating. No Requirement demands restructuring it, and restructuring
it is exactly the kind of change that risks losing the manually-tuned
placement/spacing/alignment the Visual result requirement protects.
Rejected: moving markup into static `index.html`, a DOM-builder helper —
see [§7](#axis-7-dom-template-authoringownership).

**Lint/format, CI & vulnerability scanning.** Biome (single tool, single
config) plus a GitHub Actions workflow running lint, typecheck, test,
build, and `npm audit` across the full dependency tree, as a single
required PR check — everything in `package.json` is a devDependency (no
`dependencies` entry at all), so there's no prod/dev split to scope the
audit to; any advisory accepted rather than fixed is recorded inline with
the reason it doesn't reach the browser, per the Security requirement's
carve-out. Rejected: ESLint + Prettier for lint/format — see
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
  with the manual visual-result check the Requirements already mandate.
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
PWA manifest. Ground truth: `vite.config.ts` hardcodes `base: "/snake/"`.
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
  last `/` in the base). The current app has no such nested URLs in real
  use, but the Self-containment requirement's "any URL under the app's
  path loads the app" doesn't carve out nested paths,
  so this is a real interaction between this option and the existing
  server fallback to verify or account for, not one this option resolves
  by itself.
  *Why chosen:* the only option that satisfies the Maintainability
  anti-requirement by construction rather than by discipline, and the
  only one that passes the Self-containment clone-and-run test without
  depending on an external proxy's stripping behavior lining up with a
  baked-in value. Its remaining nested-path gap is a narrow, currently
  unused corner (the game has no nested URLs in real use) and is a
  server-fallback detail to account for separately — not a reason to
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
unchanged large assets are not re-fetched." Ground truth: `nginx.conf`
already sets `Cache-Control: no-cache` on the manifest and service-worker
files, and long-lived `immutable` caching on hashed `/assets/` and
`/icons/` files, but the catch-all `location /` block that ultimately
serves `index.html` sets no explicit header at all, leaving its caching
behavior to nginx's and browsers' defaults.

For a visitor with an already-installed/cached service worker, `vite.config.ts`'s
`registerType: "autoUpdate"` and `navigateFallback: "index.html"` mean the
generated service worker precaches and serves `index.html` from its own
cache and updates it in the background on the next visit — that flow, not
HTTP cache-control, is the primary mechanism behind the Installability
requirement that "a new deployment applies without prompting the user,"
and it's already in place, unchanged by this axis. What HTTP
cache-control on `index.html` governs is the first load before any
service worker is active (or if it's ever unavailable) — a narrower,
complementary case, which is what the options below actually compare.

- **Chosen: add an explicit `no-cache`/`must-revalidate` header on
  `index.html`**, matching the pattern already used for the manifest and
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

*(skeleton — headings and placeholder notes only; content pending)*

### Conventions

*TODO: branch/PR mechanics (all work on `production-grade-rework`, PR #2);
every step ends with the full check suite green; checkbox upkeep; each
deliberate deviation flips in the step that rewrites its code; fixing
earlier sections per WA.*

### Testing approach

*TODO: cadence (characterization net first, unit tests per extracted
module, suite green throughout); level per component; what is gated
between steps vs. checked only at acceptance; behavioural baseline is
`main` (`33e1eb8`); visual baseline is prod (identical visually to
`main`: `5e088d1..33e1eb8` touches only logic in `main.ts`).*

### Module interfaces

*TODO: (a) boot contract the characterization harness relies on —
exactly what today's `main.ts` already allows, no new hook; (b) for
Steps 5–8: the core's state/transition surface incl. screen flow and
injected randomness, and how `main.ts` owns time.*

### Step 1. Tooling, CI, repo protection, prod at `main`

*TODO: Vitest+jsdom, Biome, typecheck, build, audit in one CI workflow;
today's `main.ts` excluded from Biome and empty test suite allowed until
Step 2; audit triage + accepted-advisory record the gate reads; repo
public + branch protection requiring the check (Nils); deploy `main` to
prod (separates PR #3's fixes from the rework); record the
existing-install device's stored values before any preview use.*

### Step 2. Characterization tests against today's `main.ts`

*TODO: black-box jsdom harness per the boot contract; behaviours to
cover, from Requirements; deliberate deviations encoded as
expected-failing; then apply Biome to `main.ts` with the suite green.*

### Step 3. Build and serving changes

*TODO: relative base; `index.html` cache header; any-URL loading incl.
the nested-path gap; clone-and-run check of the Docker image; first
preview deploy (proves the same artifact works under a two-segment
prefix, and rehearses the preview flow).*

### Step 4. `config.ts` and `storage.ts`

*TODO: single sources of truth; theme-colour collapse (deviation); sync
check for `index.html`/`styles.css` copies; storage API; storage-failure
handling (deviation — needs a Requirements entry); persisted key/format
preservation.*

### Step 5. Pure core: `game-logic.ts`

*TODO: state→state rewrite of tick and friends; rule unit tests per the
Automated verification list.*

### Step 6. `render.ts`

*TODO: draw-command derivation + thin painter; unit tests incl. head
distinct from body.*

### Step 7. `dom.ts`

*TODO: template ownership moves unchanged; HUD/screen toggling; tests.*

### Step 8. `input.ts` and thin `main.ts`

*TODO: input extraction + keyboard-operable turn controls (deviation);
orchestrator incl. stop stripping `?players=` and resume without a step
(deviations); flip their expected-failing tests here.*

### Step 9. Acceptance

*TODO: preview deploy for app behaviour: visual vs prod, device matrix,
PWA install/offline/update, accessibility; final Docker image for
everything `nginx.conf` defines (preview doesn't use it); fix loop.
Preview shares origin and `localStorage` with prod.*

### Step 10. Requirements traceability, review, merge

*TODO: every Requirement mapped to evidence, deploy-dependent ones marked
pending; audit record; code review; Nils LGTM; merge.*

### Step 11. Production deploy and post-deploy verification

*TODO: SHA-tagged deploy, rollback image kept; existing-install checks
(same app, data kept, update without prompt); headers through Caddy;
fill in the pending traceability items.*

### Step 12. Final reconciliation

*TODO: DESIGN.md matches what was built; README; snota-labs-setup
pointers if stale; delete WA.md; docs-only PR.*
