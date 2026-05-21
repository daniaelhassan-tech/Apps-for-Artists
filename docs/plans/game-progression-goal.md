# Goal: Progression-design exploration for Ultramarine

A multi-session, agent-friendly goal definition. The output is **not code** — it is a polished single-file HTML deliverable that lays out progression-model options for Ultramarine, each with mocked screens (in HTML/CSS using the app's design language), and monetization implications. The exploration also produces a **canonical design system** that all future Ultramarine UI work cites. Implementation of the chosen model is a separate goal that follows.

This file is written so any future Claude Code session — main thread, subagent, or terminal-launched job — can pick up where the last one left off without re-reading the conversation.

---

## Branch, worktree, and naming hygiene (READ FIRST)

All work for this goal lives on **one long-lived branch**: `experiment/game-progression-goal`.

The branch is exploratory — it may merge to main, or it may be archived as a tag at the end. Either way it is the single home for every commit produced by this goal across every session.

The worktree for this branch is:

```
/Users/dania/Code/apps-for-artists/worktrees/game-progression-goal/
```

**Inside the repo directory**, in a `worktrees/` subfolder, named after the goal. Not under `.claude/`. Not under a sibling `apps-for-artists-worktrees/` directory. Not `claude/<random>` or `eloquent-germain-<hex>`. A sensible human-readable path that Dania can `cd` to without thinking.

Any session that needs to pick up this goal:

1. `cd /Users/dania/Code/apps-for-artists/`
2. If `worktrees/game-progression-goal/` does not exist: `git worktree add worktrees/game-progression-goal -b experiment/game-progression-goal` (or check out the existing branch if it's already on origin).
3. `cd worktrees/game-progression-goal`
4. Work the plan from here.

**Phase 0 of this goal must update [CLAUDE.md](CLAUDE.md) so this convention is the project-wide standard going forward.** Specifically, replace the existing `~/Code/apps-for-artists-worktrees/<area>/` convention with `/Users/dania/Code/apps-for-artists/worktrees/<sensible-name>/`, and add explicit prohibition of any path under `.claude/` for worktrees. See Phase 0 below.

If the current `.claude/worktrees/eloquent-germain-53624b/` worktree still exists when this goal kicks off, the **first action** of the first session is to (a) get its in-flight work into `experiment/game-progression-goal`, (b) `git worktree remove` it, (c) delete its random-name branch on origin if pushed.

---

## Why this exists

Dania picked **idea #3 (Progression)** from [docs/ideas.md](docs/ideas.md). Before writing code, she wants to see the design space on one page: what progression archetypes exist in well-designed apps, which fit Ultramarine's "calm + crafty + quietly addictive" register, what each implies for monetization, what mocked screens look like, and what _visual and verbal language_ makes the app feel like itself. The exploration also produces a canonical design system the app will cite from then on.

Two non-negotiables to hold throughout:

- Ultramarine is **calm + crafty + quietly addictive**. Anything that pushes the app toward XP bars, level-up sounds, or harsh streak-loss FOMO is a _cost_, not a feature.
- The progression mirrors **how painters actually learn color**: value first (light/dark), then hue (which color), then chroma (saturation), then multi-axis, then constraint modes that remove training-wheel pigments.

### Concept corrections Dania flagged — fold into Phase 0 before research begins

- **"Value" and "light/dark brightness" are the same concept.** Treat as one term.
- **The Tuner is not a sister to the Brightness Meter.** The Brightness Meter teaches one axis (value). The Tuner is the multi-axis instrument that surfaces value + hue + chroma deltas at once. Brightness Meter is a single-axis on-ramp; the Tuner is the advanced instrument.
- **The Chroma Meter is a separate single-axis tool** that teaches saturation. It is not "the brightness meter for chroma."
- **Flashcards (idea #5) are out of scope** for this exploration. Don't include in archetypes, screens, or monetization. Keep entry on the idea board but down-rank.
- **"Hue of the Day"** — a 5-minute daily target that produces a viral, shareable score artifact — belongs in [docs/ideas.md](docs/ideas.md) as its own entry, but is **not** part of this exploration. Capture and move on.
- **Constraint hard mode** (mix without black; hardest also without white) is the top of the learning ladder. A _modifier_ applicable to any mixing mode, not a standalone mode.

Run a `grill-with-docs` session against the color-theory terms so [CONTEXT.md](CONTEXT.md) carries project-canonical definitions.

---

## The deliverables

This goal produces **two browser-openable HTML files plus a markdown spec**, not one:

1. **`docs/design/designsystem-options.html`** — annotated, _decision-supporting_ design system. Multiple options per design dimension (palette options, typography options, motif options, voice options), each with rationale and trade-offs. Dania reads it, picks, and the picks become input to (2).
2. **`docs/design/designsystem.md`** — the **locked, canonical** Ultramarine design system. Written _after_ Dania has picked from the options HTML. Single source of truth for everything that comes later. Includes palette tokens, typography stack, spacing scale, motif inventory, iconography rules, copy voice rules, the in-app noun glossary, and copy templates for the standard moments.
3. **`docs/design/progression-options.html`** — the progression-exploration deliverable. Uses the locked design system from (2). Renders 4–6 progression archetypes with full-fidelity HTML/CSS screen mocks, trade-off matrix, monetization implications, and a recommendation.

Earlier drafts mixed (1) and (3) into one file; that was wrong. The design-system decisions need to happen before progression mocks can be drawn, so each subsequent screen actually looks like Ultramarine.

**No SVG-based mocks anywhere.** All mocks are HTML/CSS, authored directly (not transpiled from React Native), at full design fidelity. Files are self-contained — inline CSS only, no images, no CDN dependencies, no build step.

Each HTML file: body type ≥ 16 px, 44 px minimum touch targets, generous whitespace, restrained palette from the design system.

---

## Phased plan (the work, in order)

Each phase produces an artifact under `docs/design/progression-research/` (or, for shipped specs, in `docs/design/`) that the next phase consumes.

### Phase 0 — Update sources of truth + fix the worktree convention

Five updates before research begins. All on `experiment/game-progression-goal`.

**0a — [docs/ideas.md](docs/ideas.md):**

- Add **"Brightness Meter — value-only on-ramp"** modeled on the Tuner entry. Single-axis (value/brightness). Position as the prerequisite teaching surface that precedes the Tuner.
- Add **"Chroma Meter — saturation-only instrument"**. Single-axis (chroma). Sibling to the Brightness Meter; both are single-axis predecessors to the multi-axis Tuner.
- Add **"Constraint hard mode — mix without black (and optionally without white)"** as a _modifier_ applicable to any mixing mode. Score; mark 🟢.
- Add **"Hue of the Day — daily target, shareable score artifact"** as its own entry. Mark 🟡 — outside this exploration's scope.
- Edit entry #3 (Progression) to expand "difficulty axis" into the explicit learning spine: **value → hue → chroma → multi-axis → no-black → no-black/no-white**.
- Down-rank entry #5 (Flashcards) out of the "build next" tier. Keep on page; do not delete.

**0b — [CONTEXT.md](CONTEXT.md) via `grill-with-docs`:**

Invoke the `grill-with-docs` skill to land precise definitions:

- **Value** / **brightness** — single term, single concept (Lab L axis).
- **Hue** — which color it is (Lab a–b angle).
- **Chroma** / **saturation** — distance from neutral grey (Lab a–b radius). State the canonical preferred term and the relationship to perceptual saturation.
- **Brightness Meter** — single-axis value mode.
- **Tuner** — multi-axis instrument surfacing value + hue + chroma deltas simultaneously.
- **Chroma Meter** — single-axis chroma instrument.
- **Learning spine** — the fixed pedagogical sequence (value → hue → chroma → multi-axis → constraint modes).
- **Constraint mode** — the no-black (and harder no-black/no-white) modifier.

**0c — [CLAUDE.md](CLAUDE.md) worktree convention rewrite:**

The current convention is broken in practice (random-name worktrees end up under `.claude/`, Dania can't find them). Rewrite the "Worktrees" and "Areas & Worktrees" sections to specify:

- **All worktrees live at `/Users/dania/Code/apps-for-artists/worktrees/<sensible-name>/`** — inside the repo root, in a top-level `worktrees/` directory, named for the work (the area, the goal, or the feature).
- **Never under `.claude/`**. Never as a sibling `apps-for-artists-worktrees/`. Never `claude/<random>`. Never auto-generated hex / adjective-noun pairs (no `eloquent-germain-<hex>`).
- **Naming**:
  - Area worktrees: `worktrees/<area>/` (e.g., `worktrees/color-engine/`, `worktrees/fluid-engine/`).
  - Goal worktrees (multi-session exploration like this one): `worktrees/<goal-slug>/` (e.g., `worktrees/game-progression-goal/`).
  - Branch names follow the existing `feat/*`, `fix/*`, `chore/*`, `docs/*`, plus a new **`experiment/<slug>`** prefix for long-lived exploratory branches that may or may not merge. The existing `experiment/*` _tag_ convention (archived dead branches) is preserved; live branches with the same prefix are allowed and distinguished by being branches, not tags.
- **Top-level `worktrees/` is gitignored** in the repo root `.gitignore` so checked-out worktree contents don't get committed back to the parent.
- **First-session bootstrap for any goal**: `git worktree add worktrees/<slug> -b <branch-prefix>/<slug>` from the repo root. Sessions `cd worktrees/<slug>` and work there.
- **Audit step**: at the start of any session, list `git worktree list` and verify every entry lives under `/Users/dania/Code/apps-for-artists/worktrees/`. Any worktree outside that path is a bug; report it and delete it.

Also update the `Areas & Worktrees` table in [CLAUDE.md](CLAUDE.md) with the new persistent paths (`worktrees/color-engine`, `worktrees/color-match-game`, `worktrees/fluid-engine`, `worktrees/shell-mobile`, `worktrees/release-eng`).

**0d — `.gitignore` update**: ensure `/worktrees/` is gitignored at the repo root.

**0e — Bootstrap this goal's worktree**: if not already done, `git worktree add worktrees/game-progression-goal -b experiment/game-progression-goal` from the repo root and continue work from there. Audit & remove the legacy `.claude/worktrees/eloquent-germain-53624b/` worktree if it still exists.

Output: updated `docs/ideas.md`, `CONTEXT.md`, `CLAUDE.md`, `.gitignore`. A clean worktree at `worktrees/game-progression-goal/` on `experiment/game-progression-goal`. No legacy random-name worktrees remaining.

Tools/agents: main thread for prose edits; `grill-with-docs` skill for the CONTEXT pass.

### Phase A — Reference scan

Goal: ground exploration in real, named apps. 6–8 apps that handle "calm + progressive + crafty" in different ways.

Candidate list (drop one, add one, motivate the swap): Duolingo, Wordle / NYT Games, Headspace, Calm, Procreate, Forest, Atom Tuner / GuitarTuna, Finch, Alto's Odyssey, Monument Valley, Lumosity, Lichess / Chess.com.

For each app, capture (300–500 words):

- The progression mechanic in plain language.
- Unlock trigger (time, score, completion, paid).
- Visual register (calm / energetic / competitive).
- Where the monetization line sits and what specifically converts users.
- Whether/how the app handles a multi-stage _learning_ progression — fixed order? Skipping allowed?
- **1–3 visual references per app**: the skill-tree / progression artifact, the "success moment" UI of completing a single lesson, and any notable paywall or share moment. Embed as fetched image URLs with source page cited; where access is restricted, describe granularly with timestamps from a YouTube playthrough.
- **Audio + haptic feedback**: what plays on success / failure / unlock? Haptic patterns? Cite UX writeups or app-review videos.
- What Ultramarine should steal; what to avoid.

Output: `docs/design/progression-research/01-reference-scan.md`. Sources cited inline. Be honest about gaps — if audio/haptic isn't documented, say so.

Tools/agents: `general-purpose` agent with WebSearch + WebFetch, single dispatched job.

### Phase B — Design system: options HTML, then locked spec

Two stages, both shipped before any progression mocks:

**B1 — Annotated options HTML at `docs/design/designsystem-options.html`:**

A browser-openable, scannable artifact that presents 2–4 options for each design-system dimension, each with rationale and trade-offs. Dimensions to cover:

- **Palette** — 2–3 candidate palettes. Each shown as live HTML color swatches with hex + semantic names ("ink," "paper," "knife handle," etc.) and a small annotation explaining the mood it sets.
- **Typography** — 2–3 candidate display/body/numeric stacks. Each rendered live with sample headings, body, and tabular numerals. Annotation on what feel each conveys (newsprint vs sketchbook vs gallery placard, etc.).
- **Spacing scale** — 1–2 options (a generous 4/8/16/24/40/64 vs a tighter 4/8/12/20/32). Rendered as a vertical rhythm sample.
- **Motif inventory** — 4–6 candidate visual motifs (painted brushstroke borders, dollop UI elements, palette-knife icon, swatch-card frames, paper-texture backgrounds, hand-lettered numeric readouts). Each shown as a small live HTML/CSS component. Annotation: when to use / when to avoid.
- **Iconography rules** — 2 candidate styles (stroke vs filled, hard-edge vs sketchy). Rendered live as a small icon row.
- **Voice / tone** — 2–3 candidate copy registers (warm-gallerist vs sketchbook-margin vs museum-placard). Each shown as 4–6 micro-copy samples for the standard moments (success, near-miss, locked-content, paywall ask, daily-return greeting).
- **The in-app noun glossary** — propose the canonical names with 1–2 alternatives each. "Palette knife" (vs "knife" vs "spatula"), "dollop" (vs "drop" vs "blob"), "swatch" (vs "chip" vs "tile"), "session," "round," "level," "clear," "lock-in," "miss," "set," "page." Each with a one-line trade-off note. The test is whether the word earns a small smile and remains unambiguous in repeated use.

Each option is annotated; the page itself reads like a design-system showroom. Bold annotations call out the design call that needs to be made.

**B2 — Locked spec at `docs/design/designsystem.md`:**

Written **after Dania picks from B1**. The canonical, citable spec. No options, no trade-offs — just decisions. Sections:

- Palette tokens (hex + semantic name + when to use).
- Typography stack (faces, sizes, line heights, letter-spacing, fallback fonts).
- Spacing scale.
- Motif inventory (each with a short HTML/CSS code sample).
- Iconography rules.
- Voice / tone rules + the in-app noun glossary.
- Standard-moment copy templates (success / near-miss / locked / paywall / daily-return), 3–5 lines each.

Output: `docs/design/designsystem-options.html` (Phase B1) and `docs/design/designsystem.md` (Phase B2). The options HTML stays in the repo as the rationale archive; the markdown spec is the live source of truth.

Tools/agents: main thread + `anthropic-skills:theme-factory` for palette/typography framing + `anthropic-skills:sound-like-me` for the voice/tone half. B2 is a manual lock-in step after Dania reviews B1.

### Phase C — Archetype synthesis

Goal: extract 4–6 progression archetypes from Phase A that wrap Ultramarine's learning spine, expressed in the locked Phase B language.

Starting candidates (Claude may merge, split, or rename): Pigment ladder, Daily palette page, Master class chapters, Palette collection, Tuner mastery rating, Hybrid course + cosmetic IAP.

Per archetype, 400–600 words covering: precise mechanic, reference apps, **how it wraps the learning spine + constraint hard mode**, risks, monetization implication. Cite [docs/design/designsystem.md](docs/design/designsystem.md) for the noun glossary and voice.

Output: `docs/design/progression-research/03-archetypes.md`.

Tools/agents: main thread, optional `Plan` agent cross-check.

### Phase D — HTML/CSS screen mocks per archetype

Goal: make each archetype concrete via full-fidelity HTML/CSS mocks using the locked design system.

**No SVG.** Mocks are real HTML elements with real CSS styling — real type, real palette swatches, real layout. Reasoning: SVG wireframes look "designed enough" to mislead, but lack the typographic and color fidelity needed to evaluate the archetype's fit.

Standard screen set per archetype (3–5 screens): home/skill-tree, in-mode header strip, post-session reward, locked-state / paywall, constraint-mode entry.

Constraints: pure HTML/CSS, no JS, no images, no CDN, inline `<style>`. Reuses the locked design system verbatim. 16 px body type minimum, 44 px touch targets. Each mock has a caption explaining what's happening and why.

Output: one HTML file per archetype: `docs/design/progression-research/04-screens-<archetype-slug>.html`. Each is openable standalone.

Tools/agents: main thread; `anthropic-skills:web-artifacts-builder` only if interactivity is needed.

### Phase E — Monetization mapping

Per archetype, 300–500 words: free-vs-paid line, pricing model, conversion moment (cross-reference Phase D paywall mock), **where the learning spine sits relative to the paywall**, churn risk, defensibility.

Cross-reference Phase A's pricing benchmarks. Flag the two highest-LTV and two highest-WAU models.

Output: `docs/design/progression-research/05-monetization.md`.

Tools/agents: `priya` primary, optional `julia` cross-check.

### Phase F — Assemble `docs/design/progression-options.html`

Single self-contained HTML file using the locked design system. Embeds Phase D mocks verbatim. Body copy lifted (and lightly tightened) from Phases A–E. Trade-off matrix and recommendation are fresh synthesis.

Tools/agents: main thread.

---

## Subagent routing summary

| Phase                           | Best fit                                        | Why                                   |
| ------------------------------- | ----------------------------------------------- | ------------------------------------- |
| 0a — ideas.md                   | main thread                                     | Markdown edits                        |
| 0b — CONTEXT.md grill           | `grill-with-docs` skill                         | Sharpening terminology                |
| 0c-e — CLAUDE.md + worktree fix | main thread                                     | Convention update + bootstrap         |
| A — reference scan              | `general-purpose` + Web tools                   | Open-ended research                   |
| B1 — design options HTML        | main thread + `theme-factory` + `sound-like-me` | Visual + verbal framing               |
| B2 — locked design system       | main thread                                     | Manual lock-in step after Dania picks |
| C — archetypes                  | main thread, optional `Plan` agent              | Synthesis                             |
| D — HTML mocks                  | main thread, optional `web-artifacts-builder`   | HTML/CSS craft                        |
| E — monetization                | `priya` primary, `julia` cross-check            | Product strategy + GTM                |
| F — assemble                    | main thread                                     | Integration                           |

Parallelism: Phase A and Phase B1 can run in parallel after Phase 0. B2 blocks on Dania's review of B1. C/D/E/F are sequential.

---

## State and handoff between sessions

A session picking up this goal:

1. `cd /Users/dania/Code/apps-for-artists/worktrees/game-progression-goal` (create the worktree if absent per Phase 0e).
2. `git status && git branch --show-current` — confirm on `experiment/game-progression-goal`.
3. Read this plan file (`docs/plans/game-progression-goal.md`) front-to-back.
4. Check Phase 0 completion: do `docs/ideas.md`, `CONTEXT.md`, `CLAUDE.md`, `.gitignore` carry the updates? If not → start Phase 0.
5. Otherwise `ls docs/design/ docs/design/progression-research/` and pick the next unfinished phase.
6. Update the Status section below on session exit.

Filesystem is the source of truth.

---

## Status (update on each session)

- **2026-05-20** — Plan authored, scope corrected for design-system split + worktree convention rewrite. No phase work started. Next session bootstraps the `experiment/game-progression-goal` worktree and begins Phase 0.

---

## Acceptance criteria

The goal is complete when:

1. Worktree exists at `/Users/dania/Code/apps-for-artists/worktrees/game-progression-goal/` on branch `experiment/game-progression-goal`. No legacy `.claude/worktrees/*` directories remain.
2. [CLAUDE.md](CLAUDE.md) carries the new worktree convention; `.gitignore` excludes `/worktrees/`.
3. [docs/ideas.md](docs/ideas.md) contains Brightness Meter, Chroma Meter, Constraint hard mode, Hue of the Day; entry #3 has the expanded learning spine; entry #5 is down-ranked.
4. [CONTEXT.md](CONTEXT.md) carries grill-sharpened definitions of value/brightness, hue, chroma/saturation, Brightness Meter, Tuner, Chroma Meter, learning spine, constraint mode.
5. `docs/design/progression-research/01-reference-scan.md` exists with 6–8 apps, citations, 1–3 visual references each, audio/haptic notes.
6. `docs/design/designsystem-options.html` exists, openable, with annotated options for palette / typography / spacing / motifs / iconography / voice / noun glossary.
7. `docs/design/designsystem.md` exists as the locked, citable design system, written after Dania picked from the options HTML.
8. `docs/design/progression-research/03-archetypes.md` exists with 4–6 archetypes, each wrapping the learning spine + constraint hard mode.
9. One `docs/design/progression-research/04-screens-<slug>.html` exists per archetype, with 3–5 HTML/CSS mocks each (no SVG, no images), using the locked design system.
10. `docs/design/progression-research/05-monetization.md` exists with per-archetype analysis, pricing benchmarks, spine-vs-paywall positioning.
11. `docs/design/progression-options.html` exists, opens cleanly, contains hero + learning-spine diagram + reference scan + archetype cards + trade-off matrix + recommendation + open questions, all in the locked design language.
12. All HTML files are self-contained — no external images, no CDN dependencies, no build step.
13. Dania has opened the deliverable and seen the design space rendered.

---

## How to invoke this goal

From a Claude Code session anywhere:

```
cd /Users/dania/Code/apps-for-artists
# bootstrap worktree if missing:
git worktree add worktrees/game-progression-goal -b experiment/game-progression-goal 2>/dev/null || true
cd worktrees/game-progression-goal
claude
# then in claude:
/goal — work the plan at docs/plans/game-progression-goal.md from wherever the current phase is, update the Status section on exit, commit on this branch
```

From terminal, dispatching a fresh session:

```
cd /Users/dania/Code/apps-for-artists/worktrees/game-progression-goal
claude --print "Read docs/plans/game-progression-goal.md and execute the next phase. ls docs/design/ docs/design/progression-research/ first to see where to pick up. Phase 0 must complete before A; A and B1 may parallelize after Phase 0; B2 blocks on Dania's review of B1."
```

For parallel work, two terminal sessions both in `worktrees/game-progression-goal/` can run Phase A (reference scan) and Phase B1 (design system options) at the same time once Phase 0 is done. Commits land on the same branch; coordinate by file (A touches `01-reference-scan.md` only; B1 touches `designsystem-options.html` only).
