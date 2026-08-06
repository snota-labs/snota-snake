# Snota Snake — Production Grade Rework

## ⚠️ Working Agreement (temporary — delete once both sides have it memorized)

This section documents our process for this project so it doesn't need to be
repeated. Delete it once it's no longer needed as a reminder.

**Phases:** Motivation → Requirements → Design Overview → Alternatives
Considered → Detailed Design → Coding. Each phase (and subphases where it
makes sense) follows this loop:

1. Investigate (read code, run things, research) before asking anything.
2. Ask the human open questions **one at a time**, until fully aligned —
   no back-to-back multi-question dumps.
3. Once aligned, draft the section content.
4. Send fresh subagents to review the draft; iterate until they only find
   nits.
5. Ask the human again if anything is still open.
6. Write the finished section into this doc and hand it to the human for
   review.
7. Phase ends only on an explicit human LGTM.

**Subagents:** used for any non-trivial research, coding, or testing step,
to keep the main conversation's context focused on the big picture. Repo
must be committed before handing work to a subagent, so a subagent can't
clobber uncommitted work — no exceptions, in either case below.

- Non-coding tasks (research, review): use an agent type with no
  Edit/Write access (e.g. `Explore`), so it's structurally incapable of
  writing code, not just asked not to.
- Coding tasks: use git worktree isolation, so the agent's changes land on
  a disposable branch/worktree instead of our current branch. We inspect
  the diff and decide what to keep, the same way we'd review a stranger's
  PR.

**Requirements section structure:** Functional requirements, Non-Functional
requirements (informed by ISO-25010 characteristics), Non-Goals (YAGNI —
things we're deliberately not doing).

---

## Motivation

Snota Snake is a small browser Snake game (single-player and local two-player)
deployed at `https://snotalabs.com/snake/` as an installable PWA. It was built
quickly, exploratory/"vibe-coded" style: game state, input handling,
rendering, DOM templating, and HUD updates all live together in one ~600 line
`src/main.ts`, with no tests, no lint/format tooling, and no CI. (PWA
plumbing itself — manifest, service worker — is already handled separately
via `vite-plugin-pwa` in `vite.config.ts`.)

There is no specific incident, bug, or upcoming feature forcing this work.
The motivation is general code quality: bring the project up to a standard
of hygiene appropriate for a small side project we intend to keep working on,
so that future changes (bug fixes, tweaks, features) are easy and safe to
make, rather than continuing to accrete inside one large file.

This is a hobby project on a personal site, not a business-critical service
with real traffic/SLA concerns, so the bar we're aiming for is **solid
small-project hygiene, not enterprise-grade rigor** — the specifics of what
that means (module boundaries, what gets tested, what CI checks run) belong
in Requirements, not here.

One concrete symptom of that same hygiene problem: several
`snotalabs.com`-specific values — branding text, theme colors, the
localStorage key prefix, the home-link target — are hardcoded and
duplicated across multiple files instead of centralized. Cleaning that up
is in scope as ordinary hygiene, the same as any other duplicated/scattered
logic would be. It is explicitly **not** a distinct "make this a reusable
template for others" goal — no forking/templating features, setup docs, or
licensing are in scope; anyone determined to fork it can do so with
ordinary editing (LLM-assisted or not) regardless of how centralized the
values are.

The rework should preserve the game as-is in spirit — same core gameplay,
modes, and UX — but small UX fixes/rough-edge cleanups are welcome
opportunistically if they fall out of the restructuring; they don't need to
be treated as regressions to avoid.

## Requirements

### Functional requirements

**Core gameplay (preserve current behavior, in spirit):**

- Grid-based Snake on a wrap-around board (leaving one edge re-enters the
  opposite edge).
- Two modes: single-player, and local two-player (both players on the same
  device/screen).
- Food spawns on an empty cell; eating it grows the snake, adds points, and
  respawns food.
- Score increases in fixed increments per food; level increases at score
  thresholds and increases snake speed, down to a minimum step time. In
  two-player, level/speed is a single shared meter driven by both players'
  combined score (not per-player) — both snakes always move at the same
  speed.
- A round ends when a snake collides with its own body, another snake's
  body, or the two snakes' heads collide; in two-player, round wins are
  tallied across rounds within a match.
- Best score is tracked and persisted across sessions, and reflects
  single-player performance only. **Fix:** today it's actually the best
  combined total ever seen across both single- and two-player rounds (a
  two-player round's summed score can silently overwrite the single-player
  high score) — two-player round totals must no longer be able to overwrite
  it.

**Controls:**

- Keyboard: arrow keys always control player one; WASD always controls
  player two when in two-player mode, and doubles as an alternate control
  for player one in single-player mode.
- Touch/pointer: on-screen turn (left/right relative) buttons per player,
  and swipe-to-turn gestures on the game canvas for player one.
- An input-mode toggle (touch vs. keyboard) that auto-detects a sensible
  default and can be manually overridden; the override choice persists
  across sessions.
- **No player input intended as a turn command may be silently dropped.**
  This is a top-priority correctness requirement, not a nice-to-have. Known
  risk in the current implementation: each player's pending-direction queue
  is capped at 2 entries and silently discards the oldest queued turn beyond
  that (`queueDirection`'s `if (queue.length > 2) queue.shift()`) — a third
  rapid turn from one player can vanish before it's ever applied. (Cross-player
  interference is not a structural risk today — each player's input queue is
  independent — but the single-player queue-depth cap is a real, verified gap
  to close.)

**Screens and flow:**

- Start screen: choose input mode, choose 1-player or 2-player, or continue
  a paused game.
- Playing screen: HUD showing score(s), level, and best score.
- Pause/menu, reachable via a Menu button or Escape, resumable from where it
  left off.
- Game-over overlay: shows round/match result and offers "try again"/"next
  round" and "menu" actions.

**Installability:**

- Installable as a PWA (manifest + service worker), working offline once
  installed/cached.
- Install guidance shown to users who could install but haven't, on
  platforms where that needs an explicit nudge (currently: an iOS-specific
  "Add to Home Screen" tip; no other platform has this today).

### Non-Functional requirements

**Maintainability — no scattered magic values:**

- Branding text, theme colors, PWA manifest fields, the localStorage key
  prefix, and the home-link target are each defined once, in one
  clearly-identified place, and referenced from there — not duplicated
  string literals scattered across multiple files as they are today. This
  is ordinary hygiene (the same standard any other duplicated logic in the
  codebase should meet), not a feature built for hypothetical forkers.

**Visual/layout stability across refactor:**

- Requirement: a structural refactor of the DOM template (currently the
  template string in `main.ts`) or `styles.css` must not unintentionally
  change the rendered layout. A lot of the current polish (button placement,
  tile alignment, spacing) on mobile/tablet came from real iterative manual
  tuning, not a first design pass, and shouldn't be lost as an incidental
  side effect of restructuring. This is not a mandate to freeze the current
  layout as gospel — intentional improvements are welcome, they just need to
  be deliberate choices, not accidental fallout.
- Verification: take reference screenshots *before* any such refactor step
  and compare after, covering the game's key screens (start, playing 1P,
  playing 2P, menu, game over) across a reasonable device/orientation
  spread — at minimum a small phone, a large phone, and a tablet in both
  portrait and landscape, plus a standard desktop width. This is a manual
  visual check, not automated pixel-diffing; use judgment on which
  screen×viewport combinations are actually likely to differ rather than
  exhaustively re-shooting all of them every time.
- Landscape on phones/tablets has no dedicated design today — there's no
  landscape-specific CSS at all, and the cramped, unoptimized look that
  results is a side effect of never having built a landscape layout, not a
  purpose-built one. We're choosing to preserve that rotate-your-device
  nudge rather than build out a real landscape layout as part of this rework, so
  screenshots should confirm it's still present after refactoring, not
  silently smoothed over as if it were a bug to fix.

**Testability & CI:**

- Automated tests cover both the pure game-logic layer (movement,
  wrap-around, collision detection — self/other-snake/head-on, scoring,
  leveling/speed, the input-queue-depth-drop fix, and specifically that a
  two-player round's combined score can no longer overwrite the
  single-player best score) and user-facing behavior (screen transitions
  between start/playing/menu/game-over, HUD updates reflecting game state,
  and player interactions producing the correct in-game effect) — not just
  the pure logic in isolation. Achieving the latter will likely require
  decomposing `main.ts` into testable units; that decomposition is a Design
  Overview/Detailed Design decision, not specified here.
- GitHub Actions runs lint, typecheck, automated tests, and build on every
  pull request; all must pass, enforced as a required check before merge
  (branch protection). (No lint tooling is configured in the repo today —
  choosing it is a Design decision.)

**Accessibility:**

- Preserve, don't regress: existing aria-labels, `:focus-visible` styling,
  and keyboard operability (native `<button>` elements throughout) must
  survive the refactor unchanged. This is baseline maintenance of what's
  already there, not new accessibility investment — no live-region
  announcements, color-contrast audit, `prefers-reduced-motion` support, or
  screen-reader testing of live game state are in scope.

**Browser/device compatibility:**

- Target latest evergreen browsers only: current Chrome, Safari (including
  iOS Safari), Firefox, and Edge, on both desktop and mobile. No support
  for legacy browser versions. This matches what the code already assumes
  (Pointer Events, `matchMedia`, service workers) — it formalizes existing
  practice rather than changing it.

**Performance:**

- Baseline expectation only: gameplay should feel smooth (no visible
  stutter/jank) on typical phones and desktops. No formal performance
  budget, profiling, or optimization work is planned — this is a small
  canvas-based game, unlikely to have real performance problems at this
  scale.

**Security:**

- No known-vulnerable dependencies (e.g. `npm audit` clean, or explicitly
  accepted exceptions) and no user-supplied content is ever rendered
  unsanitized. No other security work (CSP, other security headers, etc.)
  is in scope — low value for a static client-side game with no backend,
  accounts, or sensitive data beyond a locally-stored best score and input
  preference. Deployment-layer config (nginx, Docker) isn't addressed by
  this doc at all — that's a deliberate scope decision made here, not a
  conclusion drawn from anything stated elsewhere.

### Non-Goals

**Already decided elsewhere in this doc** (consolidated here as a single
reference point, not new decisions):

- No SLA/real-traffic concerns — this is a hobby project on a personal
  site, not a business-critical service (Motivation).
- No "reusable template for others" work: no fork-setup docs, no LICENSE
  file, no templating features (Motivation).
- No accessibility investment beyond preserving what already exists today:
  no live-region announcements, color-contrast audit,
  `prefers-reduced-motion` support, or screen-reader testing of live game
  state (Non-Functional: Accessibility).
- No formal performance budget, profiling, or optimization work
  (Non-Functional: Performance).
- No CSP or other security headers, and no changes to deployment-layer
  config (nginx, Docker) — this doc doesn't address that layer at all
  (Non-Functional: Security).
- No support for legacy browsers — evergreen only (Non-Functional:
  Browser/device compatibility).

**New exclusions:**

- No formal observability/monitoring (error tracking, uptime checks,
  logging pipelines) and no engineering for concurrent traffic/scale —
  consistent with the hobby-project bar, but not something Motivation
  actually spelled out itself.
- No online/networked multiplayer — two-player mode stays local,
  same-device only, as it is today.
- No user accounts, cloud save, or online leaderboards — best score stays
  a single locally-stored (per-device) value.
- No analytics or telemetry collection.
- No internationalization/localization — UI text stays English-only.
- No monetization or ads.
- No new gameplay features or modes beyond what exists today (e.g. no
  power-ups, obstacles, or difficulty settings) — consistent with
  Motivation's "preserve the game as-is in spirit."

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
    config -.->|manifest fields| vite[vite.config.ts]
```

**Pros:** the two required bug fixes (input-queue drop, best-score
overwrite) are both pure-logic bugs, so they land as core/storage unit
tests with no mocking; module boundaries map directly onto the
Testability requirement's two buckets (pure logic, user-facing behavior);
low conceptual overhead for a ~600-line game.
**Cons:** today's `tick()` mutates snake/state objects in place
(`body.unshift`/`body.pop`); making it a true `state -> state` function
means reworking that update logic, not just relocating side effects — a
real, bounded one-time cost.
**Rejected alternatives:** layered-modules-without-purity, MVU/event-bus,
class-based OOP, ECS — see [Alternatives Considered §1](#1-modulearchitecture-decomposition).

| Module | Owns | Does not own |
|---|---|---|
| `game-logic.ts` | State shape, `tick`, `queueDirection`, `wrap`, collision detection, scoring/leveling, round/match bookkeeping, and the gameplay-tuning constants those rules use (grid size, speeds, points per food/level) | DOM, canvas, `localStorage` |
| `render.ts` | Deriving what to draw from state; a thin executor that paints those commands to the 2D context | Game rules |
| `dom.ts` | Template markup, DOM node refs, `updateHud`, screen-visibility toggles | Game rules, input handling |
| `input.ts` | Keyboard/pointer/touch listeners, translating raw events to direction/turn commands | Game rules, DOM structure |
| `storage.ts` | `localStorage` read/write, the best-score-overwrite guard, key-prefixing | Game rules |
| `config.ts` | Branding text, theme + gameplay colors, PWA manifest fields, storage key prefix, home-link target | Any logic |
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
pub-sub — see [§2](#2-state-management--game-loop).

**2. Canvas rendering as a pure function of state.**
`render.ts` splits into a pure part that turns state into a plain list
of "what to draw" (cell positions and colors) and a thin, deliberately
untested executor that paints that list onto the 2D context — the exact
data shape is a Detailed Design decision.
**Pros:** makes "what would be drawn" — the literal "correct in-game
effect" the Testability requirement asks for — unit-testable in plain
Vitest, with no browser or real canvas.
**Cons:** a small refactor of the render layer beyond what's otherwise
needed.
**Rejected alternatives:** testing state only (proxy, doesn't cover
draw-derivation bugs), Playwright browser tests (disproportionate,
overlaps with required manual screenshots) — see
[§3](#3-testing-stack).

### Testing strategy

| What | How | Tool |
|---|---|---|
| Game rules (movement, collision, scoring, leveling, the two required bug fixes) | Unit tests on `game-logic.ts` | Vitest |
| "What would be drawn" (canvas-driven in-game effect) | Unit tests on `render.ts`'s `computeDrawCommands` | Vitest |
| Best-score-overwrite guard, storage failure handling | Unit tests on `storage.ts` | Vitest |
| Screen transitions, HUD text, button/keyboard interactions | Simulated DOM events against `dom.ts`/`input.ts` | Vitest + jsdom |
| Visual layout (spacing, alignment, mobile/tablet polish) | Manual before/after screenshot comparison (per Requirements) | Manual |

No test runner touches a real browser or canvas — everything above is
achievable because the architecture keeps rendering and DOM updates as
pure derivations of state, so tests supply state and assert on output.

### Cross-cutting concerns

**Config centralization.** One `config.ts` module — branding text, theme
colors (including the snake/food gameplay palette), PWA manifest fields,
the `localStorage` key prefix, the home-link target — imported by both app
code and `vite.config.ts`'s Node-side manifest config. This closes two
live, verified duplication bugs: `index.html`'s `<meta theme-color>`
(`#111827`) already disagrees with the PWA manifest's `theme_color`
(`#101318`), and `styles.css`'s `--red-player`/`--blue-player` already
duplicate `main.ts`'s `snakePaint` literals (`#e11d48`/`#2563eb`) — canvas
code should import those colors from `config.ts` instead of hardcoding
them. **Con:** `index.html`'s own static `<meta>`/`<title>` tags can't
`import` a TS module, so keeping them in sync needs a documented
convention or a lightweight CI check, not new build machinery. Rejected:
CSS custom properties as the single mechanism — see
[§5](#5-config-centralization).

**Persistence boundary.** A small typed `storage.ts` API (e.g. `getBest()`,
`setBestIfHigher(score, opts)`) replaces inline `localStorage` calls. This
makes the required best-score-overwrite guard a single, directly
unit-tested function, and gives `localStorage` access-failure handling
(Safari private browsing, quota errors — unhandled today) one home instead
of none. Rejected: inline calls scattered across modules — see
[§6](#6-persistencestorage-module-boundary).

**DOM template ownership.** The ~75-line template-literal string in
`main.ts` stays in its current shape; `dom.ts` takes ownership of it and
thereafter only toggles existing nodes (text/classes/`hidden`), never
re-templating. No Requirement demands restructuring it, and the
visual-stability requirement specifically names that restructuring as a
risk to avoid. Rejected: moving markup into static `index.html`, a
DOM-builder helper — see [§7](#7-dom-template-authoringownership).

**Lint/format & CI.** Biome (single tool, single config) plus a GitHub
Actions workflow running lint, typecheck, test, and build as a required PR
check. Rejected: ESLint + Prettier — see
[§4](#4-lintformat-tooling).

## Alternatives Considered

This rework's design decomposes into several largely-independent axes. For
each, the selected option is named with a pointer back to where it's
described in the Design Overview (no need to duplicate that description
here); every option that was *not* selected is kept with a short
description and an explicit reason it was rejected. These stay in the doc
deliberately — future work on this codebase should treat them as
already-considered-and-discarded, not fresh ideas to revisit without new
information.

### 1. Module/architecture decomposition

How `main.ts` splits into units, and what pattern governs the split.

- **Selected: functional core / imperative shell.** See [Design
  Overview](#architecture-at-a-glance).
- **Layered modules, no strict purity discipline** (e.g. `state.ts`,
  `render.ts`, `dom.ts`, `input.ts`, `config.ts`, `storage.ts`, plus an
  orchestrator) — separates concerns by file without formally enforcing
  that any one of them is pure.
  *Why not chosen:* lower ceremony, but doesn't enforce the purity
  boundary that makes the two required bug fixes permanently,
  structurally unit-testable — looser boundaries can regress back into a
  mixed file over time, the exact problem this rework exists to fix.
- **MVU/reducer + event bus** (single `dispatch(event)` → reducer → new
  state → subscribers re-render).
  *Why not chosen:* the event-type/subscription machinery is
  disproportionate to a ~600-line game with a handful of state-changing
  actions; the functional core gets the same testability more simply.
- **Class-based OOP** (`Game`, `Snake`, `Renderer` classes).
  *Why not chosen:* mutable instance state is harder to unit-test in
  isolation than plain functions/data, and it's the largest stylistic
  departure from the current all-functions codebase of any option here,
  for no corresponding benefit.
- **ECS (entity-component-system).**
  *Why not chosen:* built for many heterogeneous entities/systems; two
  snakes and one food cell don't need it — over-engineering against
  Motivation's "hygiene, not rigor" bar.

### 2. State management / game loop

How game state changes propagate to canvas rendering and DOM/HUD updates.

- **Selected: single mutable state + explicit `render`/`updateHud`
  calls.** See [Design Overview](#state--render-flow).
- **Full re-render via naive re-templating** (re-run the `innerHTML`
  template string on every state change, recreating every DOM node).
  *Why not chosen:* recreating DOM nodes risks the unintentional layout
  change the visual-stability requirement warns against, and destroys
  and recreates interactive elements on every update, breaking
  keyboard-focus continuity — conflicts with the Accessibility
  requirement.
- **Full re-render via a vDOM/diffing library** (e.g. Preact, lit-html —
  patches only changed nodes instead of recreating them).
  *Why not chosen:* avoids the naive option's focus-loss risk, but adds a
  new rendering-library dependency and mental model for a UI that's a
  handful of text nodes and class toggles — disproportionate to this
  project's size.
- **Signals / fine-grained reactive bindings** (small library or
  hand-rolled).
  *Why not chosen:* the selected option already removes the main problem
  signals would solve — remembering when to update the DOM — by
  centralizing HUD updates at the small, fixed set of state-changing call
  sites; a reactive-binding library would trade a new dependency for a
  benefit this project's actual DOM surface (a handful of text nodes and
  visibility toggles) is too small to need.
- **Pub-sub/event bus between input, tick, and view.**
  *Why not chosen:* unnecessary indirection when there are only a
  handful of state-changing actions and module separation (axis 1)
  already isolates input from game logic.

### 3. Testing stack

Framework/approach for both pure-logic unit tests and user-facing behavior
tests, including how to test canvas-rendered gameplay, since jsdom does
not implement canvas 2D drawing.

- **Selected: Vitest for everything; canvas-testability closed via a pure
  draw-command view model.** See [Design Overview](#state--render-flow)
  and [Testing strategy](#testing-strategy).
- **Jest or `node:test`** as the general unit/DOM-test runner instead of
  Vitest.
  *Why not chosen:* both work, but neither shares Vite's config/transform
  pipeline the way Vitest does — no material reason to add a second
  build/config path just for tests.
- **(a) Canvas-testability via state-only proxy testing** (assert on
  snake-body/score/collision state after an action, treating canvas
  drawing as an unverified pure function of that state).
  *Why not chosen:* doesn't literally verify canvas output — the
  Testability requirement explicitly asks for coverage of "player
  interactions producing the correct in-game effect... not just the pure
  logic in isolation"; a bug purely inside draw-derivation (not state)
  could slip through untested.
- **(b) Canvas-testability via Playwright smoke tests** (a handful of
  real-browser e2e tests for key flows, alongside Vitest for everything
  else).
  *Why not chosen:* real fidelity, but a second test runner and heavier
  CI is disproportionate to the "not enterprise-grade" bar, and overlaps
  with the manual-screenshot check the visual-stability requirement
  already mandates. A plausible future addition if a real gap surfaces
  later — not needed to satisfy this doc's Testability requirement now.
- **node-canvas/Cairo polyfill for jsdom, mocking `CanvasRenderingContext2D`
  and asserting on draw-call sequences, or canvas snapshot/`toDataURL`
  pixel-diffing** (three narrower variants of the canvas-testing
  question).
  *Why not chosen:* each is dominated by the selected draw-command
  approach — same or weaker fidelity for equal or greater cost (a
  native-binding dependency, brittle coupling to drawing implementation
  details, or environment-dependent flakiness, respectively).

### 4. Lint/format tooling

- **Selected: Biome.** See [Design Overview](#cross-cutting-concerns).
- **ESLint + Prettier.**
  *Why not chosen:* two tools and two configs is more setup and
  maintenance surface than a single-maintainer hobby project needs,
  without a corresponding need for the larger plugin ecosystem or rule
  coverage that justifies it elsewhere.

### 5. Config centralization

Where branding text, theme colors, PWA manifest fields, the localStorage
key prefix, and the home-link target each live as a single source of
truth. Two live, verified instances of the underlying duplication problem
are described in the [Design Overview](#cross-cutting-concerns).

- **Selected: a single `config.ts` module.** See [Design
  Overview](#cross-cutting-concerns).
- **CSS custom properties for theme and player-identity colors**,
  referenced by both `styles.css` and canvas fill code (via
  `getComputedStyle`).
  *Why not chosen:* would close the color duplication too, but adds a
  second config mechanism (CSS vars + TS module) instead of one, and
  routes canvas color reads through `getComputedStyle` — an indirection
  that also cuts against the functional core's DOM-free rendering
  boundary (axis 1), versus importing a plain constant.

### 6. Persistence/storage module boundary

Where `localStorage` read/write (best score, input-mode override) and
their guard logic — including the required fix that a two-player round's
combined score must never overwrite the single-player best score — live as
a module.

- **Selected: a dedicated `storage.ts` module.** See [Design
  Overview](#cross-cutting-concerns).
- **Inline `localStorage` calls within whichever module needs them** (the
  current shape, just relocated alongside the relevant logic/shell code).
  *Why not chosen:* the best-score-overwrite guard is an explicit
  top-priority correctness requirement; leaving it embedded in game-loop
  or UI-shell code makes it harder to unit-test in isolation and easier
  to regress later, and any storage-failure handling would be applied
  inconsistently across scattered call sites instead of once.

### 7. DOM template authoring/ownership

How the markup itself is authored — independent of axis 1's logic
decomposition, and directly implicated by the visual-stability requirement
(which names "a structural refactor of the DOM template" by name as a risk
to guard against) and by axis 5 (static `index.html` markup can't `import`
a config module the way JS-built markup can).

- **Selected: keep the current template-literal string.** See [Design
  Overview](#cross-cutting-concerns).
- **Move more markup into static `index.html`**, with JS only
  toggling/populating what genuinely changes at runtime.
  *Why not chosen:* a genuine structural refactor of the DOM template —
  exactly the kind of change the visual-stability requirement singles
  out as needing careful verification — for a benefit (shared static
  markup, less JS-templated text) no Requirement actually demands.
- **A small DOM-builder/templating helper** (e.g. a tiny `h(tag, props,
  children)`-style function, hand-rolled, no framework), replacing the
  template-literal string with equivalent JS calls.
  *Why not chosen:* the same visual-regression risk as above, for
  benefits (typo-checking, in-isolation DOM testability) the selected
  architecture already achieves elsewhere (axis 1) without touching the
  template.

## Detailed Design

This section specifies, module by module, exactly what to build: file
contents, exported interfaces, and the unit/integration tests each module
needs. Modules are listed in build order — later ones depend on earlier
ones' interfaces, so implementing (and testing) them in this order avoids
backtracking. See [Design Overview](#design-overview) for the architecture
these modules implement and why each design choice was made; this section
does not re-justify those choices, only specifies them precisely enough to
build from.

### `game-logic.ts`

*(pending)*

### `render.ts`

*(pending)*

### `storage.ts` and `config.ts`

*(pending)*

### `dom.ts`

*(pending)*

### `input.ts`

*(pending)*

### `main.ts` (orchestrator)

*(pending)*

### Testing & CI setup

*(pending)*

### Migration & rollout plan

*(pending)*
