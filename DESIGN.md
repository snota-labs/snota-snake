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
class-based OOP, ECS — see [Alternatives Considered §1](#axis-1-modulearchitecture-decomposition).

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
pub-sub — see [§2](#axis-2-state-management--game-loop).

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
[§3](#axis-3-testing-stack).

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
[§5](#axis-5-config-centralization).

**Persistence boundary.** A small typed `storage.ts` API (e.g. `getBest()`,
`setBestIfHigher(score, opts)`) replaces inline `localStorage` calls. This
makes the required best-score-overwrite guard a single, directly
unit-tested function, and gives `localStorage` access-failure handling
(Safari private browsing, quota errors — unhandled today) one home instead
of none. Rejected: inline calls scattered across modules — see
[§6](#axis-6-persistencestorage-module-boundary).

**DOM template ownership.** The ~75-line template-literal string in
`main.ts` stays in its current shape; `dom.ts` takes ownership of it and
thereafter only toggles existing nodes (text/classes/`hidden`), never
re-templating. No Requirement demands restructuring it, and the
visual-stability requirement specifically names that restructuring as a
risk to avoid. Rejected: moving markup into static `index.html`, a
DOM-builder helper — see [§7](#axis-7-dom-template-authoringownership).

**Lint/format & CI.** Biome (single tool, single config) plus a GitHub
Actions workflow running lint, typecheck, test, and build as a required PR
check. Rejected: ESLint + Prettier — see
[§4](#axis-4-lintformat-tooling).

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

### Axis 2. State management / game loop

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

### Axis 3. Testing stack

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

### Axis 4. Lint/format tooling

- **Selected: Biome.** See [Design Overview](#cross-cutting-concerns).
- **ESLint + Prettier.**
  *Why not chosen:* two tools and two configs is more setup and
  maintenance surface than a single-maintainer hobby project needs,
  without a corresponding need for the larger plugin ecosystem or rule
  coverage that justifies it elsewhere.

### Axis 5. Config centralization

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

### Axis 6. Persistence/storage module boundary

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

### Axis 7. DOM template authoring/ownership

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

## Detailed Design And Execution Plan

> **SCAFFOLD — structure under review.** Each subsection below is a heading
> plus a temporary note on what belongs there. Contents get written one
> subsection at a time, in order. Structure has been through three subagent
> review rounds; the notes carry the constraints those rounds surfaced so
> the writing phase can't lose them.

### Step 0. How to execute this plan

**Branching and merging.** All work happens on the `production-grade-rework`
branch already checked out in this repo. There are no intermediate merges
into `main` — the single PR opens at step 25 and merges only after that
step's review criteria are met. Because nothing merges early, `main`
permanently represents "before": every baseline this plan needs (screenshot
sets, characterization tests) is captured by building from `main`, and none
of those artifacts has to be preserved across the weeks this project may sit
idle — they're always re-derivable.

**Execution model.** Per the Working Agreement at the top of this document,
each step 1 through 25 below (or, for the two largest of those — 14 and 16
— each natural internal chunk within it) is implemented in a disposable
git worktree branched from the current tip of `production-grade-rework`.
The engineer (or subagent) working the worktree gets that step's full spec
below, plus pointers to the specific existing code it touches, commits its
work there, and the resulting diff is reviewed the same way a stranger's
PR would be before folding those commits onto `production-grade-rework`
and discarding the worktree. **Step 26 doesn't fit this model** — it runs
after step 25's PR has merged, against `main` directly, not a
pre-merge worktree off `production-grade-rework`; treat it as its own
final commit(s) on `main`, reviewed the same way, not as a worktree branch.
Investigation that doesn't involve writing code (e.g., if step
6's feasibility spike needs exploratory reading before any harness code is
written) uses a no-edit agent first. This machinery is internal to the
branch: it produces no additional PRs and doesn't conflict with "one PR at
the end."

**Definition of done, every step's final commit:**

- `npm run lint` (Biome) green — except steps 1–3, where lint is allowed to
  stay red until step 4 cleans it up, by design (see step 4).
- `npm run typecheck` green.
- `npm run test` green, including whatever suite exists at that point in the
  plan.
- `npm run build` green.
- `docker build .` succeeds (checked locally at minimum; wired into CI at
  step 5).
- The runtime smoke check introduced at step 2, green. Steps 1 and 2 predate
  this and are an explicit, stated exception — there's nothing to
  smoke-check until step 2 itself exists.
- At least one commit; the step's *final* commit satisfies every item above.
  A step is allowed to pass through red intermediate commits — step 16
  explicitly does — but it can never end on one.

**Rollback granularity.** Commits are the unit of rollback for this branch.
This is why step 25's PR merges with a merge commit or rebase, never a
squash: squashing would collapse steps 1–25's worth of
individually-revertible commits into one, defeating the point of keeping
them small.

**Abandonment clause.** This is a hobby project — work may pause between any
two steps for any length of time. Every step, on completion, appends one
line to a running log kept at the top of step 23's subsection (a "where
things stand / what's next" log, separate from that step's opportunistic-fix
list below it). Resuming after a gap means reading that log and the next
step's spec below, not reverse-engineering intent from the diff.

**Opportunistic-fix rule.** A small UX or rough-edge improvement noticed
while working any step is never applied inline. It's appended to step 23's
list with a one-line description and where it was noticed, and left alone
until step 23. Applying it inline would mix an unrelated, unreviewed change
into that step's characterization-test and screenshot diffs, defeating the
attribution those exist to provide.

**Decisions register.** Human decisions this plan depends on, batched here
so each is answered once instead of stalling whichever step happens to hit
it first.

*Already answered, recorded here for traceability:*

- The repo goes public, with branch protection blocking direct pushes to
  `main` (exception: `ngrims`) — step 5.
- Of the five functions this plan originally assumed would each split into
  a core-state half and a DOM half like `endGame` does, only three
  actually have a `GameState`-mutating half: `resetRound`, `startGame`, and
  `startNextRound` (core halves at step 16, DOM-facing halves at step 14).
  `startNextRound` is named separately from `resetRound`/`startGame`
  because it's a distinct top-level transition (reachable from the
  overlay's "Next round"/"Try again" and Space/Enter on game-over) that
  happens to call `resetRound` under different surrounding state than
  `startGame` does. **`showMenuScreen` and `continueGame` mutate no
  `GameState` field at all** — everything they touch (`screenState`,
  `pausedScreenState`, `lastTick`) is shell-local per step 11's disposition
  table — so they get no `game-logic.ts` function and stay entirely in
  `main.ts`, calling step 14's `dom.ts` setters directly (established
  during drafting, at step 14, correcting this earlier five-function
  assumption).
- `applyInputMode()`'s two DOM writes — `documentElement.dataset.inputMode`
  and the `aria-pressed` sync on the input-mode toggle buttons — are made by
  one named `dom.ts` setter, `setInputModeUI(mode)`, called from `input.ts`
  after it computes the mode; `input.ts` never writes either directly. The
  iOS install note's visibility gets the equivalent treatment via
  `setIosInstallNoteVisible(visible)`. Both setters are defined at step 14
  and called from step 19.

*Still open — resolve before the step named:*

- Delete or keep `stripModeQuery()` (it strips a `?players=` query
  parameter that nothing in the app currently reads) — recommendation made
  at step 19, confirmed at step 23.
- Whether to reconcile `index.html`'s `<meta name="theme-color"
  content="#111827">` with the PWA manifest's `#101318`, and if so which
  value wins — step 23.

### Step 1. Tooling baseline: Vitest, Biome, Playwright, npm scripts

**Files touched:** `package.json`, `package-lock.json`, `tsconfig.json`,
new `biome.json`, new `vitest.config.ts`, new `.dockerignore`, `.gitignore`,
new `tests/` directory (with a `.gitkeep` placeholder — Git doesn't track
empty directories, so without one this wouldn't actually appear in the
commit despite this step claiming to add it; `tests/` really does stay
empty until step 6), new `scripts/` directory (`.gitkeep` likewise, but
only until **step 2**, not step 3 — step 2 requires a real
`scripts/screenshots.mjs`/`scripts/smoke.mjs` file to exist for its
`--smoke` entry point, before step 3 adds the screenshot-capture logic to
it; the `.gitkeep` is superseded almost immediately, unlike `tests/`'s).

**Dependencies.** Add as devDependencies: `vitest`, `jsdom`,
`@biomejs/biome`, `playwright-core`. `playwright-core` — not the full
`playwright` package — deliberately: it exposes the identical `chromium`
launcher API step 3's `scripts/screenshots.mjs` needs
(`chromium.launch()`), but unlike `playwright`, its install has **no
postinstall Chromium download**. That sidesteps a real problem the full
package would create: the Dockerfile's build stage runs `npm ci` with full
devDependencies (no `--omit=dev`), and CI's `verify` job (step 5) does too
— either one, given the full `playwright` package, would trigger a
~300MB browser download inside a stage that immediately discards it,
costing build time at best and failing outright at worst in a build
environment with no network egress to Playwright's CDN. `playwright-core`
makes the question moot everywhere at once, rather than patching it
per-`npm ci`-call-site — and it does so without editing `Dockerfile` or
`nginx.conf` at all, which the Security NFR's Non-Goal excludes from this
plan's scope as a blanket, file-identity-based exclusion ("no changes to
deployment-layer config (nginx, Docker)... this doc doesn't address that
layer at all"), not one scoped to security-hardening changes specifically —
so a workaround that avoids touching either file is preferable to one that
argues its way around the Non-Goal's wording. `playwright-core` has no
bundled CLI, so it can't itself run `playwright install`; on a real
development machine (never Docker or CI, where the screenshot script never
runs), install a browser once with `npx playwright install chromium` — 
`npx` fetches the full `playwright` package's CLI temporarily to do this
without adding it as a project dependency. Documented again in step 3 and
the README (step 25). This is deliberately never wired in as a test runner
either way (Alternatives §3 rejects Playwright as a test runner; this
doesn't contradict that).

**Where tests live.** A sibling `tests/` directory, not under `src/`.
Widen `tsconfig.json`'s `include` from `["src"]` to `["src", "tests"]`, so
`npm run typecheck` and the `tsc` half of `npm run build` cover test files
too. This is safe for the production bundle: `vite build` only bundles what
`index.html`/`src/main.ts` actually import, so `tests/` never ends up in
`dist` regardless of tsconfig `include`. Add `.dockerignore`:

```
node_modules
dist
.git
.claude
tests
scripts
.screenshots
*.md
```

Excluding `tests/` from the Docker build context means the Docker image's
own `tsc` pass only ever sees `src/` (TypeScript silently skips `include`
globs that match no files — this is not an error). That's the desired
split: the production image build gates on `src/` compiling; test-file
type-correctness is already gated by the local/CI `npm run typecheck`,
which does have `tests/` in its working tree.

**`vitest.config.ts`:**

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    include: ["tests/**/*.test.ts"],
    passWithNoTests: true,
  },
});
```

`passWithNoTests: true` lets `npm run test` succeed with zero test files
present (true right after this step; step 6 adds the first ones), avoiding a
throwaway placeholder test that would need remembering to delete later.
`globals` is left at its default (`false`): test files import `describe`,
`it`, `expect` explicitly from `"vitest"` rather than relying on injected
globals — more explicit, no extra tsconfig `types` entry needed.

**`biome.json`:** initialize with `npx @biomejs/biome init`, then set
formatter and linter both enabled, `include`/`ignore` covering
`src/**`, `tests/**`, `scripts/**`, `*.json`, `*.css`, excluding
`dist/**`, `node_modules/**`, `.screenshots/**`. Rule triage (which lint
rules are green vs. suppressed) is step 4's job, not this one.

**npm scripts** (`package.json`):

```json
"scripts": {
  "dev": "vite --host 127.0.0.1",
  "build": "tsc && vite build",
  "preview": "vite preview --host 127.0.0.1",
  "test": "vitest run",
  "test:watch": "vitest",
  "lint": "biome check .",
  "format": "biome format --write .",
  "typecheck": "tsc --noEmit -p tsconfig.json",
  "screenshots": "node scripts/screenshots.mjs",
  "smoke": "node scripts/smoke.mjs"
}
```

(`screenshots` and `smoke` both reference files that don't exist until
steps 3 and 2 respectively — harmless at this point, since nothing runs
either script until those steps add them; only `npm run test`/`lint`/
`typecheck`/`build` need to actually work at the end of this step.)

**Node version.** Add `.nvmrc` at the repo root containing `24` (matching
the Dockerfile's `node:24-alpine`), and add `"engines": { "node": ">=24" }`
to `package.json`. Step 5's CI workflow reads `.nvmrc` via
`actions/setup-node`'s `node-version-file` input, so local, CI, and Docker
all agree without three separate places to update later.

**`.gitignore`:** add `.claude/` (the stray worktree registration currently
untracked in this checkout) and `.screenshots/` (step 3's output directory —
baselines are regenerated on demand from `main`, per step 0, not committed).

**`npm audit`:** run `npm audit` (full tree, dev included — `playwright` is
large) now, not fifteen steps in when a Vitest/jsdom/Biome/Playwright
advisory would be a much more disruptive discovery. Document any accepted
exceptions inline in this step's write-up; the Security NFR requires either
a clean audit or explicitly accepted exceptions, not silence.

**Exit criteria:**

- `npm ci && npm run test && npm run typecheck && npm run build` all
  succeed on a clean checkout.
- `docker build .` succeeds locally, and the build-stage log shows no
  Playwright browser download attempt.
- `npm run lint` may be red — expected, closed at step 4.
- `npm audit` run and its output recorded (clean, or exceptions named).

### Step 2. Preview publish and runtime smoke check, proven on unmodified code

Prove the preview-and-smoke pipeline now, against `main`'s untouched code,
so it is never first exercised on the day it becomes the release gate.

**The base-path problem.** `vite.config.ts` hardcodes `base: "/snake/"`. A
default build published at `https://snotalabs.com/_preview/snake/` would
therefore load asset paths rooted at `/snake/` — i.e., **production's** JS —
meaning a human reviewing the preview would actually be looking at the live
app and unknowingly signing off on unchanged code. It would also register a
service worker whose scope is `/snake/`, colliding with the real one. Build
with the base overridden for preview:

```bash
npx vite build --base=/_preview/snake/
```

**Publish**, following the established manual-preview convention (per this
project's hosting setup): `rsync -a --delete` the resulting `dist/` into
`/srv/snotalabs/root/site/_preview/snake/` on `eleven`, and drop a
`_meta.json` alongside it recording commit SHA, branch, publisher, and
timestamp.

**Verify the publish, once, against unmodified code:**

- Load `https://snotalabs.com/_preview/snake/` and confirm every asset
  request resolves under `/_preview/snake/` (open the network panel; there
  should be zero requests to `/snake/assets/...`).
- Confirm the registered service worker's scope is `/_preview/snake/`, not
  `/snake/` (DevTools → Application → Service Workers).

**Shared-origin protocol.** Preview and production are the same origin
(`snotalabs.com`), so they share `localStorage`. Every preview visit writes
real `snota-snake-best` / `snota-snake-input-mode` values. Before the first
publish under this plan, record the current production values of both keys
somewhere durable (e.g., in this step's completion note in step 23's log).
Step 26's "an existing user's stored best score survives" check must be run
from a browser profile that has never loaded `/_preview/snake/` — otherwise
it would trivially pass against a value this very pipeline already
overwrote.

**`--smoke` mode.** New file, `scripts/smoke.mjs` — not a second entry
point bolted onto `scripts/screenshots.mjs`, which doesn't exist yet at
this point in the plan (step 3 creates it). This is the first real file in
`scripts/` (superseding step 1's `.gitkeep` placeholder there), and keeps
the screenshot-capture logic step 3 adds later from sharing a file with an
unrelated responsibility. It:

- launches the published preview URL in headless Chromium,
- fails if any `console.error`, uncaught exception, or unhandled promise
  rejection is observed within 3 seconds of load,
- fails if `.shell` is not present in the DOM,
- fails if `#board`'s canvas is entirely one solid color (a cheap proxy for
  "nothing was drawn" — sample a handful of pixels via
  `page.evaluate(() => canvas.getContext("2d").getImageData(...))` and
  assert they aren't all identical).

Wire it as `npm run smoke -- <url>`. Step 0 makes this a required part of
every step's exit criteria from here on; steps 1 and this one are the
stated exception.

**Exit criteria:**

- A build with `--base=/_preview/snake/` published and manually verified
  (asset paths, SW scope) against unmodified `main`.
- Today's real `snota-snake-best`/`snota-snake-input-mode` values recorded.
- `npm run smoke -- https://snotalabs.com/_preview/snake/` passes against
  this unmodified build.

### Step 3. Visual baseline: screenshot harness and "before" capture

**File:** `scripts/screenshots.mjs` (Playwright, committed, deliberately
excluded from CI per Alternatives §3 — this is a human-eyeballed tool, not
an automated pass/fail gate). Output goes to `.screenshots/<label>/*.png`
(gitignored per step 1), where `<label>` is `baseline` for this step's
capture and `current` for every later re-shoot, so a before/after pair is
always two directories away from a manual diff.

**Driving the app.** The script builds from `main` with
`vite build --base=/tmp` (any base works locally — this isn't published)
and serves it with `vite preview`, or drives `npm run dev` directly; either
is fine since this never touches the preview slot. It uses
`page.addInitScript()` before navigation to:

- override `Math.random` with a seeded generator, so food placement (and
  therefore snake paths driven by scripted key sequences) is deterministic
  across runs;
- optionally override `navigator.userAgent`/`platform` to force
  `shouldShowIosInstallNote()` true, for the one shot that needs it.

Screens are reached by scripted `page.keyboard.press(...)` sequences (e.g.
`"1"` for 1-player start, arrow keys to move and collide for a
`gameOver` shot, `Escape` to reach menu mid-round). `input-mode` is set by
seeding `localStorage["snota-snake-input-mode"]` before navigation, not by
viewport size — `styles.css` has exactly one `@media` block (hover/pointer);
all real layout switching is driven by `:root[data-input-mode]`, written
from JS, so viewport size alone cannot select the touch layout.

**Viewports** (`page.setViewportSize`):

| Label | Size |
|---|---|
| phone-small-portrait | 375×667 |
| phone-small-landscape | 667×375 |
| phone-large-portrait | 430×932 |
| tablet-portrait | 768×1024 |
| tablet-landscape | 1024×768 |
| desktop | 1440×900 |

**Fixed baseline set — 18 shots, not the full 5-screen × 2-mode × 6-viewport
cross product** (which would be 60 images compared by eye, and would in
practice get silently skipped, worse than an honest smaller set):

*Touch mode (10):* start, menu (reached via `Escape` mid-round, so
`continueButton` is visible), playing-1P, playing-2P, and gameOver, all at
phone-small-portrait; playing-1P at phone-large-portrait and at
tablet-portrait; playing-2P at tablet-portrait; playing-1P at
phone-small-landscape and at tablet-landscape (the rotate-nudge case — these
two confirm the deliberately-unoptimized landscape look is still present,
not "fixed").

*Keyboard mode (7):* start, menu, playing-1P, playing-2P, and gameOver, all
at desktop; playing-1P at tablet-landscape (an external keyboard paired
with a tablet) and at phone-small-portrait (a paired keyboard on a phone) —
these last two are the input-mode × viewport combinations a
viewport-only matrix would miss, included because the input-mode toggle is
an explicit manual override per the Requirements, so both are ordinary
reachable usage, not edge cases, and no other layer of this plan (jsdom has
no CSS box model) can see a regression in either.

**One targeted extra:** start screen, touch mode, phone-small-portrait,
with the iOS-UA override — captures `.ios-install-note` in its visible
state (the default start-screen shot above captures it hidden, the normal
case on non-iOS).

`continueButton`'s hidden state (reached fresh from the start screen,
before any round has been played) is **not** separately screenshotted: the
button's `hidden` attribute means nothing renders in its place, so there's
no layout to verify beyond "is it in the DOM," which is a cheaper DOM
assertion in step 8's suite than a screenshot.

**Exit criteria:** all 18 PNGs present under `.screenshots/baseline/`,
captured from unmodified `main`. State in this step's write-up which
later gates (steps 4, 13+14, 18, 22, 24) re-shoot the full set versus a
named subset.

### Step 4. Biome clean-up: format sweep, then rule triage

Two commits, one step.

**(a) Format sweep.** `npm run format` (`biome format --write .`) across
`src/`, `tests/` (empty so far), and config files. Mechanical, no semantic
changes — `main.ts` has over-long lines at L331, L483, L593 and one-line
block bodies at L496, L500; `styles.css` is 739 lines of natively-nested
CSS using `color-mix()`, `env()`, and `dvh`/`svh` units, none of which
Biome's formatter restructures semantically, only whitespace/line-length.

**Exit criterion for (a):** re-run `npm run screenshots` against this
commit, output to `.screenshots/current/`, and diff every file against
`.screenshots/baseline/` — expect **zero** differences. This is exactly why
the visual baseline (step 3) had to exist before this sweep, not after: a
format-only commit is the first thing in the plan capable of silently
moving a pixel, and this is the first opportunity to prove it didn't.

**(b) Rule triage.** Run `npm run lint`. `main.ts` has 17 non-null
assertions (16 `document.querySelector<...>()!` calls — including the
`#app` mount-point lookup at the very top of the file, easy to miss since
it's inline with an assignment rather than its own `const` — plus
`canvas.getContext("2d")!`) that will trigger Biome's
`noNonNullAssertion`-style rule (exact rule name depends on the Biome
version installed at step 1); there will likely be others. For each rule
that fires: either fix the flagged code (preferred where the fix is
mechanical and risk-free), or suppress it in `biome.json` with a one-line
reason comment next to the suppression. "Deferred, still red" is not an
available third option — step 0 makes a green `npm run lint` part of every
subsequent step's definition of done, and a lint baseline that's
permanently red destroys the ability to tell "expected red" from "I broke
something."

**Exit criterion for (b):** `npm run lint` exits 0 repo-wide, and
`biome.json` documents every suppression with a reason.

### Step 5. Make the repo public; CI workflow and branch protection

**Why this step exists.** The Testability & CI Requirement demands CI
"enforced as a required check before merge (branch protection)." Private
`snota-labs` repos can't get free branch protection or GitHub Rulesets
(both are gated behind Team/Enterprise for private repos in this org) — so
satisfying the Requirement as written means the repo goes public. This was
confirmed with the human (not re-litigated here); this step executes it.

**Audit before flipping visibility.** Run, from the repo root:

```bash
git log --all -p | grep -inE 'api[_-]?key|secret|password|token|BEGIN (RSA|OPENSSH|PRIVATE) KEY'
git log --all --source --remotes --name-only | grep -inE '\.env$|\.pem$|credential'
```

Also eyeball `git log --oneline --all` for anything sensitive in commit
messages. This is a small, young repo (one prior merged PR), so this is
expected to turn up nothing. **No-go branch, stated concretely, same as
step 6's:** if the audit finds something that shouldn't be public, stop —
remediation (history rewrite) is a materially larger, more disruptive
undertaking than anything else in this plan, and doing it on a single
long-lived branch mid-flight is its own hazard. Re-plan with the human
before continuing, rather than pushing through.

**Flip visibility:**

```bash
GH_TOKEN=$(~/bin/snota-gh-token) gh repo edit snota-labs/snota-snake --visibility public --accept-visibility-change-consequences
```

Confirm the no-LICENSE Non-Goal still holds: public with no `LICENSE` file
means default copyright (all rights reserved) applies, which is what the
Non-Goal intends — no change needed, just record that it was checked.

**`.github/workflows/ci.yml`:**

```yaml
name: CI
on:
  pull_request:
  workflow_dispatch:

jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc
          cache: npm
      - run: npm ci
      - run: npm run lint
      - run: npm run typecheck
      - run: npm run test
      - run: npm run build

  docker:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: docker build .
```

No `push` trigger: nothing merges into `main` until step 25, so there's no
branch to run continuous push-triggered CI against yet, and step 0's
per-step local exit criteria already cover the same ground on every commit.
`docker build` is its own job, on the same two triggers, kept separate from
`verify` so a slow Docker layer-cache-cold build doesn't block the fast
feedback of lint/typecheck/test/build (25 steps' worth of pushes running a
full `node:24-alpine npm ci` in `verify` too would be wasteful).

**Exercise the PR trigger now**, not on merge day: either run
`workflow_dispatch` manually once against the current branch tip, or open a
short-lived throwaway PR (`production-grade-rework` → a scratch branch, or
vice versa) and close it without merging, purely to confirm the
`pull_request` trigger actually fires and both jobs pass. This is the same
anti-pattern step 2 exists to prevent for the preview pipeline.

**Branch protection, via a GitHub Ruleset, not classic branch protection.**
Classic protection's "include administrators" toggle, left off, doesn't
exempt `ngrims` specifically — it exempts *every* account with Admin
permission on the repo, which for an org-owned repo includes every org
owner, not just `ngrims`, and anyone else ever granted Admin later, silently
and without this plan's knowledge. That's a wider exemption than "ngrims
exempted" asks for. Now that the repo is public, GitHub Rulesets are
available and support a named bypass-actor list instead of a blanket
admin-bypass — use that:

```bash
NGRIMS_ID=$(gh api users/ngrims --jq .id)
GH_TOKEN=$(~/bin/snota-gh-token) gh api repos/snota-labs/snota-snake/rulesets \
  --method POST \
  -f name="main-protection" \
  -f target="branch" \
  -f enforcement="active" \
  -f 'conditions[ref_name][include][]=refs/heads/main' \
  -f 'rules[][type]=pull_request' \
  -f 'rules[][type]=required_status_checks' \
  -f "bypass_actors[][actor_id]=$NGRIMS_ID" \
  -f 'bypass_actors[][actor_type]=User' \
  -f 'bypass_actors[][bypass_mode]=always'
```

(Illustrative shape — `gh api`'s flag syntax for nested arrays is fiddly
enough that the engineer implementing this step should expect to iterate
against GitHub's Rulesets API docs rather than copy this verbatim; the
important, non-negotiable part is: `pull_request` and
`required_status_checks` rules targeting `refs/heads/main`, enforcement
`active`, and a `bypass_actors` list containing exactly `ngrims`'s user ID
with `bypass_mode: "always"` — nothing else.) The `snota-lobert` GitHub
App isn't in that list and has no admin/bypass rights of its own (its
permissions are scoped to dev-workflow minimum per this project's global
instructions), so it stays blocked from direct pushes; `ngrims` alone can
bypass, regardless of who else ever gains Admin on the repo or org.

This is a stricter, real, server-side version of the existing local
`core.hooksPath` push-safety-net hook (which only protects pushes made
from a machine that has that hook installed) — not a duplicate of it; both
stay in place.

**What CI is actually worth between here and step 25.** Since nothing
merges early, CI green does not mean "the app loads" — it duplicates the
local per-step gate from step 0, minus the runtime smoke check (CI doesn't
publish anywhere to smoke-check against). Its real value in this window is
a cold-cache, clean-machine build and confirmation that the pinned Node
version (`.nvmrc`) actually agrees between local and CI. That's enough to
justify it running now rather than waiting for step 25.

**Exit criteria:**

- Repo is public; audit results recorded as clean (or the no-go branch was
  taken instead, in which case this step doesn't close).
- `.github/workflows/ci.yml` committed; both jobs proven green via a manual
  `workflow_dispatch` run or throwaway PR.
- The ruleset is live, confirmed via `gh api
  repos/snota-labs/snota-snake/rulesets` listing it with `enforcement:
  "active"`, the `pull_request`/`required_status_checks` rules, and a
  `bypass_actors` list containing `ngrims` and no one else — checked
  explicitly, not assumed, since a wrong bypass list is exactly the failure
  mode this mechanism was chosen to avoid.
- A direct `git push` to `main` from a non-`ngrims` context is confirmed to
  be rejected server-side (try it once against a trivial commit, expect the
  push to fail).

### Step 6. Test harness seam for the monolith (go/no-go)

A small, explicitly-gated spike before any characterization tests are
written. The goal is to prove `main.ts` can be driven under jsdom at all,
cheaply, before betting steps 7 onward on it.

**What breaks today, importing `main.ts` under jsdom, in order:**

1. No `#app` element exists in a bare jsdom document — the very first line,
   `document.querySelector<HTMLDivElement>("#app")!.innerHTML = ...`,
   throws on the non-null assertion.
2. `window.matchMedia` is undefined in jsdom by default —
   `window.matchMedia("(hover: hover) and (pointer: fine)")` throws.
3. `canvas.getContext("2d")` returns `null` in jsdom (no 2D rendering
   implementation) — the init-time `draw()` call dereferences it and
   throws.
4. `localStorage`, `requestAnimationFrame`, and `navigator.platform` /
   `navigator.maxTouchPoints` are all read at module load or shortly after.

**Files:** `tests/support/harness.ts` (new), and `vitest.config.ts`
(amending step 1's version) to wire it in:

```ts
export default defineConfig({
  test: {
    environment: "jsdom",
    include: ["tests/**/*.test.ts"],
    passWithNoTests: true,
    setupFiles: ["tests/support/harness.ts"],
  },
});
```

**Stubs, installed in a `beforeEach`:**

- Set `document.body.innerHTML = '<div id="app"></div>'` before each
  import, so `#app` exists.
- `window.matchMedia = (query) => ({ matches: false, media: query,
  addEventListener: vi.fn(), removeEventListener: vi.fn(), ... })` — a
  minimal object satisfying `MediaQueryList`'s shape. `applyInputMode`
  registers its change handler via this mock's `addEventListener`, a
  `vi.fn()`, so a test retrieves it via
  `matchMediaMock.addEventListener.mock.calls[0][1]` and invokes it
  directly to simulate a media-query change.
- `HTMLCanvasElement.prototype.getContext = () => mockContext`, where
  `mockContext` is a plain object implementing exactly the
  `CanvasRenderingContext2D` methods/properties `draw()`, `drawCell()`,
  and `roundedRect()` call: `clearRect`, `fillRect`,
  `createLinearGradient` (returning an object with `addColorStop`),
  `beginPath`, `moveTo`, `lineTo`, `arcTo`, `closePath`, `stroke`, `fill`,
  plus the writable properties `fillStyle`, `strokeStyle`, `lineWidth`,
  `shadowColor`, `shadowBlur`. Every method is a `vi.fn()`; nothing needs
  to actually render pixels for jsdom purposes.
- `requestAnimationFrame` is replaced with a stub that stores the callback
  and a controllable `now` counter, rather than jsdom's real timer-driven
  implementation — this is what `advanceTicks` (below) drives.
- `Math.random` is replaced with `vi.spyOn(Math, "random")`, defaulting to
  `0.5` but controllable per-test (see below) — without this, `placeFood()`
  is undriveable: a test can't know where food will land, so it can't script
  a snake into eating it, and steps 7/8's tests (best-score-on-eating,
  HUD-updates-on-eating) have no way to trigger their trigger condition.
- `navigator.platform` / `navigator.maxTouchPoints` are left at jsdom's
  defaults unless a specific test needs to simulate iOS (matching
  `shouldShowIosInstallNote`'s check) — override per-test via
  `vi.stubGlobal` where needed.
- `localStorage` is provided natively by jsdom; clear it in `afterEach` so
  state never leaks between tests.

**Steering food placement.** `placeFood()` computes
`x = Math.floor(random() * GRID_SIZE)`, `y = Math.floor(random() * GRID_SIZE)`
(`GRID_SIZE` is 21). To make food land at a specific cell `(fx, fy)`, queue
two return values from the `Math.random` spy:
`mockImplementationOnce(() => fx / 21).mockImplementationOnce(() => fy / 21)`.
A test that needs food at a cell the snake can reach in a known number of
moves sets this up before calling `reload()` (food is placed once at
init) or before the `tick()` call that will next place it.

**Listener teardown.** `vi.resetModules()` plus a dynamic `import()` re-runs
`main.ts`'s top-level `window.addEventListener` calls on the same jsdom
`window` every time, without removing the previous set — left unaddressed,
a test file with many tests ends up with N accumulated listener sets
firing per simulated event, which can pass by coincidence in a small file
and fail confusingly later. Canvas listeners don't have this problem: the
canvas node itself is destroyed and recreated by every `reload()` (it lives
inside `#app`'s replaced `innerHTML`), so there's nothing stale to track
there — only `window`, which persists across reloads, needs this:

```ts
function trackWindowListeners() {
  const added: [string, EventListenerOrEventListenerObject][] = [];
  const original = window.addEventListener.bind(window);
  window.addEventListener = ((type, listener, opts) => {
    added.push([type, listener as EventListenerOrEventListenerObject]);
    return original(type, listener, opts);
  }) as typeof window.addEventListener;
  return () => {
    for (const [type, listener] of added) window.removeEventListener(type, listener);
    window.addEventListener = original;
  };
}
```

Call `trackWindowListeners()` in `beforeEach`, **before** the test body's
`reload()` call (so it's already wrapping `addEventListener` when
`main.ts`'s top-level code runs) — store the returned teardown function and
call it in `afterEach`. The `afterEach` restore of `window.addEventListener`
to `original` matters as much as the removals: without it, each
`beforeEach` re-wraps an already-wrapped function, and the wrapping itself
(not just the listeners) accumulates across tests.

**`advanceTicks(n)`:** calls the stored `requestAnimationFrame` callback
`n` times, incrementing the stub's `now` counter by 200ms between calls.
200ms exceeds `currentStepMs()`'s full range (58–116ms) at every level, so
each call reliably crosses `loop()`'s `time - lastTick >= currentStepMs()`
threshold and produces exactly one tick, regardless of current level/speed.

**`reload()`:** the per-test import helper —
`vi.resetModules(); document.body.innerHTML = '<div id="app"></div>';
await import("../../src/main.ts");` — returning nothing (the monolith has
no exports); tests interact with it entirely through the DOM and simulated
events.

**One smoke test** (`tests/support/harness.smoke.test.ts`): boots the
monolith via `reload()` and asserts
`document.querySelector(".shell")?.getAttribute("data-screen") === "start"`
and `document.querySelector("#bottomScore")?.textContent === "0"`.

**No-go branch, stated concretely, not decoratively.** If driving the
monolith this way turns out to be a swamp — stubs fighting each other,
listener teardown unreliable, `advanceTicks` producing flaky results — stop
here and re-plan with the human rather than pushing through under
sunk-cost pressure. Concretely, that means rewriting: step 7's fixes would
need to land with narrower, more surgical tests instead of the full
characterization suite; step 8 shrinks or changes shape; step 21 (which
ports step 8's suite onto the decomposed modules) has less to port; and
step 24's human-playtest checklist grows to cover whatever the automated
suite ends up unable to.

**Exit criteria:** the smoke test passes; running it twice in the same
`describe` block (proving reload + teardown works repeatedly) still passes
with no duplicate-firing assertion failures if a second smoke test adds one
key press and asserts it had exactly one effect.

### Step 7. Land the two required behavior fixes against the monolith

Both required fixes land now, against the monolith, before any
restructuring — deliberately first, per step 0's decisions and the
Requirements' framing of both as top-priority correctness issues, not
nice-to-haves.

**Fix 1: the best-score overwrite.** Today (`main.ts:365–373`):

```ts
if (ateFood) {
  level = currentLevel();
  const total = totalScore();
  if (total > best) {
    best = total;
    localStorage.setItem("snota-snake-best", String(best));
  }
  food = placeFood();
}
```

`totalScore()` sums *all active snakes* — in two-player mode that's both
players combined, which can exceed anything a real single-player run
produces, and nothing here gates the write on `twoPlayer`. Fix:

```ts
if (ateFood) {
  level = currentLevel();
  if (!twoPlayer && snakes[0].score > best) {
    best = snakes[0].score;
    localStorage.setItem("snota-snake-best", String(best));
  }
  food = placeFood();
}
```

In single-player mode `snakes[0].score` already equals `totalScore()`
(`getActiveSnakes()` returns just `[snakes[0]]`), so this changes nothing
observable in 1P; it only removes the 2P path's ability to write `best` at
all. `bestAtRoundStart` (used for the "High score!"/"Nice try!" overlay
text, set in `resetRound()` from the current `best`) is unrelated to this
bug and needs no change — confirm it still reads correctly once `best` can
no longer be inflated by 2P rounds.

**Test** (`tests/game-fixes.test.ts`, driven through the step-6 harness):
a two-player round totaling more than the current best must leave `best`
(and the persisted `localStorage` value) unchanged; a single-player round
scoring above the current best must update both.

**Fix 2: the dropped-turn cap.** Today (`main.ts:437–445`):

```ts
function queueDirection(player: PlayerIndex, candidate: Direction) {
  const snake = snakes[player];
  if (!snake) return;
  const queue = directionQueues[player];
  const lastDirection = queue[queue.length - 1] ?? snake.direction;
  if (candidate === opposite[lastDirection] || candidate === lastDirection) return;
  queue.push(candidate);
  if (queue.length > 2) queue.shift();
}
```

**Audit of every early-return/drop path**, since removing the cap alone
isn't sufficient:

- The `candidate === opposite[lastDirection] || candidate === lastDirection`
  guard: a **correct rejection**, not a bug. Queuing a 180° reversal is an
  instant illegal move in this game's rules (colliding with your own neck);
  queuing the same direction again is a no-op. Neither represents a
  distinct player intent being lost. No change.
- The turn-button handler's `if (screenState !== "playing" || (!twoPlayer
  && player === 1)) return;` guard: also a **correct rejection** — input
  for a screen that isn't playing, or for a player-two control that
  doesn't exist in 1P mode, isn't a "dropped turn," it's an input that
  shouldn't apply. No change.
- The one real bug: `if (queue.length > 2) queue.shift();` silently
  discards the oldest queued turn once a third distinct direction is
  queued within a single tick window. This is what gets fixed.

**The bound that replaces the cap.** Removing the length check entirely
would let a queue built entirely of same/opposite-rejected-so-only-genuine
alternating turns grow without limit if a player mashes keys faster than
the game ticks — at the extreme, a snake could keep "driving itself" on
stale input long after the player stops. A tick interval is 58–116ms;
distinguishable, deliberate keystrokes from a human happen no faster than
roughly every 100–150ms even for fast players, so no more than 2–3 genuine
turns should ever realistically queue up within one tick window. Cap the
queue at **4** — comfortable headroom above realistic play, while bounding
worst-case "drives itself" behavior to at most 4 ticks (under half a
second at the fastest level, not the open-ended behavior an unbounded
queue would allow). When the queue is already at the cap, a new candidate
is **not enqueued** (silently ignored, not swapped in for the oldest) —
the player has already committed to their next four moves; treat further
rapid input beyond that as noise rather than displacing an already-queued,
intentional command:

```ts
function queueDirection(player: PlayerIndex, candidate: Direction) {
  const snake = snakes[player];
  if (!snake) return;
  const queue = directionQueues[player];
  const lastDirection = queue[queue.length - 1] ?? snake.direction;
  if (candidate === opposite[lastDirection] || candidate === lastDirection) return;
  if (queue.length >= 4) return;
  queue.push(candidate);
}
```

**Tests:** three rapid, distinct, non-opposite turns queued within one tick
must all still be applied (the originally-verified gap); five alternating
perpendicular turns queued within one tick must result in exactly 4 queued
and the 5th silently ignored, not shifting anything out; a player mashing
alternating turns continuously for a simulated 5 seconds
(`advanceTicks`-driven) must never carry more than 4 queued turns at any
point sampled between ticks.

**Exit criteria:** both fixes committed with their tests, step-6 harness
smoke test still passing, `npm run lint`/`typecheck`/`build` green.

### Step 8. Characterization test suite against the monolith

A transitional jsdom suite, built on the step-6 harness, pinning today's
**post-fix** observable behavior so every restructuring step from 9 through
20 can be checked against it unmodified. Retired at step 21 by porting each
assertion onto the decomposed modules.

**Bounded scope** (this suite is exercised, unmodified, at nearly every
step from 9 through 20 — its size multiplies the cost of each of those
steps' exit criteria, so it's scoped explicitly rather than left
open-ended):

**File layout**, all under `tests/characterization/`:

- `screens.test.ts` — screen transitions: start→playing(1P) via `"1"` and
  via the "1 player" button; start→playing(2P) via `"2"` and the "2
  player" button; playing→menu via `Escape`; menu→playing via `Enter`,
  `Space`, and the continue button (only when a round was already
  started — `continueButton` must be `hidden` otherwise); playing→gameOver
  on collision; gameOver→playing(next round) via `Space`, `Enter`, and the
  primary overlay button.
- `hud.test.ts` — HUD text after state changes: score/level/best text
  nodes update after a tick that eats food; in 2P mode, `bottomScore`
  reads `${matchWins[0]}-${matchWins[1]}` and `topScore` reads the
  reversed pair; in 1P mode `topScore`/`topScoreLabel` show player two's
  raw score under the "P2" label. The **`updateHud()` call-site table**,
  produced here as a named artifact for steps 20 and 21 to check against:
  seven call sites — init (after the iOS-note check), `tick()`,
  `endGame()`, `startNextRound()`, `startGame()`, `showMenuScreen()`,
  `continueGame()`. A test exists for each: trigger that path, assert the
  HUD actually reflects the resulting state.
- `overlay.test.ts` — overlay content: 1P game-over shows "High score!" or
  "Nice try!" (score-dependent) with `"Score: N"` and both primary buttons
  reading "Try again"; 2P game-over shows "Draw!" / "Red wins!" / "Blue
  wins!" with `"Red: X - Blue: Y"` and both primary buttons reading "Next
  round".
- `input.test.ts` — key/pointer handling: arrow keys move player one;
  WASD moves player two in 2P and player one (as an alternate) in 1P;
  turn buttons respect the `data-player`/`data-turn` guard (disabled
  outside `"playing"`, and player-two's buttons have no effect in 1P);
  a canvas swipe (`pointerdown` + `pointerup` with ≥24px displacement)
  turns player one in the swipe direction.
- `a11y.test.ts` — every `aria-label` string in the template, asserted
  verbatim (16 total, from `main.ts:63–138` at draft time): "Choose game
  mode", "Control type", "Player two controls", "Player two turn
  controls", "Player two turn left", "Player two turn right", "Snake
  game", "Snake board", "Player two round actions", "Player one round
  actions", "Player one controls", "Player one turn controls", "Player one
  turn left", "Player one turn right", "Player two uses W A S D", "Player
  one uses the arrow keys". Also: `role="group"` on the input-mode
  toggle; `aria-pressed` syncing correctly on both toggle buttons after
  `applyInputMode()` runs; exactly 15 `<button>` elements present in the
  template; `.turn-button` elements' `disabled` state is `true` on
  start/menu/gameOver and `false` on playing.
- `snapshot.test.ts` — one `.shell.outerHTML` byte-identical snapshot,
  captured at the initial `"start"` screen state immediately after
  `reload()`, before any interaction. Scoped to this single state
  deliberately: it exists specifically as step 13's exit criterion (the
  verbatim template move shouldn't alter rendered markup by even one
  byte), not as a general-purpose regression net for every screen — a
  full-markup snapshot at every dynamic state would be brittle against
  legitimate internal refactors that don't change final output. Every
  other screen/state is covered by the targeted assertions above instead.

**Exit criteria:** all six files pass against the post-step-7 monolith;
the `updateHud()` call-site table and the 16-string aria-label list exist
as named, referenceable artifacts (this file's test descriptions are
sufficient — no separate document needed) for steps 20 and 21 to check
against later.

### Step 9. `config.ts`: single source of truth

**File:** `src/config.ts`. No imports beyond nothing (plain constants), so
it's safe to import from both browser code (`main.ts` and friends) and
Vite's Node-side config (`vite.config.ts`).

```ts
export const BRAND_NAME = "Snota Snake";
export const BRAND_SHORT_NAME = "Snake";
export const BRAND_DESCRIPTION = "A fast one- or two-player Snake game.";
export const HOME_LINK_HREF = "/";

export const IOS_INSTALL_NOTE =
  "Tip: To add this to your Home Screen, tap Share, Add to Home Screen, leave Open as Web App on, then tap Add.";

export const STORAGE_KEY_PREFIX = "snota-snake-";

// index.html's <meta name="theme-color"> and the PWA manifest's
// theme_color/background_color are known to disagree today (#111827 vs
// #101318). Kept as two separate, deliberately-named fields — reconciling
// which one wins is a visible UX decision, deferred to step 23, not
// something to paper over here.
export const INDEX_HTML_THEME_COLOR = "#111827";
export const MANIFEST_THEME_COLOR = "#101318";
export const MANIFEST_BACKGROUND_COLOR = "#101318";

// Canvas gameplay palette. PLAYER_PAINT's values are already
// byte-identical to styles.css's --red-player/--blue-player custom
// properties — centralizing them here doesn't change a single rendered
// pixel, it just gives the two already-duplicated copies one documented
// source, with the sync check below to keep them from silently drifting
// apart later.
export const PLAYER_PAINT = [
  { body: "#e11d48", head: "#fecdd3", glow: "#f4728b", headGlow: "#ffffff" },
  { body: "#2563eb", head: "#bfdbfe", glow: "#60a5fa", headGlow: "#ffffff" },
] as const;

export const FOOD_COLOR = "#22c55e";
export const FOOD_GLOW = "#86efac";
export const BOARD_GRADIENT_FROM = "#13242a";
export const BOARD_GRADIENT_TO = "#1d332b";
export const GRID_LINE_COLOR = "rgba(255,255,255,0.045)";

export const MANIFEST_ICONS = [
  { src: "icons/pwa-192x192.png", sizes: "192x192", type: "image/png", purpose: "any" },
  { src: "icons/pwa-512x512.png", sizes: "512x512", type: "image/png", purpose: "any" },
  { src: "icons/maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
] as const;
```

Deliberately **not** here: `gridSize`, `baseStepMs`, `pointsPerFood`,
`pointsPerLevel`, `speedupPerLevelMs`, `minimumStepMs`. Those are gameplay
*tuning* constants, not config/branding values — the Design Overview's
module table assigns them to `game-logic.ts`, and they move there at step
11, not here.

**Not wired into `main.ts` yet.** The template literal's branding strings
(`home-link` text/`href`, the iOS install note copy, `<h1>Snota Snake</h1>`)
can't be sourced from `config.ts` until the template itself moves to
`dom.ts` at step 13 — wiring happens at step 14. Recorded here so the
Maintainability requirement doesn't quietly go unmet by being forgotten
between steps.

**`vite.config.ts` wiring** — replace the manifest option's literal values:

```ts
import {
  BRAND_NAME, BRAND_SHORT_NAME, BRAND_DESCRIPTION,
  MANIFEST_BACKGROUND_COLOR, MANIFEST_THEME_COLOR, MANIFEST_ICONS,
} from "./src/config";
// ...
manifest: {
  name: BRAND_NAME,
  short_name: BRAND_SHORT_NAME,
  description: BRAND_DESCRIPTION,
  start_url: ".",
  scope: ".",
  display: "standalone",
  orientation: "any",
  background_color: MANIFEST_BACKGROUND_COLOR,
  theme_color: MANIFEST_THEME_COLOR,
  categories: ["games"],
  icons: [...MANIFEST_ICONS],
},
```

`config.ts` runs inside Vite's Node-side config loader here, not just the
browser bundle — confirmed free of DOM/CSS/browser side effects (it's
nothing but exported constants, so this holds trivially, but state it as a
constraint for whoever edits it later). `vite.config.ts` isn't covered by
`tsconfig.json`'s `include`, so `npm run typecheck` doesn't see this file
today; add `"vite.config.ts"` to `tsconfig.json`'s `include` array
(`["src", "tests", "vite.config.ts"]`) rather than introducing a second
tsconfig — a one-line change sufficient for a file this small.

**Owns the `index.html`/`styles.css` sync problem.** Two things can't
`import` `config.ts` and must be kept in sync by hand otherwise:
`index.html`'s static `<title>`, `<meta name="description">`, and
`<meta name="apple-mobile-web-app-title">` tags; and `styles.css`'s
`--red-player`/`--blue-player` custom properties (used throughout the
stylesheet for panel accents, borders, and buttons — not dead code, so
they can't simply be deleted in favor of the TS constant). Chosen
mechanism: a lightweight CI check, not a documented convention alone — a
convention relies on someone remembering, exactly the failure mode this
whole rework exists to close off elsewhere.

**`scripts/check-config-sync.mjs`:** imports the relevant exports from
`src/config.ts` — `import { ... } from "../src/config.ts"`, with the
explicit `.ts` extension. This works unmodified because `.nvmrc` (step 1)
pins Node 24, which strips erasable TypeScript syntax natively (stable
since Node 23.6); `config.ts`'s plain `const`/`as const` exports are
erasable syntax, so no build step or loader flag is needed to run this
script directly with `node`. Reads `index.html` and `src/styles.css` as
text, and asserts, each anchored to its specific tag/property rather than
a bare substring search (a bare substring could coincidentally match text
in the wrong tag and defeat the check's purpose):

- `index.html` contains `<title>${BRAND_NAME}</title>`.
- `index.html` matches
  `/<meta name="description" content="([^"]*)"/` with
  the captured group equal to `BRAND_DESCRIPTION`.
- `index.html` matches
  `/<meta name="apple-mobile-web-app-title" content="([^"]*)"/`
  with the captured group equal to `BRAND_NAME`.
- `styles.css` contains `--red-player: ${PLAYER_PAINT[0].body};` and
  `--blue-player: ${PLAYER_PAINT[1].body};` verbatim (these are custom
  property declarations, not attributes, so an anchored substring check is
  already unambiguous here without a regex).

Deliberately **not** checked: `index.html`'s theme-color meta tag, since
`INDEX_HTML_THEME_COLOR` and `MANIFEST_THEME_COLOR` are intentionally
different values right now (see above) — adding a check that would fail
immediately would be nonsensical. Revisit if step 23 reconciles them.

Wire as `"check:config-sync": "node scripts/check-config-sync.mjs"` in
`package.json`, and add it as a step in the `verify` job of step 5's CI
workflow (this step amends that workflow — say so explicitly rather than
leaving CI frozen at its step-5 shape).

**Exit criteria:**

- `npm run build` succeeds; `dist/manifest.webmanifest`, built fresh from
  this commit, matches field-for-field what `vite.config.ts` specifies
  (not the stale `dist/` already sitting in the working tree from an
  earlier build).
- `npm run check:config-sync` passes against the current `index.html` and
  `styles.css`.
- The check is proven to actually catch drift: temporarily change one
  watched value (e.g. edit `index.html`'s `<title>` without touching
  `config.ts`), confirm `check:config-sync` fails, then revert.

### Step 10. `storage.ts`: persistence boundary

**File:** `src/storage.ts`. Depends only on `config.ts` (for
`STORAGE_KEY_PREFIX`) and the browser's `localStorage`.

```ts
import { STORAGE_KEY_PREFIX } from "./config";

const BEST_KEY = `${STORAGE_KEY_PREFIX}best`;
const INPUT_MODE_KEY = `${STORAGE_KEY_PREFIX}input-mode`;

export type InputModeOverride = "touch" | "keyboard" | null;

export function getBest(): number {
  try {
    return Number(localStorage.getItem(BEST_KEY) ?? 0);
  } catch {
    return 0;
  }
}

export function setBestIfHigher(score: number): number {
  const current = getBest();
  if (score <= current) return current;
  try {
    localStorage.setItem(BEST_KEY, String(score));
  } catch {
    // Safari private browsing / quota exceeded — best-effort only; the
    // in-memory value the caller already has is still correct for this
    // session, it just won't persist.
  }
  return score;
}

export function getInputModeOverride(): InputModeOverride {
  try {
    const saved = localStorage.getItem(INPUT_MODE_KEY);
    return saved === "touch" || saved === "keyboard" ? saved : null;
  } catch {
    return null;
  }
}

export function setInputModeOverride(mode: "touch" | "keyboard"): void {
  try {
    localStorage.setItem(INPUT_MODE_KEY, mode);
  } catch {
    // best-effort, same as above
  }
}
```

**Backwards compatibility, verified concretely.**
`${STORAGE_KEY_PREFIX}best` must equal the literal string
`"snota-snake-best"` (today's key), and `${STORAGE_KEY_PREFIX}input-mode`
must equal `"snota-snake-input-mode"` (today's key) — `STORAGE_KEY_PREFIX`
is `"snota-snake-"`, so this holds by construction, but it's asserted
directly rather than trusted, because a one-character drift here would
silently strand every existing user's best score with no error anywhere in
the pipeline, and a production rollback (step 26) cannot undo it once it's
shipped.

**`setBestIfHigher`'s return value matters**, and its caller is `main.ts`
(the shell), never `game-logic.ts`. `best` isn't a `GameState` field at
all (step 11's disposition table marks it storage-derived, held only
transiently wherever a caller needs it) and `game-logic.ts` never touches
`localStorage` (the module table's purity boundary) — so `tick()` (step
16) returns an event describing what happened, and it's `main.ts` that
inspects that event, decides whether to persist a new best score, and
calls `setBestIfHigher` itself. Returning the resulting value from this
function means that caller doesn't need a separate `getBest()` call
immediately after to know what to display.

**Tests** (`tests/storage.test.ts`, run with jsdom's real `localStorage` —
no mocking needed):

- `getBest()` returns `0` with nothing stored, and the stored number
  otherwise.
- `setBestIfHigher(150)` over a current best of `100` updates and persists
  `150`, and returns `150`.
- `setBestIfHigher(80)` over a current best of `100` leaves the stored
  value and the returned value at `100` (this is the fix from step 7,
  re-tested here at its new home).
- The literal key assertions above.
- Simulate a `localStorage.setItem` throw (e.g. `vi.spyOn(Storage.prototype,
  "setItem").mockImplementation(() => { throw new DOMException("quota"); })`)
  and confirm `setBestIfHigher` still returns the higher value without
  throwing.
- Same throw-simulation for `getBest`/`getInputModeOverride`, confirming
  they fall back to `0`/`null` rather than propagating the exception.

**Exit criteria:** all tests above pass; `npm run typecheck`/`lint`/`build`
green; `main.ts` is not yet touched (that's step 16's job for `best`, step
19's for the input-mode override) — this step only adds the new module and
its tests.

### Step 11. `game-logic.ts` (a): `GameState` shape, constants, and the state disposition table

**File:** `src/game-logic.ts`. Nothing adopts this yet — `main.ts` is
untouched by this step. The deliverable is the type, the moved constants,
and the disposition table below, which every later step through 20 is
checked against.

```ts
export type Direction = "up" | "down" | "left" | "right";
export type TurnSide = "left" | "right";
export type PlayerIndex = 0 | 1;
export type ScreenState = "start" | "menu" | "playing" | "gameOver";
export type Cell = { x: number; y: number };
export type SnakeState = {
  body: Cell[];
  direction: Direction;
  score: number;
  alive: boolean;
};

export const GRID_SIZE = 21;
export const BASE_STEP_MS = 116;
export const POINTS_PER_FOOD = 10;
export const POINTS_PER_LEVEL = 50;
export const SPEEDUP_PER_LEVEL_MS = 7;
export const MINIMUM_STEP_MS = 58;

export type GameState = {
  snakes: [SnakeState, SnakeState];
  food: Cell;
  level: number;
  twoPlayer: boolean;
  matchWins: [number, number];
  gameOver: boolean;
  hasStartedRound: boolean;
  bestAtRoundStart: number;
  directionQueues: [Direction[], Direction[]];
};
```

(Values moved verbatim from `main.ts`'s current top-level `const`s of the
same names. The `SCREAMING_SNAKE_CASE` renaming above applies only to the
six scalar gameplay-tuning numbers (`GRID_SIZE`, `BASE_STEP_MS`, etc.) —
`startSnakes`, `directionVectors`, and `opposite` move into this file too,
as supporting data, but **keep their existing camelCase names**: they're
compound data structures (an array of starting snakes, a lookup table, a
lookup table), not scalar tuning constants, so they don't fall under the
same renaming convention. `cloneStartSnakes`, `tick`, and `queueDirection`
(steps 15–16) all reference them by these unchanged names.)

**The disposition table.** All 15 of `main.ts`'s current module-level
`let`s, assigned to exactly one destination — this is the real content of
this step, not the type declaration above:

| `let` today | Destination |
|---|---|
| `snakes` | `GameState.snakes` |
| `food` | `GameState.food` |
| `level` | `GameState.level` |
| `twoPlayer` | `GameState.twoPlayer` |
| `matchWins` | `GameState.matchWins` |
| `gameOver` | `GameState.gameOver` |
| `hasStartedRound` | `GameState.hasStartedRound` |
| `bestAtRoundStart` | `GameState.bestAtRoundStart` |
| `directionQueues` | `GameState.directionQueues` |
| `best` | **not** `GameState` — storage-derived; read via `storage.ts`'s `getBest()`, written via `setBestIfHigher()`, held only transiently where a caller needs it |
| `screenState` | shell session state, stays a `main.ts`-local `let` |
| `pausedScreenState` | shell session state, stays a `main.ts`-local `let` |
| `lastTick` | shell session state, stays a `main.ts`-local `let` — **must not** move into `GameState`; see below |
| `touchStart` | input-module local (moves to `input.ts` at step 19) |
| `inputModeOverride` | input-module local, same as `touchStart` — stays a plain `let` in `main.ts` until step 19 relocates it into `input.ts`'s `wireInput` closure, initialized once from `storage.ts`'s `getInputModeOverride()` and updated locally on toggle-click (not re-fetched from storage on every read — it only changes via that one click handler, which already updates both the local value and the persisted one) |

**Why this can't be left to judgement mid-refactor.** `best` and
`bestAtRoundStart` are both read inside `tick()`/`endGame()`, so this
table's split between "storage-derived" and "`GameState` field" directly
sets `tick`'s new signature at step 16 and `dom.ts`'s at step 14.
`screenState` is read by `loop()`, `endGame()`, `updateHud()`, the keydown
handler, and the turn-button handler — its "stays in `main.ts`" placement
here is what settles step 19's "does `input.ts` get a state-snapshot
getter, or does `main.ts` gate" question in the direction of the **former**:
`screenState` staying `main.ts`-local means `input.ts` can't read it
directly, so it needs read-only accessors passed in (`getScreenState`,
`isTwoPlayer`) rather than `main.ts` intercepting and gating every input
event itself — exactly what step 19's `InputCallbacks` provides.
Most importantly: **`lastTick` must stay out of `GameState`.** `loop()`'s
frame-timing math (`time - lastTick >= currentStepMs()`) is a shell/browser
concern — rAF timestamps — not a game rule, and if it migrated into the
"pure core" alongside `level`/`food`/etc., step 20's timing-invariant diff
review would have nothing to check against, since there'd be no
non-`GameState` place left where the two clocks could visibly diverge.

**Exit criteria:** `src/game-logic.ts` compiles and exports the above; the
disposition table exists in this step's write-up as a checklist (all 15
accounted for, no third option like "TBD"); `main.ts` unchanged; existing
tests (steps 7, 8, 10) still pass, since nothing consumes `game-logic.ts`
yet.

### Step 12. Adopt `GameState` as the single state holder in `main.ts`

Pure data move: every `let` step 11's table assigned to `GameState`
collapses into one holder, still mutated in place — `main.ts` gets one new
line, `let state: GameState = gameLogic.createInitialState();` (the
function itself is defined at step 15, alongside `cloneStartSnakes` and
`placeFood`, which it composes — not written yet at this point in the
plan, only referenced), and every reference to e.g. `snakes` becomes
`state.snakes`. No logic changes anywhere in this step.

**The failure mode this step exists to prevent: aliasing via reassignment,
not mutation.** `resetRound()` and `startGame()` don't mutate `snakes`,
`food`, `matchWins`, `directionQueues`, or `level` in place today — they
**reassign** them wholesale (`snakes = cloneStartSnakes()`, `food =
placeFood()`, `directionQueues = [[], []]`, `level = 1`, `matchWins = [0,
0]` inside `startGame`). Naively translating `x = y` to `state.x = y` is
correct — that's still a field assignment on the one shared holder, so
every other reader still sees the update. The bug this step is specifically
guarding against is translating it to `state = { ...state, x: y }` or
similar (rebinding the `state` variable itself, or a piece of it, to a new
object) — anywhere that happens, every other closure holding a reference
to the *old* `state` object keeps reading stale data silently, since
`draw()`, `updateHud()`, `endGame()`, `placeFood()`, and
`getActiveSnakes()` all close over the same module-level binding today and
must continue to.

**Concretely:** `createInitialState()` builds the object once;
`resetRound`/`startGame`/etc. are edited to write `state.snakes = ...`,
`state.food = ...`, and so on — never `state = ...` anywhere after that
first assignment.

**Exit criteria:**

- Step 8's characterization suite passes unmodified.
- A diff review (not just tests — this is a case where a passing test
  suite can't fully rule out the failure mode, since a rebind only breaks
  *other* closures' view of state, which the suite exercises through the
  same call sequence it always has) confirming: every changed line is a
  mechanical `x` → `state.x` substitution; `state` itself is assigned
  exactly once, at declaration; every function that mutates `GameState`
  fields does so via `state.<field> = ...`, never `state = { ...state,
  ... }` or `state = createInitialState()`.
- No module-level mutable `let` remains in `main.ts` except the ones step
  11's table marked "stays in `main.ts`" (`screenState`,
  `pausedScreenState`, `lastTick`) plus the two input-module-local ones
  step 11 also named but that this step doesn't touch —
  `touchStart`/`inputModeOverride` — both untouched until step 19 relocates
  them into `input.ts`. This step's scope is only the `GameState`-bound
  `let`s; the "not yet moved" ones aren't a gap in this step, they're
  explicitly out of scope for it.

### Step 13. `dom.ts` (a): move the template and node refs verbatim

**File:** `src/dom.ts`. This sub-step moves markup and node lookups only —
`main.ts` still owns every piece of mutation logic that currently touches
these nodes; it just reaches them through `dom.ts`'s exports instead of its
own module-level `const`s.

```ts
export type DomRefs = {
  shell: HTMLElement;
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  bottomScoreLabel: HTMLElement;
  topScoreLabel: HTMLElement;
  bottomScoreNode: HTMLElement;
  topScoreNode: HTMLElement;
  bottomLevelNode: HTMLElement;
  topLevelNode: HTMLElement;
  bottomBestNode: HTMLElement;
  topBestNode: HTMLElement;
  overlay: HTMLElement;
  overlayTitle: HTMLElement;
  overlayScore: HTMLElement;
  overlayPrimaryButtons: HTMLButtonElement[];
  overlayMenuButtons: HTMLButtonElement[];
  startButtons: HTMLButtonElement[];
  continueButton: HTMLButtonElement;
  menuButtons: HTMLButtonElement[];
  turnButtons: HTMLButtonElement[];
  iosInstallNote: HTMLElement;
  inputModeButtons: HTMLButtonElement[];
};

export function mount(): DomRefs {
  const root = document.querySelector<HTMLDivElement>("#app")!;
  root.innerHTML = `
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

  const canvas = root.querySelector<HTMLCanvasElement>("#board")!;

  return {
    shell: root.querySelector<HTMLElement>(".shell")!,
    canvas,
    context: canvas.getContext("2d")!,
    bottomScoreLabel: root.querySelector<HTMLElement>("#bottomScoreLabel")!,
    topScoreLabel: root.querySelector<HTMLElement>("#topScoreLabel")!,
    bottomScoreNode: root.querySelector<HTMLElement>("#bottomScore")!,
    topScoreNode: root.querySelector<HTMLElement>("#topScore")!,
    bottomLevelNode: root.querySelector<HTMLElement>("#bottomLevel")!,
    topLevelNode: root.querySelector<HTMLElement>("#topLevel")!,
    bottomBestNode: root.querySelector<HTMLElement>("#bottomBest")!,
    topBestNode: root.querySelector<HTMLElement>("#topBest")!,
    overlay: root.querySelector<HTMLElement>("#overlay")!,
    overlayTitle: root.querySelector<HTMLElement>("#overlayTitle")!,
    overlayScore: root.querySelector<HTMLElement>("#overlayScore")!,
    overlayPrimaryButtons: [...root.querySelectorAll<HTMLButtonElement>(".overlay-primary")],
    overlayMenuButtons: [...root.querySelectorAll<HTMLButtonElement>(".overlay-menu")],
    startButtons: [...root.querySelectorAll<HTMLButtonElement>(".start-button")],
    continueButton: root.querySelector<HTMLButtonElement>(".continue-button")!,
    menuButtons: [...root.querySelectorAll<HTMLButtonElement>(".menu-button")],
    turnButtons: [...root.querySelectorAll<HTMLButtonElement>(".turn-button")],
    iosInstallNote: root.querySelector<HTMLElement>(".ios-install-note")!,
    inputModeButtons: [...root.querySelectorAll<HTMLButtonElement>("[data-input-choice]")],
  };
}
```

The template string above is copied verbatim from `main.ts:64–137` (the
template literal's content; line 63 is the assignment and opening backtick,
not template content) —
**copy it exactly, do not retype it**; this step's entire risk profile is
about that string staying byte-identical.

**Indentation warning:** the code sample above is shown nested one level
deeper than `main.ts`'s original (inside `mount() { const root = ...;
root.innerHTML = \`...\`; }`), so as typeset in this document every line of
the template has 2 extra leading spaces versus the real file.
`innerHTML`-inserted whitespace between tags becomes real DOM text nodes,
which `outerHTML` serializes verbatim — so transcribing this markdown
block's indentation literally would make `.shell.outerHTML` **not**
byte-identical to the step-8 baseline, silently failing this step's
headline exit criterion in a way no screenshot would catch (block-level
whitespace differences don't render visibly). **Copy the template content
directly from `main.ts` in the actual repository, not by retyping this
markdown block** — the two extra leading spaces per line shown here are a
documentation-formatting artifact, not part of the real string.

**`main.ts` change, this sub-step only:** replace the `document.querySelector<...>()!`
block (today's ~20 module-level `const`s) with `const dom = mount();`
followed by `const { shell, canvas, context, bottomScoreLabel, ... } =
dom;` — destructuring into the same local names `main.ts` already uses, so
`main.ts` never calls `document.querySelector` itself even at this
intermediate stage; finding `#app` moves into `dom.ts`'s `mount()`, since it
owns DOM node refs including the mount point itself, and this keeps step
20's later "`document` appears zero times in `main.ts`" exit criterion true
from this step onward rather than needing a further change later. Otherwise
every other line in `main.ts` is untouched by this sub-step. All mutation
logic (`updateHud`, `endGame`, `draw`, event listeners) stays exactly where
it is today, just reading these destructured names as before.

**Exit criteria:** step 8's `.shell.outerHTML` snapshot (captured at the
initial `"start"` state) passes byte-for-byte; step 8's aria-label,
`role="group"`, button-count, and `.turn-button` `disabled` assertions all
pass unmodified — these catch this step's characteristic failure (a
mis-copied selector for a node only touched on a screen the baseline
shoot doesn't drive, e.g. `#topScoreLabel` or `.continue-button`, or an
init-order bug from splitting the `innerHTML` write from the lookups).
Screenshots are a secondary check here, not the primary one — the real
visual-risk step is next.

### Step 14. `dom.ts` (b): HUD, screen and overlay toggles behind an interface

**This is the visual-stability risk step, not step 13.** It takes over
writing the attributes `styles.css` keys ~25 selectors off — `data-mode`/
`data-screen`, `overlay`'s `hidden` class, `continueButton.hidden`,
`turnButtons[].disabled` — plus everything `applyInputMode()` and
`shouldShowIosInstallNote()`'s results currently write to the DOM.

```ts
import type { GameState, PlayerIndex, ScreenState } from "./game-logic";
import type { DomRefs } from "./dom"; // (same file; illustrative import path)

export function updateHud(
  dom: DomRefs,
  state: GameState,
  screenState: ScreenState,
  best: number,
): void {
  dom.shell.dataset.mode = state.twoPlayer ? "two" : "one";
  dom.shell.dataset.screen = screenState;
  dom.bottomScoreLabel.textContent = "Score";
  dom.topScoreLabel.textContent = state.twoPlayer ? "Score" : "P2";
  dom.bottomScoreNode.textContent = state.twoPlayer
    ? `${state.matchWins[0]}-${state.matchWins[1]}`
    : String(state.snakes[0].score);
  dom.topScoreNode.textContent = state.twoPlayer
    ? `${state.matchWins[1]}-${state.matchWins[0]}`
    : String(state.snakes[1].score);
  dom.bottomLevelNode.textContent = String(state.level);
  dom.topLevelNode.textContent = String(state.level);
  dom.bottomBestNode.textContent = String(best);
  dom.topBestNode.textContent = String(best);
  dom.continueButton.hidden = screenState !== "menu";
  dom.turnButtons.forEach((button) => {
    button.disabled = screenState !== "playing";
  });
}

export function setOverlayHidden(dom: DomRefs, hidden: boolean): void {
  dom.overlay.classList.toggle("hidden", hidden);
}

export function setOverlayForRoundEnd(
  dom: DomRefs,
  opts: {
    twoPlayer: boolean;
    winner: PlayerIndex | null;
    matchWins: [number, number];
    score: number;
    isHighScore: boolean;
  },
): void {
  if (opts.twoPlayer) {
    dom.overlayTitle.textContent =
      opts.winner === null ? "Draw!" : `${opts.winner === 0 ? "Red" : "Blue"} wins!`;
    dom.overlayScore.textContent = `Red: ${opts.matchWins[0]} - Blue: ${opts.matchWins[1]}`;
    dom.overlayPrimaryButtons.forEach((b) => { b.textContent = "Next round"; });
  } else {
    dom.overlayTitle.textContent = opts.isHighScore ? "High score!" : "Nice try!";
    dom.overlayScore.textContent = `Score: ${opts.score}`;
    dom.overlayPrimaryButtons.forEach((b) => { b.textContent = "Try again"; });
  }
  setOverlayHidden(dom, false);
}

export function setInputModeUI(dom: DomRefs, mode: "touch" | "keyboard"): void {
  document.documentElement.dataset.inputMode = mode;
  dom.inputModeButtons.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.inputChoice === mode));
  });
}

export function setIosInstallNoteVisible(dom: DomRefs, visible: boolean): void {
  dom.iosInstallNote.hidden = !visible;
}
```

`setOverlayForRoundEnd` takes `winner: PlayerIndex | null` and pre-computed
`isHighScore`/`score`, not raw `GameState` — the "Red"/"Blue" label mapping
is display-only text used in exactly one place, so it stays a local literal
here rather than a new `config.ts` entry (no duplication exists to justify
centralizing it; that would be ceremony beyond what this project's "hygiene,
not rigor" bar asks for).

**Who calls these, and with what — five functions, three of them touch
`GameState`, two don't.** `resetRound`/`startGame`/`startNextRound` (step
16, next) genuinely mutate `GameState`, so their DOM-facing tails are calls
into the functions above from wherever those three end up being invoked.
`showMenuScreen`/`continueGame`, on inspection, **mutate no `GameState`
field at all** — `screenState`, `pausedScreenState`, and `lastTick` are all
shell-local per step 11's disposition table, so these two functions stay
entirely in `main.ts` (toggling those locals) plus calls into `dom.ts`
above; they get **no** corresponding `game-logic.ts` function, correcting
this plan's earlier assumption that all five functions would split into a
core half and a DOM half. This step only lands the `dom.ts` side of all
five; whichever of `main.ts`'s versions of these five functions still
exist after this step keep calling the same logic they do today, just
routed through the functions above instead of touching `document`
directly. `startGame`/`startNextRound`/`resetRound` themselves don't move
to `game-logic.ts` until step 16 — this step only changes what they call
for their DOM effects.

**`documentElement.dataset.inputMode` and `aria-pressed`, together.**
`applyInputMode()` makes two DOM writes today; `setInputModeUI` above
makes both from one call so neither can be updated without the other.
`input.ts` (step 19) computes the mode and calls `setInputModeUI` — it
performs no DOM write of its own. Same pattern for
`setIosInstallNoteVisible`: `input.ts` computes
`shouldShowIosInstallNote()`'s result and calls this setter; the direct
`iosInstallNote.hidden = ...` write in `main.ts`'s init sequence is
removed.

**Exit criteria:** step 8's full characterization suite passes unmodified
(this is the step most likely to break the accessibility and HUD-call-site
assertions, since it's rewriting exactly what they check). **Screenshot
gate covers this step and step 13 together** — re-shoot the full step-3
baseline set, expect zero diff. Given steps 9–12 touch neither DOM nor CSS,
any diff found here is attributable to 13 or 14, not something earlier.

**Commit checkpoints**, since step 0 names this as one of the three largest
steps needing worktree-sized chunks: (1) `updateHud` and the
`data-mode`/`data-screen`/`turnButtons[].disabled` writes; (2)
`setOverlayHidden`/`setOverlayForRoundEnd` and the overlay text/label
composition; (3) `setInputModeUI`/`setIosInstallNoteVisible` and wiring the
template's branding literals to `config.ts`. Each is independently
reviewable against a specific slice of `styles.css`'s selectors; the
screenshot gate above runs once, after all three land.

### Step 15. `game-logic.ts` (b): pure helpers over `GameState`

```ts
export function wrap(cell: Cell): Cell {
  return {
    x: (cell.x + GRID_SIZE) % GRID_SIZE,
    y: (cell.y + GRID_SIZE) % GRID_SIZE,
  };
}

export function getActiveSnakes(state: GameState): SnakeState[] {
  return state.twoPlayer ? state.snakes : [state.snakes[0]];
}

export function totalScore(state: GameState): number {
  return getActiveSnakes(state).reduce((sum, snake) => sum + snake.score, 0);
}

export function currentLevel(state: GameState): number {
  return Math.floor(totalScore(state) / POINTS_PER_LEVEL) + 1;
}

export function currentStepMs(state: GameState): number {
  return Math.max(MINIMUM_STEP_MS, BASE_STEP_MS - (state.level - 1) * SPEEDUP_PER_LEVEL_MS);
}

export function roundWinner(state: GameState): PlayerIndex | null {
  if (state.snakes[0].alive === state.snakes[1].alive) return null;
  return state.snakes[0].alive ? 0 : 1;
}

export function cloneStartSnakes(): [SnakeState, SnakeState] {
  return startSnakes.map((snake) => ({
    body: snake.body.map((cell) => ({ ...cell })),
    direction: snake.direction,
    score: 0,
    alive: true,
  })) as [SnakeState, SnakeState];
}

export function placeFood(state: GameState, random: () => number = Math.random): Cell {
  let candidate: Cell;
  do {
    candidate = {
      x: Math.floor(random() * GRID_SIZE),
      y: Math.floor(random() * GRID_SIZE),
    };
  } while (
    getActiveSnakes(state).some((snake) =>
      snake.body.some((cell) => cell.x === candidate.x && cell.y === candidate.y),
    )
  );
  return candidate;
}

export function createInitialState(): GameState {
  const snakes = cloneStartSnakes();
  const state: GameState = {
    snakes,
    food: { x: 0, y: 0 }, // placeholder — replaced below, once placeFood has a state to check against
    level: 1,
    twoPlayer: false,
    matchWins: [0, 0],
    gameOver: false,
    hasStartedRound: false,
    bestAtRoundStart: 0,
    directionQueues: [[], []],
  };
  state.food = placeFood(state);
  return state;
}

const turnTable: Record<Direction, { left: Direction; right: Direction }> = {
  up: { left: "left", right: "right" },
  right: { left: "up", right: "down" },
  down: { left: "right", right: "left" },
  left: { left: "down", right: "up" },
};

export function queueDirection(state: GameState, player: PlayerIndex, candidate: Direction): void {
  const snake = state.snakes[player];
  if (!snake) return; // dead code today (PlayerIndex is 0|1, snakes is a fixed tuple) — kept for fidelity with the monolith's version
  const queue = state.directionQueues[player];
  const lastDirection = queue[queue.length - 1] ?? snake.direction;
  if (candidate === opposite[lastDirection] || candidate === lastDirection) return;
  if (queue.length >= 4) return; // step 7's bound
  queue.push(candidate);
}

export function turn(state: GameState, player: PlayerIndex, side: TurnSide): void {
  const snake = state.snakes[player];
  const queue = state.directionQueues[player];
  const baseDirection = queue[queue.length - 1] ?? snake.direction;
  queueDirection(state, player, turnTable[baseDirection][side]);
}
```

`getActiveSnakes` is named and owned here explicitly, not left as an
assumption inside each caller: `tick()` (step 16) and `placeFood` above
both need it in the core, and `computeDrawCommands` (step 18) needs the
identical selection logic on the render side — a single owner means both
call sites share one definition instead of two independently-maintained
copies of `twoPlayer ? snakes : [snakes[0]]`. `cloneStartSnakes` is
included here too — it consumes `startSnakes` (moved into this file at
step 11 as a supporting constant) and is what step 16's `resetRound`
needs; naming it explicitly here means step 16 doesn't reference a
function this plan never defined. `createInitialState` is also defined
here, for the same reason: step 12 introduces `main.ts`'s
`let state: GameState = createInitialState();` line before this file's
functions exist yet to name where it comes from — it belongs here,
exported from `game-logic.ts` alongside `cloneStartSnakes` and
`placeFood`, which it composes (build the starting snakes, assemble a
provisional state, then call `placeFood` against that state to get food's
initial position — mirroring today's own init order, `snakes` then
`food`). Step 20's `gameLogic.createInitialState()` call resolves to this
export.

`queueDirection`/`turn`/`placeFood` mutate `state` in place (push onto
`state.directionQueues[player]`, no return value) — consistent with the
architecture's actual choice (Alternatives §2: single mutable state, not
immutable data structures throughout). `tick` is the one function in this
file that returns a result describing what happened rather than only
mutating — that distinction is what step 16 means by "pure state → state,"
not a requirement that every function here avoid mutation.

**Exit criterion: step 8's suite green**, same as every other step in this
spine. This step is the one most likely to introduce a subtle
reimplementation bug (an off-by-one in `wrap`, a flipped `turnTable`
entry) that a same-author unit test can miss, since it would be checked
against the same mistaken mental model that produced the bug — the
characterization suite, written independently at step 8 against the
original monolith, is what actually catches that. Unit tests per function
above in `tests/game-logic-helpers.test.ts`, plus explicit 1P/2P cases for
`getActiveSnakes` and `totalScore`, and a direct (non-harness-driven) unit
version of the queue-depth-cap cases (`queueDirection` retains 3 rapid
distinct turns, caps at 4, silently ignores a 5th) — a stronger, lower-level
check than `tests/game-fixes.test.ts`'s harness-driven original, which
keeps passing unmodified through the harness the same way step 8's suite
does, and is ported alongside it at step 21.

### Step 16. `game-logic.ts` (c): `tick`, and the three functions that actually mutate `GameState`

**What "pure state → state" means here, concretely.** `GameState` stays a
plain mutable object (step 12's decision) — this step doesn't rewrite the
codebase into immutable data structures, which would be disproportionate
to this project's bar and would contradict Alternatives §2's already-made
choice. What changes is `tick`'s *contract*: today, callers infer what
happened (did the round end? was food eaten?) by separately re-reading
`gameOver`, comparing scores, or calling `roundWinner()` again after the
fact. The new `tick` still mutates `state` in place, but **returns an
explicit description of what happened**, so callers stop needing to
re-derive it:

```ts
export type TickEvents = {
  ateFood: boolean;
  roundEnded: { winner: PlayerIndex | null } | null;
};

export function tick(state: GameState): TickEvents {
  const activeSnakes = getActiveSnakes(state);
  const planned = activeSnakes.map((snake, player) => {
    snake.direction = state.directionQueues[player].shift() ?? snake.direction;
    const vector = directionVectors[snake.direction];
    const head = snake.body[0];
    const nextHead = wrap({ x: head.x + vector.x, y: head.y + vector.y });
    return {
      player: player as PlayerIndex,
      snake,
      nextHead,
      willEat: nextHead.x === state.food.x && nextHead.y === state.food.y,
    };
  });

  const deadPlayers = new Set<PlayerIndex>();
  planned.forEach((plan, index) => {
    if (deadPlayers.has(plan.player)) return;
    planned.forEach((otherPlan, otherIndex) => {
      if (index !== otherIndex && plan.nextHead.x === otherPlan.nextHead.x && plan.nextHead.y === otherPlan.nextHead.y) {
        deadPlayers.add(plan.player);
        deadPlayers.add(otherPlan.player);
      }
    });
    activeSnakes.forEach((otherSnake, otherPlayer) => {
      const body = otherSnake.body;
      const collisionBody = otherPlayer === plan.player && !plan.willEat ? body.slice(0, -1) : body;
      if (collisionBody.some((cell) => cell.x === plan.nextHead.x && cell.y === plan.nextHead.y)) {
        deadPlayers.add(plan.player);
      }
    });
  });

  if (deadPlayers.size > 0) {
    deadPlayers.forEach((player) => { state.snakes[player].alive = false; });
    state.gameOver = true;
    const winner = state.twoPlayer ? roundWinner(state) : null;
    if (state.twoPlayer && winner !== null) state.matchWins[winner] += 1;
    return { ateFood: false, roundEnded: { winner } };
  }

  let ateFood = false;
  planned.forEach((plan) => {
    plan.snake.body.unshift(plan.nextHead);
    if (plan.willEat) {
      plan.snake.score += POINTS_PER_FOOD;
      ateFood = true;
    } else {
      plan.snake.body.pop();
    }
  });

  if (ateFood) {
    state.level = currentLevel(state);
    state.food = placeFood(state);
  }

  return { ateFood, roundEnded: null };
}
```

Body content is otherwise unchanged from today's `tick()` — only the
signature, the removal of the direct `localStorage`/DOM/`updateHud()`
calls it used to make, and the explicit return value are new.
`setBestIfHigher` no longer lives inside `tick`: the caller (`main.ts`,
interim, until step 20) checks `events.ateFood` and calls
`storage.setBestIfHigher(state.snakes[0].score)` itself when appropriate
(only in single-player mode, per step 7's fix — `!state.twoPlayer &&
events.ateFood`).

**The winner/`matchWins` computation is gated on `state.twoPlayer`,
matching today's `endGame()` exactly.** Today's `roundWinner()`/`matchWins`
increment only happen inside `endGame()`'s `if (twoPlayer)` branch — in
single-player mode, `getActiveSnakes()` only ever contains `snakes[0]`, so
on death only `snakes[0].alive` is ever set to `false`, leaving
`snakes[1].alive` permanently `true` (its `cloneStartSnakes()` default).
Calling `roundWinner(state)` unconditionally would therefore evaluate
`snakes[0].alive (false) === snakes[1].alive (true)` → not equal → return
`1`, silently incrementing `state.matchWins[1]` on **every single-player
game over** — invisible in the 1P HUD (which shows `snakes[0].score`, not
`matchWins`) and never reset between "Try again" rounds (only `startGame`
resets `matchWins`), so it would quietly accumulate across a session. The
`state.twoPlayer ? roundWinner(state) : null` guard above exists
specifically to prevent this.

**`resetRound`, `startNextRound`, `startGame` — the three functions that
genuinely mutate `GameState`** (the other two of the original five,
`showMenuScreen`/`continueGame`, were established in step 14 to have no
`GameState` involvement at all and get no function here):

```ts
export function resetRound(state: GameState, best: number): void {
  state.snakes = cloneStartSnakes();
  state.directionQueues = [[], []];
  state.level = 1;
  state.gameOver = false;
  state.food = placeFood(state);
  state.bestAtRoundStart = best;
}

export function startNextRound(state: GameState, best: number): void {
  resetRound(state, best);
  state.hasStartedRound = true;
}

export function startGame(state: GameState, twoPlayer: boolean, best: number): void {
  state.twoPlayer = twoPlayer;
  state.matchWins = [0, 0];
  startNextRound(state, best);
}
```

`startGame` calling `startNextRound` (rather than duplicating
`resetRound(...)` + `state.hasStartedRound = true` a second time) is a
small, safe deduplication of logic that's independently copy-pasted in
today's `main.ts` — not a behavior change, and not scope creep, since the
two call sites already did identical things.

`best` is passed in as a parameter, not read from inside `game-logic.ts`
— this file stays free of any `storage.ts`/DOM dependency. `main.ts`
(interim, until step 20 finalizes the orchestrator) calls
`storage.getBest()` immediately before calling any of the three functions
above and passes the result through.

**What's left in `main.ts` after this step for these five call sites:**
`lastTick = 0` (only `resetRound`'s and `continueGame`'s callers need
this — stays a plain local assignment, never moves, per step 11), the
`screenState` transition itself, and the corresponding calls into step
14's `dom.ts` functions (`setOverlayHidden`, `setOverlayForRoundEnd`,
`updateHud`). None of this is new logic — it's today's `main.ts` code with
the `GameState`-mutating lines and DOM-touching lines replaced by calls
into `game-logic.ts` and `dom.ts` respectively. `endGame()` as a
standalone named function disappears entirely: its five original
responsibilities are now, respectively, inside `tick()` (setting
`gameOver`, computing the winner, updating `matchWins`), inside `dom.ts`
(`setOverlayForRoundEnd`, called by `main.ts` when `tick`'s
`roundEnded` is non-null), and inline in `main.ts`'s tick-scheduling code
(setting `screenState = "gameOver"`).

**Commit policy.** This is the one step allowed mid-flight red commits per
step 0 — moving `tick` and the three state-mutating functions together is
large enough that a strictly-green-every-commit constraint would force
either one enormous commit or artificial intermediate states that don't
actually compile. Suggested checkpoints, each its own commit: (1) `tick`
moved and wired, characterization suite run manually even if red; (2)
`resetRound`/`startNextRound`/`startGame` moved and wired; (3) `main.ts`'s
remaining call sites updated, `endGame` deleted, suite green again — this
final commit is the one that has to pass step 0's definition of done.

**Full unit matrix** (`tests/game-logic-tick.test.ts`): straight movement,
wrap-around at each edge, self-collision, other-snake-body collision,
head-on collision (both players die, one score edge case for `roundWinner`
returning `null`), food eaten (score, `ateFood`, level-up when crossing a
`POINTS_PER_LEVEL` threshold, new food placed), shared two-player speed
(both snakes' effective step interval driven by combined score, not
per-player), **a single-player game over leaves `state.matchWins` at
`[0, 0]`** (the regression test for the gating above — this is the one
case in the whole matrix that would pass silently wrong without it), and
the three state-mutating functions' field-by-field
effects. Guarded by step 8's suite passing before this step starts and
step 17's human playtest after it ends.

**Exit criteria:** the full unit matrix above passes, including the
`matchWins`-safety case; step 8's characterization suite passes against
this step's final commit; `npm run lint`/`typecheck`/`build` green on this
step's final commit, per step 0.

### Step 17. Checkpoint: preview publish and human playtest (non-blocking)

The core is now pure-by-contract and both required fixes are live, but the
shell (`dom.ts`, `input.ts`, `render.ts`, `main.ts`) is still today's
monolith calling into the new `game-logic.ts`/`storage.ts` modules. Timing
feel and turn responsiveness are invisible to both jsdom tests and still
screenshots, and steps 12 through 16 reworked exactly that code path
(`GameState` adoption, `tick`'s rewrite). This is the first point where
that's worth a human, not another automated check.

**Publish** via step 2's pipeline (`--base=/_preview/snake/`, same
shared-origin caveat — this preview visit also writes real
`localStorage` values, same as every other use of this pipeline).

**Human checklist** (a few minutes, phone and desktop):

- Play a 1P round to at least level 3; confirm the speed ramp is still
  perceptible and matches memory of the pre-refactor game (not formally
  measurable — a "does this feel right" check).
- Play a 2P round; confirm both snakes still move at the same, shared
  speed.
- Mash alternating perpendicular turns (e.g. up/left/up/left) for about
  five seconds; confirm the snake does not keep turning on its own for a
  noticeable stretch after input stops (step 7's 4-turn bound holds).
- Confirm turning still feels immediate, not laggy.

**Explicitly non-blocking.** Work continues to step 18 while this is
pending — there's no reason to stall the shell work waiting on a human
five-minute check. If the human finds something, it routes to whichever
step actually owns the affected code (most likely 16, if it's a `tick`
timing issue, or 7, if it's the turn-bound feel) rather than being
silently absorbed here. This same publish-and-playtest pipeline (step 2)
remains available ad hoc at any later step too, not only here — nothing
about it is specific to this checkpoint.

**Exit criteria:** published preview passes step 2's `--smoke` check;
playtest checklist run once; any finding logged (per step 0's abandonment
log) with the step it routes to.

### Step 18. `render.ts`: draw-command view model and executor

**File:** `src/render.ts`. Split into a pure part (`computeDrawCommands`)
and a thin, deliberately-untested executor (`paint`), per the Design
Overview.

```ts
import { GRID_SIZE, getActiveSnakes } from "./game-logic";
import type { Cell, GameState } from "./game-logic";
import {
  PLAYER_PAINT, FOOD_COLOR, FOOD_GLOW,
  BOARD_GRADIENT_FROM, BOARD_GRADIENT_TO, GRID_LINE_COLOR,
} from "./config";

export type DrawCommand = { cell: Cell; fill: string; glow: string };

export function computeDrawCommands(state: GameState): DrawCommand[] {
  if (!state.hasStartedRound) return [];

  const commands: DrawCommand[] = [
    { cell: state.food, fill: FOOD_COLOR, glow: FOOD_GLOW },
  ];

  getActiveSnakes(state).forEach((snake, player) => {
    const paint = PLAYER_PAINT[player];
    snake.body.forEach((cell, index) => {
      commands.push({
        cell,
        fill: index === 0 ? paint.head : paint.body,
        glow: index === 0 ? paint.headGlow : paint.glow,
      });
    });
  });

  return commands;
}

// Takes one canvasSize, not separate width/height — the board is square
// today (<canvas width="630" height="630"> in the template, kept
// verbatim per step 13) and always has been; this isn't a general-purpose
// rectangular-canvas API, it matches the one shape this app actually has.
export function paint(ctx: CanvasRenderingContext2D, canvasSize: number, commands: DrawCommand[]): void {
  const cellSize = canvasSize / GRID_SIZE;
  ctx.clearRect(0, 0, canvasSize, canvasSize);

  const gradient = ctx.createLinearGradient(0, 0, canvasSize, canvasSize);
  gradient.addColorStop(0, BOARD_GRADIENT_FROM);
  gradient.addColorStop(1, BOARD_GRADIENT_TO);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvasSize, canvasSize);

  ctx.strokeStyle = GRID_LINE_COLOR;
  ctx.lineWidth = 1;
  for (let index = 1; index < GRID_SIZE; index += 1) {
    const offset = index * cellSize;
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset, canvasSize);
    ctx.moveTo(0, offset);
    ctx.lineTo(canvasSize, offset);
    ctx.stroke();
  }

  commands.forEach(({ cell, fill, glow }) => drawCell(ctx, cell, cellSize, fill, glow));
}

function drawCell(ctx: CanvasRenderingContext2D, cell: Cell, size: number, fill: string, glow: string): void {
  const padding = Math.max(4, size * 0.12);
  const x = cell.x * size + padding;
  const y = cell.y * size + padding;
  const length = size - padding * 2;
  const radius = Math.max(6, length * 0.25);

  ctx.shadowColor = glow;
  ctx.shadowBlur = 12;
  ctx.fillStyle = fill;
  roundedRect(ctx, x, y, length, length, radius);
  ctx.fill();
  ctx.shadowBlur = 0;
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number): void {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}
```

Every line here is copied over from today's `draw()`/`drawCell()`/
`roundedRect()`, just split at the pure/executor boundary and reading
colors from `config.ts` instead of inline literals. The background
gradient and grid lines are drawn unconditionally by `paint()` regardless
of `commands`' contents — matching today's behavior exactly, where the
board background always renders and only the `!hasStartedRound` early
return skips food/snakes.

`getActiveSnakes(state).forEach((snake, player) => ...)`: the `forEach`
index is a real player index (0 or 1) in both modes, because
`getActiveSnakes` never reorders — in 1P it returns `[state.snakes[0]]`
(index 0 stays player 0), in 2P it returns both in original order — so
`PLAYER_PAINT[player]` always looks up the correct player's palette. This
is the exact class of bug — 2P mode accidentally reading `PLAYER_PAINT[0]`
for player two's snake, say — that a unit test on `computeDrawCommands`
catches and a screenshot easily could miss if nobody happens to look
closely at which snake is which color.

**Tests** (`tests/render.test.ts`):

- Empty `GameState` (`hasStartedRound: false`) → `computeDrawCommands`
  returns `[]`.
- 1P: commands include exactly one food entry plus one entry per body
  segment of `state.snakes[0]`, none for `state.snakes[1]`.
- 2P: commands include entries for both snakes.
- Head segment (index 0) uses `paint.head`/`paint.headGlow`; body segments
  use `paint.body`/`paint.glow` — for **both** players, not just player
  one (this is the case a copy-paste bug most plausibly gets wrong).
- Food entry always present when `hasStartedRound`, using `FOOD_COLOR`/
  `FOOD_GLOW`.

**Exit criteria:** tests above pass; screenshot re-check covers
playing-1P, playing-2P, and gameOver — not start or menu, where the canvas
is `display: none` — including gameOver deliberately, since the overlay
scrim (`rgba(9,12,17,0.72)` with a 4px blur) is translucent, so the canvas
is still visible and could still show a regression underneath it.

### Step 19. `input.ts`: keyboard, pointer, and environment input

**File:** `src/input.ts`. One step, not two — the current single `keydown`
listener relies on early-return sequencing (the start/menu-screen branch
returns before arrow/WASD handling is reached), so it stays one listener
here, not two independently-registered ones that could both fire per
keydown.

**Resolving the "does input get a state getter" question**, per step 11's
disposition table (`screenState` stays `main.ts`-local) and step 0's
register: `input.ts` receives read-only accessors for the two pieces of
state its branching logic needs, rather than tracking any state itself.

```ts
import type { Direction, PlayerIndex, ScreenState, TurnSide } from "./game-logic";
import type { DomRefs } from "./dom";
import { setInputModeUI, setIosInstallNoteVisible } from "./dom";
import { getInputModeOverride, setInputModeOverride } from "./storage";

export type InputCallbacks = {
  getScreenState: () => ScreenState;
  isTwoPlayer: () => boolean;
  queueDirection: (player: PlayerIndex, direction: Direction) => void;
  turn: (player: PlayerIndex, side: TurnSide) => void;
  startGame: (twoPlayer: boolean) => void;
  startNextRound: () => void;
  showMenuScreen: () => void;
  continueGame: () => void;
};

export function wireInput(dom: DomRefs, callbacks: InputCallbacks): void {
  const keyboardInputQuery = window.matchMedia("(hover: hover) and (pointer: fine)");
  let inputModeOverride = getInputModeOverride();

  function applyInputMode() {
    const mode = inputModeOverride ?? (keyboardInputQuery.matches ? "keyboard" : "touch");
    setInputModeUI(dom, mode);
  }

  applyInputMode();
  setIosInstallNoteVisible(dom, shouldShowIosInstallNote());
  keyboardInputQuery.addEventListener("change", applyInputMode);

  dom.inputModeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      inputModeOverride = button.dataset.inputChoice as "touch" | "keyboard";
      setInputModeOverride(inputModeOverride);
      applyInputMode();
    });
  });

  const playerOneKeys: Record<string, Direction> = {
    ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
  };
  const playerTwoKeys: Record<string, Direction> = {
    w: "up", W: "up", s: "down", S: "down", a: "left", A: "left", d: "right", D: "right",
  };

  window.addEventListener("keydown", (event) => {
    const screenState = callbacks.getScreenState();

    if (event.key === "Escape" && (screenState === "playing" || screenState === "gameOver")) {
      event.preventDefault();
      callbacks.showMenuScreen();
      return;
    }

    if (screenState === "start" || screenState === "menu") {
      if (screenState === "menu" && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        callbacks.continueGame();
        return;
      }
      if (event.key === "1") {
        event.preventDefault();
        callbacks.startGame(false);
      } else if (event.key === "2") {
        event.preventDefault();
        callbacks.startGame(true);
      }
      return;
    }

    if (event.key === " ") {
      event.preventDefault();
      if (screenState === "gameOver") callbacks.startNextRound();
      return;
    }
    if (event.key === "Enter" && screenState === "gameOver") {
      callbacks.startNextRound();
      return;
    }

    const playerOneDirection = playerOneKeys[event.key];
    if (playerOneDirection) {
      event.preventDefault();
      callbacks.queueDirection(0, playerOneDirection);
      return;
    }
    const playerTwoDirection = playerTwoKeys[event.key];
    if (playerTwoDirection) {
      event.preventDefault();
      callbacks.queueDirection(callbacks.isTwoPlayer() ? 1 : 0, playerTwoDirection);
    }
  });

  let touchStart: { x: number; y: number } | null = null;
  dom.canvas.addEventListener("pointerdown", (event) => {
    touchStart = { x: event.clientX, y: event.clientY };
  });
  dom.canvas.addEventListener("pointerup", (event) => {
    if (!touchStart) return;
    const dx = event.clientX - touchStart.x;
    const dy = event.clientY - touchStart.y;
    touchStart = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      callbacks.queueDirection(0, dx > 0 ? "right" : "left");
    } else {
      callbacks.queueDirection(0, dy > 0 ? "down" : "up");
    }
  });

  dom.startButtons.forEach((button) => {
    button.addEventListener("click", () => {
      if (!button.dataset.startMode) return;
      callbacks.startGame(button.dataset.startMode === "two");
    });
  });
  dom.continueButton.addEventListener("click", callbacks.continueGame);
  dom.menuButtons.forEach((button) => button.addEventListener("click", callbacks.showMenuScreen));
  dom.turnButtons.forEach((button) => {
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      const player = Number(button.dataset.player) as PlayerIndex;
      const side = button.dataset.turn as TurnSide;
      if (callbacks.getScreenState() !== "playing" || (!callbacks.isTwoPlayer() && player === 1)) return;
      callbacks.turn(player, side);
    });
  });
  dom.overlayPrimaryButtons.forEach((button) => button.addEventListener("click", callbacks.startNextRound));
  dom.overlayMenuButtons.forEach((button) => button.addEventListener("click", callbacks.showMenuScreen));
}

function shouldShowIosInstallNote(): boolean {
  const platform = navigator.platform || "";
  const userAgent = navigator.userAgent || "";
  const isIos = /iPad|iPhone|iPod/.test(userAgent) || (platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  return isIos && !isStandalone;
}
```

Every branch above is copied from today's `main.ts` unchanged apart from
replacing direct state reads/writes with the callback calls — this is a
relocation, not a redesign, aside from the one deliberate design decision
(callbacks over direct state access) step 11 already settled.

**`stripModeQuery()` — the open decision.** Not included above. It strips
a `?players=` query parameter that nothing in the app currently reads —
effectively dead code today. This design recommends **deleting** it rather
than relocating it (nothing would call it from anywhere in the new
structure), but this was explicitly left open in step 0's decisions
register for the human to confirm, not decided unilaterally here. If the
human instead wants it kept, it belongs in `wireInput`'s setup block,
called once, alongside `applyInputMode()`'s initial call. If deleted, add
it to step 23's opportunistic-fix list as a recorded removal, not a silent
one.

**Tests** (`tests/input-wiring.test.ts`, using the step-6 harness's `reload()`
and simulated `dispatchEvent` calls): each keydown branch above, driven
with a fake `InputCallbacks` object asserting the right callback fired with
the right arguments (this avoids re-testing `game-logic.ts`'s behavior —
that's already covered at steps 7/15/16; this file only tests that the
right input produces the right *call*); the turn-button guard (disabled
outside `"playing"`, no-op for player two in 1P); the swipe-distance
threshold (23px doesn't turn, 24px does, matching today's `< 24` check);
the input-mode toggle updating `localStorage` and calling `setInputModeUI`.

**Exit criteria:** tests above pass; step 8's suite (ported incrementally
as modules land — see step 21) still passes for whatever it exercises via
simulated key/pointer events.

### Step 20. `main.ts`: reduce to orchestrator

**File:** `src/main.ts`. What's left after every other module has an
owner: initial state, the rAF loop, tick scheduling, and the small amount
of glue code — screen transitions, the round-end handler — that dispatches
between `game-logic.ts`, `storage.ts`, `dom.ts`, and `input.ts`.

```ts
import "./styles.css";
import * as dom from "./dom";
import * as gameLogic from "./game-logic";
import * as render from "./render";
import * as storage from "./storage";
import { wireInput } from "./input";
import type { PlayerIndex, ScreenState } from "./game-logic";

const domRefs = dom.mount();
const state = gameLogic.createInitialState();

let screenState: ScreenState = "start";
let pausedScreenState: "playing" | "gameOver" = "playing";
let lastTick = 0;
let best = storage.getBest();

function refreshHud() {
  dom.updateHud(domRefs, state, screenState, best);
}

function startGame(twoPlayer: boolean) {
  gameLogic.startGame(state, twoPlayer, best);
  lastTick = 0;
  screenState = "playing";
  dom.setOverlayHidden(domRefs, true);
  refreshHud();
}

function startNextRound() {
  gameLogic.startNextRound(state, best);
  lastTick = 0;
  screenState = "playing";
  dom.setOverlayHidden(domRefs, true);
  refreshHud();
}

function showMenuScreen() {
  if (screenState !== "playing" && screenState !== "gameOver") return;
  pausedScreenState = screenState;
  screenState = "menu";
  dom.setOverlayHidden(domRefs, true);
  refreshHud();
}

function continueGame() {
  if (screenState !== "menu") return;
  screenState = pausedScreenState;
  lastTick = 0;
  dom.setOverlayHidden(domRefs, screenState !== "gameOver");
  refreshHud();
}

function handleRoundEnd(winner: PlayerIndex | null) {
  screenState = "gameOver";
  dom.setOverlayForRoundEnd(domRefs, {
    twoPlayer: state.twoPlayer,
    winner,
    matchWins: state.matchWins,
    score: state.snakes[0].score,
    isHighScore: state.snakes[0].score > state.bestAtRoundStart,
  });
  refreshHud();
}

function tick() {
  const events = gameLogic.tick(state);
  if (events.ateFood && !state.twoPlayer) {
    best = storage.setBestIfHigher(state.snakes[0].score);
  }
  if (events.roundEnded) {
    handleRoundEnd(events.roundEnded.winner);
    return;
  }
  refreshHud();
}

function loop(time: number) {
  if (screenState === "playing" && !state.gameOver && time - lastTick >= gameLogic.currentStepMs(state)) {
    tick();
    lastTick = time;
  }
  render.paint(domRefs.context, domRefs.canvas.width, render.computeDrawCommands(state));
  requestAnimationFrame(loop);
}

wireInput(domRefs, {
  getScreenState: () => screenState,
  isTwoPlayer: () => state.twoPlayer,
  queueDirection: (player, direction) => gameLogic.queueDirection(state, player, direction),
  turn: (player, side) => gameLogic.turn(state, player, side),
  startGame,
  startNextRound,
  showMenuScreen,
  continueGame,
});

refreshHud();
render.paint(domRefs.context, domRefs.canvas.width, render.computeDrawCommands(state));
requestAnimationFrame(loop);
```

**`best` is cached in a local `let`, read from storage exactly once at
init** — matching today's monolith, which reads `localStorage` once at
startup into a module-level `best` variable and never re-reads it except
on write. Without this, `refreshHud()` — called from `tick()` on every
single game tick, every 58–116ms during active play — would call
`storage.getBest()` (a synchronous `localStorage.getItem`) on every one of
those calls, a real, avoidable behavioral divergence from today's
performance characteristics that a naive "just call `storage.getBest()`
wherever the value is needed" translation would introduce. `best`'s only
writer is `tick()`'s `storage.setBestIfHigher(...)` call, whose return
value updates the local variable directly — this is exactly the return
value's purpose per step 10 ("the caller doesn't need a separate
`getBest()` call immediately after"), now honored literally rather than
undermined by `refreshHud()` calling `getBest()` right after anyway.

**Why `handleRoundEnd` and `tick` live in `main.ts`, not `game-logic.ts` or
`dom.ts`.** They're the dispatch glue itself — reacting to `tick`'s
returned events by calling into `storage.ts`/`dom.ts` and toggling the
shell-local `screenState` — which is exactly what an orchestrator is for.
Nothing in either function contains a game rule or a DOM write of its own;
every actual decision or mutation is delegated.

**`document` appears zero times in this file** — the one remaining
reference (`document.querySelector("#app")`) moved into `dom.ts`'s
`mount()` at step 13, specifically so this criterion would already hold by
the time this step is reached rather than needing a further change here.

**Timing invariants — preserved on purpose, verify by diff review, not by
running anything.** `loop()` has three behaviors the Design Overview's
prose doesn't spell out, and nothing automated (unit tests, the
DOM-behavior suite) exercises `loop()`'s frame-timing math, so this is a
direct code-review checklist against the snippet above, not a test to run:

1. `lastTick = time`, not `lastTick += currentStepMs()`. The real
   effective step interval is frame-quantized — at a 60Hz display, a 116ms
   step becomes roughly 133ms (the first frame ≥133ms after the previous
   tick), and the level-driven speedup ramp quantizes the same way. Using
   an accumulator here would remove that quantization and make the whole
   game measurably faster than it is today.
2. `startGame`/`startNextRound`/`continueGame` set `lastTick = 0`. Since
   `time` (the rAF timestamp) is always a large positive number, `time - 0
   >= currentStepMs()` is true on the very next frame — this is what makes
   the game tick immediately on resume/round-start rather than waiting a
   full step interval first. Setting `lastTick = performance.now()`
   instead would remove that immediate-tick behavior; don't.
3. `currentStepMs(state)` is called fresh every frame inside `loop()`,
   reading the current (mutable) `state.level` — not cached at the top of
   the file or memoized. Speed changes must take effect the frame after a
   level-up, not a tick later.

**Falsifiable exit criteria** (beyond the timing-invariant diff review
above): `main.ts` imports only `dom.ts`, `game-logic.ts`, `render.ts`,
`storage.ts`, `input.ts`, and `./styles.css` — no direct `localStorage`,
`document`, or canvas-context calls anywhere in the file; every entry in
the Design Overview's module ownership table has a concrete home
somewhere in the six modules (cross-check against that table directly,
line by line); step 8's characterization suite (or whatever fraction of it
hasn't yet been ported per step 21) still passes.

### Step 21. Behavior test suite on the new seams; retire the transitional tests

The refactor's entire premise is zero observable behavior change, which
means most of step 8's suite doesn't need new assertions written against
the decomposed app — it needs to be **moved** and confirmed still green,
because the DOM/event-level behavior it checks is supposed to be identical.
Step 6's harness (`reload()`, `advanceTicks`, the listener-teardown
wrapper, the `Math.random` steering) doesn't change either: it always
imported `../../src/main.ts` and drove the app through the DOM, and
`main.ts` is still the entry point — now a thin orchestrator instead of a
monolith, but the harness never depended on which.

**Mechanical move:** `git mv tests/characterization/ tests/behavior/`.
Run the full suite against the now-decomposed app. This *is* the port —
there's no separate "new" suite coexisting with an "old" one to delete
later; the six files (`screens.test.ts`, `hud.test.ts`, `overlay.test.ts`,
`input.test.ts`, `a11y.test.ts`, `snapshot.test.ts`) become the permanent
behavior suite in place.

**Expected outcome: all six pass unchanged.** If any fails, that's a real
regression introduced somewhere in steps 9–20 — the file and assertion
that fails is a direct pointer to which module's behavior actually
diverged, since every one of those steps claimed zero behavior change as
its exit criterion.

**`snapshot.test.ts` going forward.** The byte-identical `.shell.outerHTML`
snapshot was specifically step 13's exit criterion. It's kept in the
permanent suite as a cheap regression guard, with one caveat stated
explicitly here so it isn't mysterious later: any future *legitimate*
markup change will need to deliberately update this snapshot, not just
happen to pass it — that's the tradeoff of keeping it rather than deleting
it once its original purpose (step 13) is served.

**Gap-fill, not a rewrite.** Step 8 already covered everything the
Testability requirement names — screen transitions, HUD reflecting state,
player interactions producing the correct effect, plus accessibility (a11y
assertions are explicitly must-port, named again here so they can't be
quietly dropped: every `aria-label`, `role="group"`, `aria-pressed`
syncing, button count, `.turn-button` `disabled` state). The one thing
worth strengthening now that modules are real: an explicit test walking
step 8's `updateHud()` call-site table's seven semantic events — init,
an ordinary tick, round end, `startNextRound`, `startGame`,
`showMenuScreen`, `continueGame` — each still visibly updates the HUD in
the decomposed app, closing the loop on the artifact step 8 produced.

**Requirement-to-test-file audit**, closing this step:

| Testability requirement (Requirements section) | Test file(s) |
|---|---|
| Movement, wrap-around, collision (self/other/head-on) | `tests/game-logic-tick.test.ts` |
| Scoring, leveling, shared 2P speed | `tests/game-logic-tick.test.ts` |
| Input-queue-depth-drop fix | `tests/game-fixes.test.ts`, `tests/game-logic-helpers.test.ts` |
| Two-player score can't overwrite single-player best | `tests/game-fixes.test.ts`, `tests/storage.test.ts` |
| Screen transitions | `tests/behavior/screens.test.ts` |
| HUD updates reflecting game state | `tests/behavior/hud.test.ts` |
| Player interactions → correct in-game effect | `tests/behavior/input.test.ts` (`tests/input-wiring.test.ts`, step 19, only covers that the right input dispatches the right *call* against a fake callback object — not the resulting in-game effect; listed here for completeness, not as this row's actual coverage) |
| Accessibility preserved (aria-labels, focus-visible, keyboard operability) | `tests/behavior/a11y.test.ts` |

**Exit criteria:** all behavior-suite files pass against the decomposed
app; the table above is complete (every Requirements-section testability
bullet has at least one row); `tests/characterization/` no longer exists
as a directory (moved, not copied).

### Step 22. Zero-diff visual sweep

The refactor is complete and, by construction, should have changed nothing
a user can see. Rebuild from the tip of this work, republish to the
preview slot via step 2's pipeline, and re-run `npm run screenshots`
against it, writing to `.screenshots/current/`.

**Diff every one of the 18 shots** from step 3's `.screenshots/baseline/`
against `.screenshots/current/`. **Expected diff: zero, across all 18.**
Any non-zero diff at this point is a refactor regression attributable
specifically to steps 13–20 (the only steps that touched DOM, CSS-adjacent
attributes, or canvas drawing) — steps 21 hasn't changed any of that, only
added tests. This is the separation step 23's ordering exists to protect:
without a clean zero-diff checkpoint here, step 23's deliberate pixel
changes and any lingering refactor regression would arrive at the final
human gate (step 24) as one undifferentiated pile, with no way to tell
which is which.

**If any shot differs:** stop, identify which of steps 13/14/18 (the only
DOM/CSS/canvas-touching steps) is responsible by inspecting that shot's
screen and viewport, fix it there, and re-run this step's full sweep again
before proceeding — don't patch forward into step 23's work with an
unresolved regression still present.

**Exit criteria:** 18/18 shots diff clean against the step-3 baseline.

### Step 23. Opportunistic UX and rough-edge fixes

The list accumulated under step 0's opportunistic-fix rule across every
prior step, applied now as deliberate, individually-reviewable changes —
never applied inline mid-refactor, so refactor diffs stayed attributable
throughout. Known members already, plus this step's own two decisions-
register items closed out here:

**1. Theme-color reconciliation** (open decisions-register item). Today
`index.html`'s `<meta name="theme-color">` is `#111827`; the PWA
manifest's `background_color`/`theme_color` are both `#101318`. Recommend
`#101318` wins: it's already the value used in *two* places within the
manifest (internally consistent with itself), while `#111827` is used in
exactly one place — picking `#101318` also means the browser-chrome tint
during the brief window before the PWA/service worker loads matches the
tint of the installed, standalone app a user sees afterward, rather than
flashing a different shade first. Concretely: set `config.ts`'s
`INDEX_HTML_THEME_COLOR = "#101318"` (matching `MANIFEST_THEME_COLOR`,
which could now collapse to one constant, but keeping both named is
harmless and self-documents that they're intentionally equal, not
coincidentally), update `index.html`'s `<meta name="theme-color"
content="#101318">`. **Also add a new assertion to
`scripts/check-config-sync.mjs`** for this field — step 9 deliberately
left it unchecked while the two values were intentionally different
("adding a check that would fail immediately would be nonsensical"), so
merely re-running the script proves nothing about this field on its own;
the check needs a new line, anchored the same way as the other three
(`index.html` matches `/<meta name="theme-color"
content="([^"]*)"/` with the captured group equal to
`INDEX_HTML_THEME_COLOR`), so that *this* drift — the exact kind that
motivated this reconciliation in the first place — can't silently reopen
later. **This is a recommendation, not a unilateral decision** — the human
reviewing this step's diff makes the
final call; if `#111827` is preferred instead, invert which value config.ts
and index.html get.

**2. `stripModeQuery()` deletion** (open decisions-register item, step 19
recommended deletion as dead code — confirmed here). Delete the function
entirely; it was never carried into `input.ts` at step 19, so this is
purely confirming step 19's call was correct and recording it, not new
code to remove.

**3. Player-color and gameplay-color centralization** — already done at
step 9, not step 23 (moved there during drafting once it turned out those
values needed no visual decision, only a config-ownership one). No action
here; listed for completeness of "what's on this list and what moved off
it."

Anything not enumerated above is out of scope for this rework — no other
opportunistic fixes were flagged during steps 1–22 as of this draft (if
any surfaced during actual execution that this document doesn't yet know
about, they're added here following step 0's rule, each with the same
treatment: named, screenshotted if visual, tested if behavioral).

**Each listed change also updates whichever step-21 behavior test it
touches** (the theme-color change touches nothing test-observable — it's
not part of any DOM assertion; `stripModeQuery`'s removal touches nothing
either, since nothing in the behavior suite ever exercised the
`?players=` param).

**Landscape rotate-nudge, confirmed not "fixed."** No landscape-specific
CSS exists today and none is added here — the cramped, unoptimized
landscape look on phones/tablets is a deliberate scope exclusion (per the
Requirements' visual-stability section), not a bug this step quietly
resolves. Step 24's human checklist re-confirms this explicitly.

**Exit criteria:** both decisions-register items closed (code changed,
`check-config-sync` re-run and passing); the list in this section is the
complete, final record of every deliberate visual/behavioral change made
outside the mechanical refactor.

### Step 24. Final visual verification and human browser gate

**Re-shoot the affected subset** — for this rework, that's the start
screen (theme-color's `<meta>` tag isn't captured in any screenshot
directly, since it affects browser chrome outside the page, not rendered
content; no screenshot re-shoot is actually needed for item 1). Re-run the
full 18-shot sweep anyway, since it's cheap relative to the confidence it
buys at the final gate. **Expected diff: none** — item 1 (theme-color) and
item 2 (`stripModeQuery` deletion) are both invisible to this screenshot
matrix by construction (neither changes rendered page content), so a truly
clean diff here is the expected, correct outcome, not a sign nothing
happened.

**Publish** to the preview slot via step 2's pipeline.

**Human checklist**, covering what no automation in this plan can see:

- **Keyboard-only pass:** tab through every screen (start, playing, menu,
  game over) using only the keyboard; confirm a visible focus ring follows
  focus at every stop, and every interactive element is reachable.
- **Feel check**, repeating step 17's items now that the shell refactor
  (steps 18–20) is also done: speed ramp still perceptible, turns still
  feel immediate, mashing turns for ~5 seconds doesn't produce a
  self-driving snake.
- **Landscape, touch mode:** rotate a phone/tablet to landscape with touch
  controls active; confirm the controls still *work* (not just that the
  cramped look is preserved — that's step 23's separate confirmation; this
  is functional, not aesthetic).
- **PWA install:** install the app from this preview build on at least one
  real device; confirm it launches standalone.
- **Service-worker update path:** with a prior version already installed
  (if available from an earlier checkpoint), confirm the update is picked
  up on the second load after publishing this build
  (`registerType: "autoUpdate"`'s documented behavior).
- **iOS install note:** on an iOS device, not already installed, confirm
  the note appears; on an already-installed iOS PWA, confirm it doesn't.
- **Legacy `localStorage` keys:** from a browser profile that has never
  loaded `/_preview/snake/` (per step 2's protocol), confirm an existing
  best score set before this rework began is still read correctly.
- **Browser matrix:** repeat the core flows (start a round, play briefly,
  reach game over) on Chrome, Firefox, and Edge desktop, iOS Safari, and
  Android Chrome — the compatibility Requirement's named target set.

**Failure branch, stated explicitly.** If the human finds something: file
it against whichever step actually owns the affected code (a timing issue
→ step 16 or 20; a visual regression → step 13/14/18; an accessibility gap
→ step 8/21's assertions were incomplete, fix the assertion too, not just
the code). Fix it there, re-run that step's own exit criteria, then re-run
step 22's zero-diff sweep (to confirm the fix didn't introduce a new
regression) and this step's re-shoot and checklist again from the top —
this step doesn't close on a partial pass.

**Exit criteria:** every checklist item confirmed; screenshot diff clean;
no open findings.

### Step 25. Final hygiene pass and open the PR

**README** (`README.md`): add sections for running tests (`npm run test`),
linting (`npm run lint`, `npm run format`), typechecking (`npm run
typecheck`), and capturing screenshots (`npm run screenshots`) — today's
README only documents `npm install`/`npm run dev`/`npm run build`/Docker.
**Also update the existing Docker section** to reflect step 26's
SHA-tagged convention — today it reads `docker build -t snotalabs-snake .`
/ `docker run --rm -p 8081:80 snotalabs-snake` (no tag); leaving it as-is
after this rework would make it stale the moment step 26 lands, since
that step tags images by commit SHA rather than building untagged. Update
both commands to include a tag placeholder consistent with step 26's
convention.

**Final `npm audit`:** re-run; compare against step 1's initial recording —
confirm still clean or exceptions still accepted, not silently stale.

**Delete the Working Agreement section** from the top of this document (the
`⚠️ Working Agreement (temporary — delete once both sides have it
memorized)` block) — its job (documenting the phase-by-phase process for
writing this document) is done once this document is complete.

**Remove the stale agent worktree:**

```bash
git worktree remove --force .claude/worktrees/agent-ad65e935d735944a4
git branch -D worktree-agent-ad65e935d735944a4
git worktree prune
```

(Sequenced after step 1's `.gitignore` addition for `.claude/` — a plain
`rm -rf` on an already-registered worktree leaves a broken registration in
`.git/worktrees/`; the commands above properly deregister it first.)

**Open the PR:**

- Title: something like "Production-grade rework: functional core /
  imperative shell, tests, CI, config centralization."
- Description contains: a summary pointing at this document (`DESIGN.md`)
  as the design record, the two required bug fixes called out by name
  (best-score overwrite, dropped-turn queue cap), a note that this is a
  large single PR by deliberate choice (per the human's direction at the
  start of this design phase — one branch, one PR, human-tested via
  preview before merge, not split into incremental PRs), and a link to
  the final preview verification (step 24).
- Review requested from `ngrims`.
- **Mid-flight review findings:** if `ngrims` requests changes, the fix
  lands as a new commit on the same branch (not a rewrite of history —
  step 0's rollback-granularity rule still applies), whichever of steps
  1–24's exit criteria are affected gets re-run, and if the fix touches
  anything visual, step 22's zero-diff sweep (or step 24's checklist, if
  the fix is itself a deliberate visual change) runs again before
  re-requesting review.
- **Merge criteria:** CI green (the `verify` job, required by the step-5
  ruleset), `ngrims`'s approval, step 24's checklist fully passed with no
  open findings.
- **Merge strategy:** merge commit or rebase — **not** a squash merge, per
  step 0: squashing would collapse every step's individually-revertible
  commit into one, defeating the rollback granularity this whole plan was
  built around.

**Exit criteria:** PR open, all items above addressed, CI green, review
requested.

### Step 26. Release rehearsal, production deploy, and rollback

**Rehearse before deploying** — the human-tested artifact (step 24's
preview) and the artifact about to go to production are different builds
on different servers. Preview is a `--base=/_preview/snake/` build served
from the preview infrastructure; production is a `base: "/snake/"` build
served from this repo's own `Dockerfile`/`nginx.conf` — whose location
blocks (`/assets/`, `/icons/`, the `sw.js`/`registerSW.js` no-cache rule,
`= /manifest.webmanifest`, the `try_files ... /index.html` fallback against
workbox's `navigateFallback: "index.html"`) have not been exercised
anywhere else in this plan.

**Rehearsal, once the PR (step 25) is merged — two parts, because one
image can't validate both concerns.** The image that actually gets
deployed is built with the production `base: "/snake/"` (unchanged,
`vite.config.ts`), so every asset URL in its `dist/index.html` is
`/snake/assets/...`-prefixed. `nginx.conf`'s location blocks
(`/assets/`, `/icons/`, `= /manifest.webmanifest`, `sw\.js`/`registerSW\.js`)
are all root-relative — they only match unprefixed paths. In production
this works because Caddy strips the `/snake/` prefix before proxying to
this container for *every* request (the initial page load and every
follow-up asset/manifest/SW request alike); locally, with no Caddy in
front, a bare `docker run` + load-the-root-page rehearsal would silently
fail in a way that has nothing to do with whether this deploy is actually
correct — the browser would request `/snake/assets/xxxx.js`, nginx's
`location /` `try_files` fallback would hand back `index.html` for it, and
the app would never boot. That's the same class of bug step 2 already
solved for the preview pipeline by overriding `--base`; this step needs
its own, different fix, since the whole point here is verifying the
**actual** deployed artifact, not a differently-based stand-in.

*Part A — verify the exact deploy artifact's asset serving,* without a
full page load:

```bash
docker build -t snotalabs-snake:$(git rev-parse --short HEAD) .
docker run --rm -d -p 8081:80 --name snake-rehearsal snotalabs-snake:$(git rev-parse --short HEAD)
```

Confirm directly, at their real root-relative paths (not through `/snake/`
— nothing at this layer expects that prefix, Caddy supplies it separately
on the real host): `curl -I http://localhost:8081/assets/<the built JS
bundle's actual hashed filename>` and `/icons/icon.svg` both return
`Cache-Control: public, immutable`; `curl -I
http://localhost:8081/manifest.webmanifest` returns `Cache-Control:
no-cache` and `Content-Type: application/manifest+json`; `curl -I
http://localhost:8081/sw.js` returns `Cache-Control: no-cache`. Run a
bundle grep for the literal strings `snota-snake-best` and
`snota-snake-input-mode` against `dist/assets/*.js` inside this image,
confirming step 10's key composition survived the full build pipeline
unchanged. Stop the container (`docker stop snake-rehearsal`) once done —
this image is never loaded as a full page locally, by design.

*Part B — verify the app actually boots and runs.* This doesn't need
Docker or `nginx.conf` at all — it's testing app-boot correctness, not
nginx's serving rules, which is exactly what step 2's preview mechanism
already does. Build the identical commit with the base overridden the same
way step 2 does for preview (a rehearsal-only artifact, never deployed,
never published anywhere):

```bash
npx vite build --outDir dist-rehearsal --base=/
npx vite preview --outDir dist-rehearsal --base=/ --port 8082
```

Load `http://localhost:8082/`; run step 2's `--smoke` check against it;
run an SW-scope assertion (registers at this server's root, no
`/snake/`/`/_preview/` prefix confusion possible here). This confirms the
app itself is correct; Part A confirms the specific artifact and its
asset-serving headers are correct. Between the two, the deploy has
actually been verified — neither alone would have been sufficient.

**Deploy the Part A image**, not a rebuild — retag and push the same
digest just verified:

```bash
docker tag snotalabs-snake:$(git rev-parse --short HEAD) <registry>/snotalabs-snake:$(git rev-parse --short HEAD)
docker push <registry>/snotalabs-snake:$(git rev-parse --short HEAD)
```

Per this project's hosting records as of late July 2026, production was
still running `snotalabs-snake:latest`, predating a SHA-tagged-image
convention adopted for other snota-labs deploys — **verify the currently
running tag before this deploy** (`docker inspect` the live container, or
check the hosting setup's operational notes) rather than assuming `:latest`
is still what's running; if it's already SHA-tagged, this step is simpler
(a normal tag bump) rather than a first-time convention change. Either
way: state plainly that retagging is a deploy *procedure* choice made at
deploy time, not an edit to `Dockerfile` or `nginx.conf` — the "no changes
to deployment-layer config" Non-Goal still holds, since neither file
changes.

On the host: swap the running container to the new tag (per this project's
established container-swap procedure — see the hosting setup
documentation), confirmed via Caddy's routed `https://snotalabs.com/snake/`
URL, not the bare container port.

**Verify live:**

- Install the PWA fresh on a device that's never had it installed.
- On a device with the *previous* version already installed: reload once,
  confirm the update isn't yet applied (matches `autoUpdate`'s documented
  behavior — the update installs in the background on this load), reload a
  **second** time, confirm the new version is now active. State this
  two-load acceptance criterion explicitly rather than leaving "eventually
  updates" unfalsifiable.
- Confirm a best score set before this deploy (on a profile that never
  touched `/_preview/`) is still present and correct.

**Rollback — what it does and does not undo:**

- Procedure: re-point the container to the previous SHA-tagged image (the
  one running before this deploy) and swap back.
- **Does not undo:** service-worker caching. `cleanupOutdatedCaches: true`
  means the *new* version's install already deleted the *previous*
  version's precache from clients that updated — rolling the server back
  doesn't restore what those clients' service workers evicted, so a client
  mid-update at the moment of rollback can 404 on a hashed asset the
  rolled-back container no longer serves under that hash. There is a
  propagation window (until affected clients' service workers next update
  again) during which this can happen; it is not instantaneous or fully
  preventable by a server-side rollback alone.
- **Does not undo:** any `localStorage` divergence, if step 10's key
  composition had somehow drifted (it didn't, per this step's bundle-grep
  check, but stated for completeness) — a server-side rollback has no
  effect on data already written into users' browsers.
- **"Downtime: seconds"** applies to the origin (the container swap
  itself) — it does **not** describe how quickly already-installed PWAs on
  users' devices converge back to old behavior, which follows the same
  two-load `autoUpdate` cycle as the forward deploy, not an instant
  rollback.

**Actually exercise the rollback during this rehearsal** — swap back to
the pre-deploy image once, confirm the site still serves correctly, then
swap forward again — so the procedure has been run at least once before
it's ever needed for real, rather than being read for the first time
during an actual incident.

**Finally:** unpublish the `/_preview/snake/` slot used throughout this
plan (remove it from the preview infrastructure) and, on any device where
it was installed as a PWA during this project (step 2 onward), manually
uninstall it and confirm its service worker is unregistered — otherwise it
sits on real devices indefinitely, silently, on the same origin as
production.

**Exit criteria:** rehearsal passed against the exact image that gets
deployed; production verified live per the checklist above; rollback
exercised once during rehearsal; preview slot and its installs cleaned up.
This is the last step in the plan.
