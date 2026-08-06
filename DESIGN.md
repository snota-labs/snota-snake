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

The rework decomposes `main.ts` around a **functional core / imperative
shell** split: a pure `game-logic` module owns all state-transition logic
(movement, wrap-around, collision, scoring, leveling, and the input-queue
and best-score fixes) as `state -> state` functions with no DOM, canvas, or
localStorage access, directly testable with plain data. Around that core
sits a thin shell of layered modules — `render` (canvas), `dom`/`ui`
(screen templates, HUD), `input` (keyboard/pointer/touch), `storage`
(localStorage), `config` (centralized values) — wired together by a small
orchestrator in place of today's single top-level script.

State flows one way: input handlers and the game loop update a single
state object via core functions, and each state-changing call site
explicitly triggers `render(state)`/`updateHud(state)` afterward — a
formalization of today's existing pattern, not a new one, chosen
specifically to avoid the re-templating risk the visual-stability and
accessibility requirements warn against. Canvas rendering itself becomes a
pure function of state, producing a list of draw commands (cell
positions/colors) that a thin, deliberately-untested executor paints onto
the 2D context — this is what makes "the correct in-game effect," not just
game state, directly unit-testable without a browser.

Testing rides entirely on Vitest: pure-logic tests exercise the game-logic
core directly, jsdom-based tests exercise DOM/HUD/screen-transition
behavior, and the draw-command view-model closes the one gap jsdom
structurally can't cover (canvas drawing) — all without a second test
runner. Lint/format is Biome, a single tool and config appropriate to a
single-maintainer hobby project. GitHub Actions runs lint, typecheck, test,
and build as a required PR check.

Branding text, theme colors (including the snake/food gameplay palette),
PWA manifest fields, the localStorage key prefix, and the home-link target
are centralized in one `config.ts` module, imported by both app code and
`vite.config.ts`'s Node-side manifest config — closing both the verified
`theme-color` drift between `index.html` and the PWA manifest, and the
less-obvious `--red-player`/`--blue-player` vs. `snakePaint` color
duplication. `index.html`'s static `<meta>`/`<title>` tags can't import
that module directly; keeping them in sync is a documented manual
convention (or a lightweight CI check), not new build machinery.
`localStorage` access — including the required fix that a two-player
round's combined score can never overwrite the single-player best score —
lives behind a small typed `storage.ts` API instead of inline calls,
making the overwrite guard a directly testable function and giving
graceful failure handling (Safari private browsing, quota errors) one home
instead of none.

The DOM template itself — the ~75-line template-literal string in
`main.ts` — stays in its current shape rather than being restructured into
static HTML or a builder helper; nothing in Requirements demands that
change, and the visual-stability requirement specifically names template
restructuring as a risk to avoid. The shell's DOM/UI module takes
ownership of that string and thereafter only mutates existing nodes (text,
classes, `hidden`), never re-templating.

Together, this addresses both correctness bugs (input-queue drop,
best-score overwrite) as directly unit-tested core-logic/storage functions,
satisfies the requirement to test pure logic *and* user-facing behavior,
and avoids the forms of over-engineering the "solid hygiene, not
enterprise rigor" bar warns against — no ECS, event bus, vDOM/signals
library, Playwright, or markup-authoring rewrite — while still closing the
one gap (canvas-effect testing) a purely minimal answer would have left
open.

## Alternatives Considered

This rework's design decomposes into several largely-independent axes. Each
is listed below with its realistic options and trade-offs, at a level meant
to let an expert pick the shape of the system — not full implementation
detail (that's Detailed Design).

### 1. Module/architecture decomposition

How `main.ts` splits into units, and what pattern governs the split.

- **Functional core / imperative shell (Recommended)**: a pure `game-logic`
  module (state + transition functions like `tick(state, inputs) -> state`,
  `queueDirection`, `wrap`, collision checks) that never touches the
  DOM/canvas/localStorage, plus a thin shell (rendering, DOM/HUD, input,
  persistence) that wires input → core → output.
  - Pros: core state-transition logic is trivially unit-testable with plain
    data and no mocking; matches the fact that the two bugs this rework
    must fix (input-queue-depth drop, best-score overwrite) are both
    pure-logic bugs; low ceremony.
  - Cons: requires discipline to keep DOM/localStorage access out of the
    core as the shell is built; today's `tick()` mutates snake/state
    objects in place (e.g. `body.unshift`/`body.pop`), so making it a true
    `state -> state` pure function means reworking that update logic
    itself, not just relocating side effects — a bigger lift than it may
    look like next to "layered modules" below.
- **Layered modules, no strict purity discipline** (e.g. `state.ts`,
  `render.ts`, `dom.ts`, `input.ts`, `config.ts`, `storage.ts`, plus an
  orchestrator): separates concerns by file without formally enforcing that
  any one of them is pure.
  - Pros: least conceptual overhead; closest in spirit to the current code
    style.
  - Cons: looser boundaries can regress back into a mixed file over time
    without a stated purity rule to catch drift.
- **MVU/reducer + event bus** (single `dispatch(event)` → reducer → new
  state → subscribers re-render).
  - Pros: single state-transition entry point; natural fit for
    screen-transition tests.
  - Cons: adds an abstraction (event types, subscriptions) disproportionate
    to a ~600-line game with a handful of state-changing actions.
- **Class-based OOP** (`Game`, `Snake`, `Renderer` classes).
  - Pros: familiar OOP shape.
  - Cons: mutable instance state is harder to unit-test in isolation than
    plain functions/data; a bigger stylistic departure from the current
    all-functions codebase than any other option here.
- **ECS (entity-component-system)**.
  - Pros: none material at this scale.
  - Cons: built for many heterogeneous entities/systems; two snakes and one
    food cell don't need it — over-engineering for this project's size.

### 2. State management / game loop

How game state changes propagate to canvas rendering and DOM/HUD updates.

- **Single mutable state object + explicit `render(state)` /
  `updateHud(state)` calls after every state-changing action
  (Recommended)** (tick,
  queueDirection, button clicks) — the current pattern, formalized into
  named functions instead of interleaved inline calls. (HUD/DOM updates
  already only run from these call sites today, not from the per-frame
  `draw()`/`loop()` path — this option keeps that shape, it doesn't change
  it.)
  - Pros: minimal behavior-change risk relative to today; removes the "did
    I remember to call updateHud here" bug class by naming and centralizing
    the call; keeps the existing DOM node structure intact, which protects
    the visual-stability requirement.
  - Cons: each state-changing call site still needs to remember to trigger
    render — mitigated, not eliminated, by naming it clearly.
- **Full re-render via naive re-templating** (re-run the `innerHTML`
  template string on every state change, recreating every DOM node).
  - Pros: one rendering code path, nothing to forget.
  - Cons: re-templating risks exactly the unintentional layout change the
    visual-stability requirement warns against; destroying and recreating
    interactive elements (buttons, the input-mode toggle) on every update
    would break keyboard-focus continuity, conflicting with the
    Accessibility requirement to preserve existing keyboard operability;
    overkill for a HUD with a handful of text nodes.
- **Full re-render via a vDOM/diffing library** (e.g. Preact, lit-html —
  reconciles and patches only changed nodes instead of recreating them).
  - Pros: avoids naive re-templating's focus-loss/layout-churn risk by
    preserving element identity across updates; one rendering code path.
  - Cons: a new rendering-library dependency and mental model, for a
    project whose entire current UI is a handful of text nodes and a
    couple of `hidden`/class toggles — disproportionate to this project's
    size.
- **Signals / fine-grained reactive bindings** (small library or
  hand-rolled).
  - Pros: declarative state→DOM bindings reduce boilerplate.
  - Cons: introduces a new dependency/concept for marginal benefit at this
    scale.
- **Pub-sub/event bus between input, tick, and view** (state changes notify
  subscribers).
  - Pros: decouples input source from game logic.
  - Cons: unnecessary indirection when there are only a handful of
    state-changing actions and module separation already isolates input.

### 3. Testing stack

Framework/approach for both pure-logic unit tests and user-facing behavior
tests (screen transitions, HUD updates, interactions) — including the
specific question of how to test canvas-rendered gameplay, since jsdom does
not implement canvas 2D drawing.

- **Vitest, for both pure-logic unit tests and jsdom-based DOM/behavior
  tests (Recommended)** (with or without a DOM query helper such as
  Testing Library) —
  the clear choice for the unit-test half regardless of how the canvas
  question below is resolved: fast, native TS/ESM, reuses the existing
  Vite toolchain/config. (Jest and `node:test` are the realistic
  alternatives; both work but neither shares Vite's config/transform
  pipeline the way Vitest does, so there's no material reason to add a
  second build/config path just for tests.)
- **How to close the canvas-testability gap** (jsdom can't meaningfully
  execute canvas 2D drawing) — three realistic strategies:
  - **(a) Treat state as a proxy for "in-game effect," test state
    transitions only.** Canvas drawing is already a pure function of state
    (true of the current `draw()`), so asserting on snake-body
    arrays/scores/collisions after an action is a reliable proxy for what
    would be drawn.
    - Pros: zero new tooling or architecture change; fastest to land.
    - Cons: doesn't literally verify canvas output; a bug purely inside
      `draw()`'s own logic (not state) could slip through.
  - **(b) Add a small number of Playwright e2e/component smoke tests**
    (real browser) for key flows (start → play → collide → game over →
    best-score persisted), alongside Vitest for everything else.
    - Pros: real browser, real canvas, real events — the only option that
      can catch an actual Canvas-API misuse or browser-specific rendering
      bug.
    - Cons: slower, heavier CI, a second test runner/infrastructure to
      maintain — arguably the more "enterprise" choice the project's
      hobby-hygiene bar is meant to avoid; also overlaps somewhat with the
      manual-screenshot visual verification already required elsewhere in
      this doc.
  - **(c) Restructure canvas rendering as a pure function returning
    draw-command/view-model data (Recommended)** (e.g. a list of
    `{x, y, color}` cells)
    computed from state, with a thin, deliberately untested "execute these
    commands against the 2D context" shim as the only unverified part.
    - Pros: makes "what would be drawn" itself unit-testable, in plain
      Vitest, without any real canvas or browser; closes the specific gap
      (a) leaves open — a bug purely inside draw-command derivation, as
      opposed to game state itself — since (a)'s state assertions already
      cover state-level "in-game effect" just as directly; a natural
      extension of the state/game-loop pattern above.
    - Cons: a small refactor of the render layer beyond what's otherwise
      needed; the "execute commands" shim itself stays untested (accepted,
      since it has no branching logic of its own).
  - Other variants considered and treated as dominated by (a)/(b)/(c), not
    listed as separate options: a node-canvas/Cairo polyfill for jsdom
    (real 2D context in Node — adds a native-binding dependency for
    fidelity that (c) gets more cheaply from pure data); mocking
    `CanvasRenderingContext2D` and asserting on the sequence of draw calls
    it received (weaker guarantee than (c) for similar effort, and couples
    tests to drawing implementation details); canvas snapshot/`toDataURL`
    pixel-diff comparison (needs a real browser or node-canvas anyway, and
    is flaky across environments/font rendering — poor fit for this
    project's effort budget).

### 4. Lint/format tooling

- **ESLint + Prettier**: most mature, largest plugin ecosystem, most rule
  coverage (`typescript-eslint`).
  - Cons: two tools, two configs, more setup/maintenance surface than a
    single-maintainer hobby project needs.
- **Biome (Recommended)**: single fast tool (lint + format in one), minimal
  config, good TS support.
  - Cons: smaller plugin ecosystem, occasional TS-lint-rule coverage gaps
    vs. `typescript-eslint` (unlikely to matter for this codebase's needs).

### 5. Config centralization

Where branding text, theme colors, PWA manifest fields, the localStorage key
prefix, and the home-link target each live as a single source of truth.
There's a live, verified instance of the underlying problem today:
`index.html`'s `<meta theme-color>` is `#111827` while `vite.config.ts`'s PWA
manifest `theme_color` is `#101318` — the same value, already drifted apart
because it's duplicated instead of centralized.

There's a second, less obvious instance of the same duplication problem:
`styles.css` defines `--red-player: #e11d48` / `--blue-player: #2563eb` for
UI chrome (score-tile borders, buttons), and `main.ts`'s `snakePaint` array
separately hardcodes the identical `#e11d48`/`#2563eb` literals as each
snake's canvas body-fill color — the same "gameplay" and "chrome" colors
some options below assume are unrelated are, in the current code, already
required to match.

- **Single `config.ts` module (Recommended)**, imported by both app code
  and `vite.config.ts` (which runs in Node at build time and can import
  the same TS module directly) for anything both consume, e.g. PWA
  manifest fields. Canvas code should import its player-identity colors
  from this same module (rather than hardcoding them in `snakePaint`) to
  close the `--red-player`/`--blue-player` duplication above too — the
  more direct fix, since canvas paint code is already TS, versus routing
  through `getComputedStyle` as the CSS-variables option below would
  require.
  - Pros: one file, one typed source, closes the theme-color drift bug
    directly; matches how these values are already just plain
    strings/colors used from TS code today.
  - Cons: `index.html`'s own `<meta>` tags (title, theme-color) are static
    HTML, not TS — they can't `import` the config module directly, so
    keeping them in sync needs either a documented manual-sync convention,
    a small Vite HTML-transform/injection step, or a CI check that greps
    for drift between the two. Also, because `vite.config.ts` imports it
    directly into a Node process, `config.ts` itself must stay free of any
    browser-only references (`document`, `window`, CSS/asset imports) —
    a real authoring constraint, since getting it wrong breaks the
    production build rather than just failing a test.
- **CSS custom properties for theme *and* player-identity colors**,
  referenced by both `styles.css` and canvas fill code (via
  `getComputedStyle`).
  - Pros: idiomatic for CSS-consumed values; directly closes the
    `--red-player`/`--blue-player` vs. `snakePaint` duplication above,
    which a plain `config.ts` module doesn't inherently fix unless canvas
    code is also changed to import color values from it instead of
    hardcoding them.
  - Cons: adds a second config mechanism (CSS vars + TS module) instead of
    one, and canvas code reading colors via `getComputedStyle` is an extra
    indirection over reading a plain exported constant.

### 6. Persistence/storage module boundary

Where localStorage read/write (best score, input-mode override) and their
guard logic — including the required fix that a two-player round's combined
score must never overwrite the single-player best score — live as a module.

- **Dedicated `storage.ts` with a small typed get/set API (Recommended)**
  (e.g. `getBest()`, `setBestIfHigher(score, { twoPlayer })`), used by the
  game-logic/shell instead of inline `localStorage.getItem`/`setItem`
  calls.
  - Pros: the best-score-overwrite guard becomes a single, directly
    unit-testable function instead of logic embedded inline in a tick/game
    loop; one place to apply the shared key-prefix from config; the
    natural single place to add graceful handling for `localStorage`
    access failures (e.g. Safari private-browsing/quota errors, which the
    current inline `localStorage.getItem`/`setItem` calls don't guard
    against at all today) rather than handling it ad hoc per call site.
  - Cons: one more small module for what's currently a couple of inline
    calls.
- **Inline localStorage calls within whichever module needs them** (the
  current shape, just relocated alongside the relevant logic/shell code).
  - Pros: no extra module/indirection for a genuinely small amount of
    persistence logic.
  - Cons: the overwrite-guard logic ends up embedded in game-loop or
    UI-shell code rather than isolated, making it harder to unit-test in
    isolation and easier to accidentally regress during future edits;
    access-failure handling (if added) is easy to apply inconsistently
    across scattered call sites instead of once.

### 7. DOM template authoring/ownership

How the markup itself is authored — independent of axis 1's logic
decomposition, and directly implicated by two other requirements: the
Visual/layout-stability requirement calls out "a structural refactor of the
DOM template (currently the template string in main.ts)" by name as a risk
to guard against, and axis 5's config-centralization options run into the
fact that static `index.html` markup can't `import` a config module the way
JS-built markup can.

- **Keep the current shape: one large template-literal string
  (Recommended)**, assigned to `#app`'s `innerHTML` at startup, with JS
  thereafter only toggling
  attributes/classes/text on the resulting nodes (never re-assigning
  `innerHTML` again after the initial build).
  - Pros: smallest diff from today; the exact markup that's already been
    manually tuned for mobile/tablet layout stays byte-for-byte
    reproducible, minimizing visual-stability risk.
  - Cons: this markup lives only in JS, so it can't be shared with static
    `index.html`'s own tags, and template-literal HTML has no tooling
    support (no syntax highlighting/linting of the markup itself) compared
    to real HTML.
- **Move more markup into static `index.html`**, with JS only
  toggling/populating what genuinely changes at runtime (screen sections
  present as real HTML with `hidden`/data-attributes, rather than being
  stamped out by a JS template string).
  - Pros: static markup gets real HTML tooling and is trivially inspectable
    without running JS; narrows what the config-centralization problem
    (axis 5) has to solve for, since less markup is JS-templated text that
    could embed a duplicated literal.
  - Cons: a genuine structural refactor of the DOM template — exactly the
    kind of change the visual-stability requirement singles out as
    needing careful before/after screenshot verification; more effort than
    the other option for a project whose current template, while
    inelegant, isn't otherwise broken.
- **A small DOM-builder/templating helper** (e.g. a tiny `h(tag, props,
  children)`-style function, hand-rolled, no framework), replacing the
  template-literal string with equivalent JS calls.
  - Pros: type-checked markup construction (catches typos a plain string
    can't); easier to unit-test "what DOM would this produce" in isolation
    than parsing a template string.
  - Cons: mechanically rewriting the ~75 lines of hand-tuned markup into
    builder calls is itself a refactor with real visual-regression risk,
    for a benefit (typo-checking, in-isolation testability) this project
    has gotten by without so far; likely the least proportionate option
    for a project already choosing a functional-core/layered-modules
    architecture to solve the testability problem elsewhere.

## Detailed Design

*(pending)*
