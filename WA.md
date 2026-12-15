# Working Agreement

How we work together on this effort. Temporary: deleted as the final step of
executing the Implementation Plan. `DESIGN.md` is the durable record.

## Goal

Improve this code / system / deployment — originally vibe coded in an
exploratory way — via a total rewrite, an incremental transition, or something
in between. Which of those it should be is itself something we work out, not a
given.

## Artifacts

- **`DESIGN.md`** — the durable design record, tracking all work so nothing is
  lost if we're interrupted or you start a fresh agent. Sections: Motivation,
  Requirements, Design Overview, Alternatives Considered, Implementation Plan.
  Alternatives Considered is filled in **before** Design Overview, even though
  it appears after it in the file.
- **`WA.md`** — this file. Deleted at the end.
- Work happens on branch `production-grade-rework`, merged back when we're
  happy with the result.

## What belongs in each section

Each section has a distinct job. Keep content in the section that owns it:

- **Motivation** — why we're doing this at all.
- **Requirements** — what must be true. No pros and cons, no design decisions,
  no named tools, no verification methods. Where an existing choice exists,
  write the underlying requirement that motivated it rather than the choice
  itself; record hard constraints and what makes them constraints.
- **Alternatives Considered** — the options, with Pros, Cons, and Why chosen /
  Why discarded.
- **Design Overview** — the chosen design and its rationale.
- **Implementation Plan** — the steps to get there. No code.

A constraint's justification is Requirements content ("the `localStorage` keys
must keep their names, because live users have data under them"). A choice's
rationale is Alternatives Considered content ("we keep TypeScript because it
makes a large refactor safe"). The first states what's true regardless of how
we build it; the second compares options.

## Phase loop

Each `DESIGN.md` section is a phase. For each:

1. **Investigate first** — read the code, run things, research. No questions
   before investigating.
2. **Quiz you with open questions, one at a time**, until we're aligned.
   Every question comes with my recommendation, in case you don't have a view.
   These are for genuinely open questions — things only you can answer — not
   for everything.
3. **Write the section** into `DESIGN.md`.
4. **Fresh subagent review.** Reviewers report only issues affecting
   correctness or completeness against the Requirements — not style
   preferences or things they'd merely phrase differently. I ask you about
   anything left open.
5. **Repeat 3–4** as long as such issues are found.
6. **Human review, then explicit LGTM.** A phase isn't done without it.

Work is committed at every step.

## Review focus

Reviews — mine and subagents' — spend effort finding problems, not praising
what already works. No token budget for "this part is well done" commentary;
report genuine issues only, and it's on you to surface them rather than let
one slide to avoid friction or because a prior round already found enough.
Equally, don't let fixing a found issue turn into scope creep: no adding code
into the design doc, no verification methods or features beyond what closes
the specific gap. Findings and fixes both stay scoped to real problems, not
padding in either direction.

## Review mechanism

Per-phase human review via a GitHub PR on `DESIGN.md` — renders and scrolls
properly, comments inline, works from a phone. (Confirm or change this; it's
what we used previously.)

## Correcting earlier sections

If work in any phase or subphase — including execution — turns up an error or
problem in an already-written section, go back and fix it, and make sure the
fix propagates forward through the rest of the doc. Keep additions at the
abstraction level appropriate to the section being fixed. No changelog; VCS
covers that. I use judgment on whether to discuss with you before making the
change, and whether it needs a review round.

## No coding before execution

No source changes until we execute the Implementation Plan. Until then: docs
and commits only.

## Subagents

- Used for any non-trivial task — deep research, coding, testing — so the main
  thread's context stays clean and keeps the big-picture overview.
- Non-coding tasks: an agent type with **no write access**.
- Coding tasks: **git worktree isolation**, so the output can be judged before
  it lands.
- The repo is committed before handing off to any subagent.

## Review cost

Beware of adding content piece by piece and reviewing/aligning each increment:
each review may need the whole document in context, making it a quadratic loop
with expensive steps. Batch where sensible.

## Document size

If `DESIGN.md` grows too large for iterative subagent review, split parts out
into linked files — e.g. a detailed description of one component, relevant only
when working on that component. **Do not split out Alternatives Considered**:
it exists so future agents don't reopen discarded options without seeing why
they were discarded.
