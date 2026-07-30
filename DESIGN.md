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
clobber uncommitted work.

**Requirements section structure:** Functional requirements, Non-Functional
requirements (informed by ISO-25010 characteristics), Non-Goals (YAGNI —
things we're deliberately not doing).

---

## Motivation

Snota Snake is a small browser Snake game (single-player and local two-player)
deployed at `https://snotalabs.com/snake/` as an installable PWA. It was built
quickly, exploratory/"vibe-coded" style: the entire app — game state, input
handling, rendering, DOM templating, and PWA/HUD wiring — lives in one ~600
line `src/main.ts`, with no tests, no lint/format tooling, and no CI.

There is no specific incident, bug, or upcoming feature forcing this work.
The motivation is general code quality: bring the project up to a standard
of hygiene appropriate for a small side project we intend to keep working on,
so that future changes (bug fixes, tweaks, features) are easy and safe to
make, rather than continuing to accrete inside one large file.

This is a hobby project on a personal site, not a business-critical service
with real traffic/SLA concerns — the bar we're aiming for is **solid
small-project hygiene**, not enterprise-grade rigor:

- Clean, modular code (game logic, rendering, input, and UI/PWA wiring
  separated) that's easy to reason about and extend.
- Automated tests for the game logic that matters (movement, collisions,
  scoring, leveling), so regressions are caught without manual replay.
- Basic CI (lint, typecheck, build, test) so problems surface before deploy.
- No dead code, consistent structure, reasonable naming/documentation.

Out of scope for this motivation: SLAs, formal observability/monitoring,
performance budgets, or treating this as if it needed to scale to real
concurrent traffic.

The rework should preserve the game as-is in spirit — same core gameplay,
modes, and UX — but small UX fixes/rough-edge cleanups are welcome
opportunistically if they fall out of the restructuring; they don't need to
be treated as regressions to avoid.

## Requirements

*(pending)*

## Design Overview

*(pending)*

## Alternatives Considered

*(pending)*

## Detailed Design

*(pending)*
