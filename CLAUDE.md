# Apps for Artists — Project Conventions

You are working in a pnpm monorepo that ships a calm, ASMR-style modular color-mixing game for mobile (Android-first via Expo / EAS, iOS later). This file is the source of truth for **how to work** in this repo. The glossary of **what things mean** lives in [CONTEXT.md](./CONTEXT.md) — read it on every session along with this file.

## Read these first

| File                                                                     | Owns                              | When to open                                                                                                                     |
| ------------------------------------------------------------------------ | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| [CLAUDE.md](./CLAUDE.md)                                                 | **Conventions** — how to work     | Every session. The rules of behavior (pnpm, verify, worktrees, branch naming, what to ask).                                      |
| [CONTEXT.md](./CONTEXT.md)                                               | **Glossary** — what things mean   | Every session. Defines every project-specific term (mode, area, shell, staging vs. demo, painting palette, snap-near-mix, etc.). |
| [docs/release/runbook.md](./docs/release/runbook.md)                     | **Release pipeline manual**       | When shipping. Documents the 9-stage `pnpm staging` pipeline, recovery from failures, preview gate.                              |
| [docs/design/designsystem.md](./docs/design/designsystem.md)             | **Design system (locked spec)**   | Before scaffolding any UI. Defines palette tokens, typography (Manrope), spacing, component patterns.                            |
| [docs/design/final-journey.html](./docs/design/final-journey.html)       | **Canonical app journey**         | When designing how a new surface fits into the larger flow.                                                                      |
| [docs/feature-flags.md](./docs/feature-flags.md)                         | **Flag conventions**              | When gating a feature, killing one off, or retiring a flag.                                                                      |
| [docs/ideas.md](./docs/ideas.md)                                         | **Scored idea board**             | When capturing or graduating ideas into plans.                                                                                   |
| [docs/plans/](./docs/plans/)                                             | **Per-goal implementation plans** | When starting a multi-session goal (one `*.md` file per goal).                                                                   |
| [docs/adr/](./docs/adr/)                                                 | **Architecture Decision Records** | When recording _why_ a decision was made. Frozen once merged.                                                                    |
| [docs/testing/engine-bugs.md](./docs/testing/engine-bugs.md)             | **Color-engine bug log**          | When logging engine math/recipe bugs.                                                                                            |
| [docs/dashboard/morning-loop.html](./docs/dashboard/morning-loop.html)   | **Visual workflow guide**         | When you forget where to start.                                                                                                  |
| [docs/dashboard/feature-flags.html](./docs/dashboard/feature-flags.html) | **Live flag toggle preview**      | When QA'ing what's gated by which flag.                                                                                          |
| [docs/dashboard/ideas-board.html](./docs/dashboard/ideas-board.html)     | **Kanban view of ideas**          | When prioritizing or capturing on the fly.                                                                                       |

These docs are **orthogonal**, not duplicates: CLAUDE.md = verbs, CONTEXT.md = nouns, ADRs = frozen past decisions, plans = in-flight work, ideas = unbuilt thoughts, runbook = operations.

## Hard rules (do not violate)

1. **Use pnpm, never npm or yarn.** This is a pnpm workspace; mixing package managers corrupts the lockfile.
2. **Run `pnpm verify` before declaring a task complete.** That runs typecheck + tests across all workspaces. Lint is enforced separately — by the PostToolUse hook on every Edit/Write and by `lint-staged` on every commit — so it isn't repeated in `verify`. If anything fails, the task is not done.
3. **Never commit secrets or credentials.** Keystores, `.env`, Google service files are gitignored. If you generate one, do not stage it.
4. **Don't modify `apps/mobile` or `packages/game-shell` when adding a new game mode.** Modes register themselves — see Architecture.
5. **Conventional Commits.** Format: `feat:`, `fix:`, `chore:`, `refactor:`, `test:`, `docs:`, `ci:`. Optional scope: `feat(color-engine): ...`.
6. **Never delete `apps/staging/website.html`.** It's gitignored anyway, but Dania keeps it on disk as her ongoing test surface. If a build step regenerates it, that's fine; deleting it manually is not.

(Brand-name trademark hygiene is enforced by the `forbidden-strings` CI job at `.github/workflows/ci.yml` against `docs/forbidden-brand-strings.txt`. You don't need to police this in prose — the build fails closed if a forbidden term lands in shipped code.)

## HTML preview is Dania's real testing ground

`pnpm demo` builds `apps/staging/website.html` and serves it. That HTML is the **primary feedback loop** — use it for ~90% of UI work. It renders through `react-native-web`.

**What's invisible in HTML preview:** camera, photo picker, MMKV persistence, IAP, haptics, the real-GPU fluid engine, anything inside `*.native.tsx` / `*.android.tsx` / `*.ios.tsx` files. The web bundler picks `.web.tsx` first, then `.tsx` — never the platform-specific siblings. If a component looks wrong in HTML but the code looks right, check for a `.native.tsx` sibling — that's where the divergence is.

**When HTML isn't enough**, use Expo Go via Metro tunnel (Stage 3 of `pnpm staging`) or an installed preview APK (`eas update --channel preview`). Both require `eas whoami` to match the Expo Go account on the phone. If Expo Go isn't showing the project under "Development servers," that's a phone↔CLI account mismatch or a network mismatch (try `--tunnel`).

## Architecture — the one decision that matters

Game modes are **registered, not imported by the shell.** The shell (`apps/mobile`) iterates over a registry of modes; modes never import shell code. This is what lets future modes (clay, candy, colorblocking) ship without ever touching the shell.

```ts
// modes/index.ts — the ONLY file that changes when adding a mode
import colorMatch from './color-match';
export const ALL_MODES: GameMode<unknown, unknown>[] = [colorMatch];
```

```ts
// apps/mobile/app/home.tsx — never changes, regardless of how many modes exist
import { ALL_MODES } from '@afa/modes';
```

Every mode implements `GameMode<TState, TScore>` from `@afa/game-shell`. If you find yourself wanting to `import` a specific mode anywhere outside `modes/index.ts`, you are doing it wrong. **One sanctioned exception:** photo-paint imports `ColorMatchScreen` from color-match (see ADR-0005). No others.

## Design system — read before adding UI

The locked design system lives at [docs/design/designsystem.md](./docs/design/designsystem.md). It defines the canonical palette tokens (`ink`, `paper`, `accent`, `warm`, etc.), typography (Manrope), spacing, motion, and component patterns. The full app journey reference is [docs/design/final-journey.html](./docs/design/final-journey.html). Both are decided spec, not options — picked 2026-05-21 / 2026-05-22 and frozen.

**Before scaffolding any new UI** — a screen, a card, a button, a modal, a flow:

1. Read `docs/design/designsystem.md` for the tokens and rules.
2. Open `docs/design/final-journey.html` in the Launch preview to see how the surface fits the larger journey.
3. Use the design tokens — never hard-code colors, type sizes, or spacing values.
4. If a needed pattern isn't in the design system, **stop and ask** before inventing one. New patterns go through the design area, not ad-hoc in a mode.

This rule applies to specialists too: `mode-builder` reads the design system before scaffolding screens. The `design` area owns `docs/design/` and `docs/onboarding-flow.md`; changes that introduce new tokens, patterns, or journey beats originate there.

## Repo layout

```
apps/
  mobile/                # The Expo app shell (Expo Router, navigation, IAP, analytics wiring)
  staging/               # Build output for `pnpm demo` (website.html lives here — gitignored)
packages/
  color-engine/          # Pigment mixing math (ColorMixer, SpectralJSMixer, KubelkaMunkMixer). Pure, no React.
  paint-data/            # Curated pigment palette as JSON (generic names, Color Index codes, reflectance curves)
  fluid-engine/          # WebGL hybrid particle-pigment renderer (the visual surface)
  game-shell/            # GameMode contract, ModeHost, MMKV persistence, featureFlags — mode-agnostic shell only
  UI-assets/             # Shared image assets (palette knife PNG, paint tubes, palette.jpg)
modes/
  index.ts               # ALL_MODES registry — the only file that changes when adding a mode
  color-match/           # First GameMode — UI, engine, palette
  photo-paint/           # (planned) Second GameMode — see ADR-0005
worktrees/               # Per-area working copies. Gitignored. One folder per active area.
  color-engine/          # Persistent worktree for the color-engine area
  color-match-game/      # Persistent worktree for the color-match game UI
  fluid-engine/          # Persistent worktree for the WebGL renderer
  shell-mobile/          # Persistent worktree for apps/mobile + packages/game-shell
  release-eng/           # Persistent worktree for scripts/, .github/workflows/, docs/store/
  planning/              # Persistent worktree for CLAUDE.md, CONTEXT.md, docs/adr/, docs/plans/, docs/dashboard/
  design/                # Persistent worktree for docs/design/ + docs/onboarding-flow.md
  photo-paint-game/      # Persistent worktree for the photo-paint mode
  <feat-slug>/           # Ad-hoc worktrees for short-lived feature branches
  <goal-slug>/           # Long-lived goal worktrees on experiment/* branches
.claude/                 # Project-scoped Claude config (subagents, hooks, slash commands)
.github/workflows/       # CI
docs/
  adr/                   # Architecture Decision Records (0001…000N, frozen once merged)
  plans/                 # Per-goal implementation plans (one *.md per multi-session goal)
  release/               # Release runbook, CI contract, privacy policy source, screenshots/
  store/                 # Play Store listing copy, feature graphic assets
  testing/               # engine-bugs.md, fluid-engine-test-plan.md, tester onboarding
  design/                # Locked design system, journey mocks, onboarding flow — owned by the design area
  dashboard/             # HTML dashboards (morning-loop, feature-flags, ideas-board)
  ideas.md               # Scored idea board
  feature-flags.md       # Flag conventions
  forbidden-brand-strings.txt  # CI-enforced trademark blocklist
scripts/                 # Top-level build/release scripts
  release/               # Per-stage scripts for `pnpm staging` (bump, notes, preview, etc.)
```

## Where things live (the findability section)

Frequent searches and where to land first:

| If you're looking for…                                 | Open this                                    |
| ------------------------------------------------------ | -------------------------------------------- |
| Color-match game screen (the UI)                       | `modes/color-match/src/ColorMatchScreen.tsx` |
| Color-match state, reducer, scoring, feedback copy     | `modes/color-match/src/engine/`              |
| Pigment palette + caption rendering                    | `modes/color-match/src/palette.ts`           |
| `GameMode<TState, TScore>` contract                    | `packages/game-shell/src/GameMode.ts`        |
| Feature flag definitions + defaults                    | `packages/game-shell/src/featureFlags.ts`    |
| Mode registry (`ALL_MODES`)                            | `modes/index.ts`                             |
| Persistence (MMKV) + `<ModeHost>`                      | `packages/game-shell/src/`                   |
| Fluid simulation + particle system + paint physics     | `packages/fluid-engine/src/`                 |
| Pigment data (names, CI codes, masstones, reflectance) | `packages/paint-data/src/`                   |
| Color math (Lab/RGB, ΔE2000, mixer)                    | `packages/color-engine/src/`                 |
| Palette-knife asset (transparent-bg PNG)               | `packages/UI-assets/PaletteKnife.png`        |
| Onboarding flow design (stubbed; build-out pending)    | `docs/onboarding-flow.md`                    |
| App shell entry (mounts `<ModeHost>`)                  | `apps/mobile/App.tsx`                        |
| Scored idea board                                      | `docs/ideas.md`                              |
| Per-goal plans                                         | `docs/plans/`                                |
| ADRs (frozen decisions)                                | `docs/adr/`                                  |
| Release pipeline manual                                | `docs/release/runbook.md`                    |
| Engine bug log                                         | `docs/testing/engine-bugs.md`                |
| Visual workflow / morning loop                         | `docs/dashboard/morning-loop.html`           |
| Feature flag live preview                              | `docs/dashboard/feature-flags.html`          |
| Drag-and-drop ideas Kanban                             | `docs/dashboard/ideas-board.html`            |
| Design system (palette, typography, components)        | `docs/design/designsystem.md`                |
| Canonical app journey mock                             | `docs/design/final-journey.html`             |
| Onboarding flow design                                 | `docs/onboarding-flow.md`                    |

## Package naming

All workspace packages use the `@afa/` scope (Apps for Artists). The scope is unpublished — `"private": true` on every package — but the scoping prevents accidental npm publish.

## Workflow loop

This is the day-to-day in plain English. The visual version is [docs/dashboard/morning-loop.html](./docs/dashboard/morning-loop.html).

### Morning: three questions

1. **What do I want to do?**
   - Look at main → `pnpm demo`, open the HTML.
   - Build a specific thing → start a new feature (next section).
   - Ship what's on main → `pnpm demo` to sanity-check, then `pnpm staging`.
   - No idea / brain fog → open [docs/dashboard/ideas-board.html](./docs/dashboard/ideas-board.html), pick from "Up next."

2. **Which folder do I work in?** Each _area_ of code has its own persistent worktree. Pick the one that owns the files you'll touch (see Areas table below).

3. **Am I starting fresh or continuing?**
   ```bash
   cd worktrees/<area>
   git branch --show-current
   ```
   Empty output = idle, start fresh. Non-empty = in-flight; continue, or `git checkout --detach origin/main` to start a new branch.

### The loop, once you're working

1. Edit code. A `PostToolUse` hook runs `tsc --noEmit` + `eslint` on every save. Fix errors as they appear.
2. `pnpm verify` before saying "done." (~30s. Typecheck + tests across all packages.)
3. `git commit -m "feat(area): short description"` — Conventional Commits.
4. `git push -u origin feat/<slug>` then `gh pr create`.
5. After merge, return the worktree to idle:
   ```bash
   git fetch origin main
   git checkout --detach origin/main
   git branch -d feat/<slug>
   ```

### Starting a new feature — examples

| You say…                                 | What happens                                                                                                                                                                   |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| "Add a new game mode (e.g., watercolor)" | Invoke `mode-builder` subagent. Scaffolds `modes/watercolor/` against the `GameMode` contract + adds one line to `modes/index.ts`. Branch: `feat/watercolor-mode-scaffold`.    |
| "Fix the score-hint wording"             | `cd worktrees/color-match-game`, edit `modes/color-match/src/engine/feedback.ts`, branch `fix/score-hint-wording`. Pure text, no math.                                         |
| "Add a pigment (e.g., Cerulean Blue)"    | `cd worktrees/color-engine`, invoke `pigment-engine` subagent — it knows the reflectance data format. Branch: `feat/add-cerulean`.                                             |
| "Record a decision"                      | `cd worktrees/planning`. Next ADR number under `docs/adr/`. Frozen once merged — write ADR-0007 to supersede ADR-0006 if you change your mind.                                 |
| "Flip a flag for myself to QA"           | Tap version label 5× in Settings → toggle in dev panel. Persists to MMKV per device, no PR. For _everyone_: edit `DEFAULT_FLAGS` in `packages/game-shell/src/featureFlags.ts`. |
| "Ship what's on main"                    | From anywhere: `pnpm demo` to verify HTML, then `pnpm staging`. Resume after failure with `pnpm staging:resume`.                                                               |

### Logging a bug (practical)

- **Engine bug** (math, ΔE, recipes): say _"log this engine bug: …"_ mid-session. The assistant appends a dated row to `docs/testing/engine-bugs.md` without leaving your current branch. No chat switch needed.
- **UX/gameplay bug you'll fix today:** skip the log. Open `worktrees/color-match-game` (or wherever it lives), branch `fix/<short>`, fix, PR. Time-to-PR < 30 min.
- **Bug you spotted but won't fix soon:** open [docs/dashboard/ideas-board.html](./docs/dashboard/ideas-board.html), add a card with type=`bug` to Backlog.

One chat per branch is the cleanest pattern. Don't keep a single chat alive across many days — context loses fidelity through compaction.

### Capturing an idea mid-session

Don't context-switch. Just say _"capture idea: <one-line>"_. The assistant will:

1. Append a row to `docs/ideas.md`.
2. Score conservatively against the four-axis rubric (value / addictive / ASMR / cost).
3. Continue your actual task immediately.

The ideas board can be reordered visually without commits — state persists in browser `localStorage`. Ideas graduate from the board into `docs/plans/<slug>.md` only when committing build cycles.

### Branch management — default rules

- **One branch = one PR = one area.** Default.
- **Cross-area PRs allowed** when changes are tightly coupled (e.g., a `ColorMixer` interface change + its consumer). Acknowledge in the PR description.
- **Don't keep a branch >5 days.** Rebases get painful. Land partial work behind a feature flag (default off) if you need to ship in slices.
- **Branch prefixes:** `feat/` `fix/` `chore/` `docs/` `refactor/` `test/` `ci/` for work that intends to merge. `experiment/<slug>` for long-lived exploration that may not merge.
- **Never** `claude/<anything>`. Never adjective-noun-hex (e.g., `recursing-bell-f38b78`). A `PreToolUse` hook blocks these.

### Shipping

- `pnpm demo` — preview main locally before any release. Builds `apps/staging/website.html` and starts Expo Go dev server. Re-invoking kills the prior dev server.
- `pnpm staging` — the 9-stage Play release pipeline. See [docs/release/runbook.md](./docs/release/runbook.md) — never re-derive. Use `pnpm staging --minor` / `--major` for non-patch bumps, `pnpm staging:resume` after a mid-pipeline failure, `pnpm staging:<stage>` to re-run one stage.

Always run `pnpm demo` first and confirm the preview looks right before `pnpm staging`.

## Quality gates (autonomous loop)

- **On every Edit/Write** to a `.ts`/`.tsx` file: a `PostToolUse` hook runs `tsc --noEmit` and `eslint` on changed files. Fix errors immediately.
- **On every `git commit`**: a `pre-commit` hook (husky) runs `lint-staged` (prettier + eslint on staged files).
- **Before declaring a task done**: run `pnpm verify`. Don't say "done" until it passes.
- **On every PR**: CI runs full verify + a staging HTML smoke test + forbidden-brand-string scan. See [docs/release/ci-contract.md](./docs/release/ci-contract.md). PRs cannot merge with failing CI.

If a check fails, fix it. Don't disable the hook. Don't `--no-verify`. The user has explicitly asked for these gates to be strict.

## Subagents available (in `.claude/agents/`)

Project-scoped specialists. Use them via the Agent tool with `subagent_type: <name>`.

- `mode-builder` — scaffolds a new game mode against the `GameMode` contract. Use when adding a new mode.
- `pigment-engine` — owns `packages/color-engine`. Knows K–M math, ΔE2000, spectral data. Use for any color-math change.
- `store-readiness` — pre-launch audit (privacy policy, data safety, content rating, target API level, screenshots). Use before Play Console submission.
- `test-fixer` — given failing test output, reads source, proposes minimal fix.
- `reviewer` — reviews PR diffs before requesting your approval. Catches obvious issues.

**General orchestration agents** (`chief`, `julia`, `priya`, `pax`) live globally at `~/.claude/agents/`. They aren't actively used in this project. If you feel overwhelmed and want orientation, dispatch `chief` ("what's in flight?", "morning queue"); otherwise the project-scoped agents above cover the common cases.

## Areas & Worktrees

This repo is organized into **areas** — logical work units that map to one or more package directories. Each currently-active area has a **persistent worktree** at `worktrees/<area>/`. The canonical vocabulary lives in [CONTEXT.md](./CONTEXT.md); this section maps area → worktree → owned files.

| Area                 | Persistent worktree          | Owns                                                                                     |
| -------------------- | ---------------------------- | ---------------------------------------------------------------------------------------- |
| **color-engine**     | `worktrees/color-engine`     | `packages/color-engine/`, `packages/paint-data/`                                         |
| **color-match-game** | `worktrees/color-match-game` | `modes/color-match/`                                                                     |
| **fluid-engine**     | `worktrees/fluid-engine`     | `packages/fluid-engine/`                                                                 |
| **shell-mobile**     | `worktrees/shell-mobile`     | `apps/mobile/` (incl. `eas.json`, `app.json`, `metro.config.js`), `packages/game-shell/` |
| **release-eng**      | `worktrees/release-eng`      | `scripts/`, `docs/store/`, `docs/forbidden-brand-strings.txt`, `.github/workflows/`      |
| **planning**         | `worktrees/planning`         | `CLAUDE.md`, `CONTEXT.md`, `docs/adr/`, `docs/plans/`, `docs/dashboard/`                 |
| **design**           | `worktrees/design`           | `docs/design/`, `docs/onboarding-flow.md` — locked design system, journey, onboarding    |
| **photo-paint-game** | `worktrees/photo-paint-game` | `modes/photo-paint/` (active iteration)                                                  |
| _ad-hoc feature_     | `worktrees/<feat-slug>`      | Shell-only changes, new-mode scaffolding, isolated fixes. Removed at merge.              |
| _goal (long-lived)_  | `worktrees/<goal-slug>`      | Multi-session exploration on an `experiment/<slug>` branch.                              |

### Ownership rules

- **By-location** — a file is owned by the area whose directory contains it. `eas.json` is shell-mobile, not release-eng, even though it's release-relevant. Worktree boundaries follow the filesystem.
- **Planning is shared, not parallel** — `CLAUDE.md`, `CONTEXT.md`, `docs/adr/`, `docs/plans/`, and `docs/dashboard/` belong to the **planning** area. Any other worktree that needs the latest planning state pulls main; no worktree edits these files locally. There is **never** more than one in-flight branch modifying these files. If a planning-doc change becomes necessary mid-feature in another worktree, finish the feature first, then open a planning PR — do not duplicate the change across two branches.
- **Design is also shared, not parallel** — `docs/design/` and `docs/onboarding-flow.md` belong to the **design** area. Same rule as planning: never edit from another worktree. Design changes that force code changes (e.g., a new palette token consumed by a mode) ship as a cross-area PR originating from the design worktree.
- **Cross-area PRs** — default is one PR per area. Cross-area PRs are allowed when changes are tightly coupled. Pick the worktree where the _origin_ of the change lives; acknowledge the cross-area touch in the PR description. A `PreToolUse` hook (`.claude/scripts/check-area-ownership.sh`) warns when an Edit/Write touches files outside the current worktree's owned paths.
- **Mode worktree lifecycle** — a mode worktree exists while the mode is in active iteration. When the mode ships and stabilizes, `git worktree remove` it. Spin up an ad-hoc worktree for occasional follow-up edits.
- **Registry edits** — a mode is added to `modes/index.ts` only when it has at least an empty rendering screen and one passing smoke test. Half-built modes never appear in `ALL_MODES`.

### Worktree path rules

**Allowed paths:**

- Area worktrees: `worktrees/<area>/` — persistent; one per active area.
- Goal worktrees: `worktrees/<goal-slug>/` — long-lived exploration on `experiment/<slug>` branches.
- Ad-hoc feature worktrees: `worktrees/<feat-slug>/` — removed after merge.

**Permanently banned:**

- `.claude/worktrees/*` — Claude's harness-spawned isolation worktrees. Banned because Dania can't audit her own work when it lives there.
- Sibling-of-repo paths like `~/Code/apps-for-artists-worktrees/` — replaced by the in-repo `worktrees/` directory.
- Auto-generated random names: `claude/<random>`, adjective-noun-hex slugs.

**Never use `isolation: "worktree"` on Agent calls.** Sub-agents work in the same area worktree as the parent. If isolation is needed for safety, create a named ad-hoc worktree at `worktrees/<sensible-slug>/` first.

### Enforcement

`.claude/scripts/check-worktree-location.sh` (a `PreToolUse` hook on Bash / Edit / Write / MultiEdit) blocks tool calls from banned worktree paths and from banned branch names. If accumulated random-named worktrees need cleanup, run:

```bash
.claude/scripts/triage-worktrees.sh
```

The script walks each non-conforming worktree, shows dirty files + unpushed commits, and prompts: recover, discard, or skip. Use it whenever the random-name worktrees pile up.

### Branch naming

- `feat/<slug>` `fix/<slug>` `chore/<slug>` `docs/<slug>` `refactor/<slug>` `test/<slug>` `ci/<slug>` — standard work branches that intend to merge.
- `experiment/<slug>` — **live branches** for long-lived exploratory work that may or may not merge. Distinct from the `experiment/<name>` **tag** convention used for archived dead branches (see CONTEXT.md).
- Never `claude/<anything>`. Never a random adjective-noun-hex slug.

### Platform divergence

When a mode's UX needs to differ between platforms, the divergence lives **in the mode dir**, not in a platform shell.

- **Mobile vs. web:** start with `react-native-web` so the same `ColorMatchScreen.tsx` renders everywhere. When a wall is hit, add a sibling `.web.tsx`. The web bundler picks `.web.tsx`; Metro picks anything else.
- **iOS vs. Android:** Metro resolves `.ios.tsx` → `.native.tsx` → `.tsx` on iOS and `.android.tsx` → `.native.tsx` → `.tsx` on Android. Add `.ios.tsx` / `.android.tsx` siblings only when a real wall is hit. The `shell-mobile` area stays **one Expo app** that builds for both — never split into `shell-ios` / `shell-android`.

See `docs/adr/0001-platform-divergence-in-mode-dir.md`. The shell never owns gameplay UI.

`main` is always green and always shippable. Manual worktree audit when needed: `git worktree list`.

## Things you do NOT need to ask before doing

- Adding a new package under `packages/` or `modes/` following existing patterns.
- Adding tests for code you wrote.
- Bumping a dev dependency to fix a known issue.
- Refactoring within a single package as long as the public exports don't change.
- Capturing an idea into `docs/ideas.md` mid-session.
- Logging an engine bug into `docs/testing/engine-bugs.md` mid-session.

## Things you DO need to ask before doing

- Changing the `GameMode` contract (`packages/game-shell/src/GameMode.ts`).
- Adding a runtime dependency over ~50KB.
- Touching anything in `apps/mobile/App.tsx` (the shell mount) or the mode registry beyond adding modes.
- Modifying store-listing copy, privacy policy, or anything that ships to users.
- Changing CI gates or pre-commit hooks.
- Editing `DEFAULT_FLAGS` (a flag flip ships to everyone — discuss the rollout first).
- Retiring a feature flag (verify the 30-days-on-no-issues condition first).

## Useful commands

```
pnpm install              # Install all workspace deps
pnpm verify               # typecheck + lint + test (use this constantly)
pnpm -F @afa/color-engine test       # Run tests in one package
pnpm -F mobile start                  # Start Expo dev server
pnpm -F mobile android                # Build + run on connected Android device
```

## Build scripts — trigger phrases

Two top-level scripts. **Never re-derive what they do — delegate to the runbook.**

- **`pnpm demo`** (`scripts/build-demo.mjs`) — builds `apps/staging/website.html` and starts the Expo Go dev server. Re-invoking kills the prior dev server. **Trigger when the user says:** "build a demo," "build a preview off main," "run the staging demo," "show me main," "what does main look like right now," "rebuild the demo."
- **`pnpm staging`** (`scripts/build-staging.mjs` → `scripts/release/*`) — the **9-stage Play release pipeline**: `bump → notes → preview (y/N gate) → build → submit → promote → notes-push → tag → screenshot`. State is checkpointed in `.release-state.json` so failures resume cleanly. Full detail in [docs/release/runbook.md](./docs/release/runbook.md). **Trigger when the user says:** "build to staging," "build the APK," "ship to internal track," "build the production candidate," "build for Play Store."

Variants: `pnpm staging --minor`, `pnpm staging --major`, `pnpm staging:resume`, `pnpm staging:<stage>`, `pnpm staging:status -- --version-code <vc>`. Prerequisites and credentials live in the runbook.
