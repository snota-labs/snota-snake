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

*(pending)*

## Alternatives Considered

*(pending)*

## Detailed Design

*(pending)*
