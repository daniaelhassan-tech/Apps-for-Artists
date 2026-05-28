# Apps for Artists — Project Conventions

You are working in a pnpm monorepo that ships a calm, ASMR-style modular color-mixing game for mobile (Android-first via Expo / EAS, iOS later). This file is the source of truth for how to work in this repo. Read it on every session.

## What this repo is

- An **umbrella monorepo** for current and future artist-focused mobile apps.
- First app: a color-match mode where users mix a target color from a palette of real pigments (named generically, e.g., "Phthalo Blue (PB15)") and get a perceptual-distance score.
- Future modes (clay/nerikomi, candy extrusion, photo colorblocking) plug into the same `GameMode` contract — see "Architecture" below.
- Owned by Forebuilder LLC. Public app name is TBD; the **repo and umbrella name is "Apps for Artists" / `apps-for-artists`**.

## Hard rules (do not violate)

1. **Use pnpm, never npm or yarn.** This is a pnpm workspace; mixing package managers corrupts the lockfile.
2. **Run `pnpm verify` before declaring a task complete.** That runs typecheck + tests across all workspaces. Lint is enforced separately — by the PostToolUse hook on every Edit/Write and by `lint-staged` on every commit — so it isn't repeated in `verify`. If anything fails, the task is not done.
3. **Never commit secrets or credentials.** Keystores, `.env`, Google service files are gitignored. If you generate one, do not stage it.
4. **Don't modify `apps/mobile` or `packages/game-shell` when adding a new game mode.** Modes register themselves — see Architecture.
5. **Conventional Commits.** Format: `feat:`, `fix:`, `chore:`, `refactor:`, `test:`, `docs:`, `ci:`. Optional scope: `feat(color-engine): ...`.

(Brand-name trademark hygiene is enforced by the `forbidden-strings` CI
job at `.github/workflows/ci.yml` against `docs/forbidden-brand-strings.txt`.
You don't need to police this in prose — the build fails closed if a
forbidden term lands in shipped code.)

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

Every mode implements `GameMode<TState, TScore>` from `@afa/game-shell`. If you find yourself wanting to `import` a specific mode anywhere outside `modes/index.ts`, you are doing it wrong.

## Repo layout

```
apps/mobile/             # The Expo app shell (Expo Router, navigation, IAP, analytics wiring)
packages/
  color-engine/          # Pigment mixing math (ColorMixer interface, SpectralJSMixer, KubelkaMunkMixer). Pure, no React.
  paint-data/            # Curated pigment palette as JSON (generic names, Color Index codes, reflectance curves)
  fluid-engine/          # WebGL hybrid particle-pigment renderer (the visual surface)
  game-shell/            # GameMode contract, ModeHost, MMKV persistence — mode-agnostic shell only
  UI-assets/             # Shared image assets (palette knife PNG, future icons)
modes/
  index.ts               # ALL_MODES registry — the only file that changes when adding a mode
  color-match/           # First GameMode — UI (ColorMatchScreen.tsx), engine (state/reducer/scoring/feedback), palette
.claude/                 # Project-scoped Claude config (subagents, hooks, slash commands)
.github/workflows/       # CI
docs/                    # ADRs, mode contract spec, store-listing copy, privacy policy source, onboarding-flow.md
```

## Where things live (the findability section)

Frequent searches and where to land first:

| If you're looking for…                                 | Open this                                    |
| ------------------------------------------------------ | -------------------------------------------- |
| Color-match game screen (the UI)                       | `modes/color-match/src/ColorMatchScreen.tsx` |
| Color-match state, reducer, scoring, feedback copy     | `modes/color-match/src/engine/`              |
| Pigment palette + caption rendering                    | `modes/color-match/src/palette.ts`           |
| `GameMode<TState, TScore>` contract                    | `packages/game-shell/src/GameMode.ts`        |
| Mode registry (`ALL_MODES`)                            | `modes/index.ts`                             |
| Persistence (MMKV) + `<ModeHost>`                      | `packages/game-shell/src/`                   |
| Fluid simulation + particle system + paint physics     | `packages/fluid-engine/src/`                 |
| Pigment data (names, CI codes, masstones, reflectance) | `packages/paint-data/src/`                   |
| Color math (Lab/RGB, ΔE2000, mixer)                    | `packages/color-engine/src/`                 |
| Palette-knife asset (transparent-bg PNG)               | `packages/UI-assets/PaletteKnife.png`        |
| Onboarding flow design (stubbed; build-out pending)    | `docs/onboarding-flow.md`                    |
| App shell entry (mounts `<ModeHost>`)                  | `apps/mobile/App.tsx`                        |

## Package naming

All workspace packages use the `@afa/` scope (Apps for Artists). Example: `@afa/color-engine`, `@afa/mode-color-match`. The scope is unpublished — `"private": true` on every package — but the scoping prevents accidental npm publish.

## Subagents available (in `.claude/agents/`)

- `mode-builder` — scaffolds a new game mode against the `GameMode` contract. Use when adding clay, candy, colorblocking, etc.
- `pigment-engine` — owns `packages/color-engine`. Knows K–M math, ΔE2000, spectral data. Use for any color-math change.
- `store-readiness` — pre-launch audit (privacy policy, data safety, content rating, target API level, screenshots). Use before Play Console submission.
- `test-fixer` — given failing test output, reads source, proposes minimal fix.
- `reviewer` — reviews PR diffs before requesting your approval. Catches obvious issues.

Use them via the Agent tool with `subagent_type: <name>`.

## Quality gates (autonomous loop)

- **On every Edit/Write** to a `.ts`/`.tsx` file: a `PostToolUse` hook runs `tsc --noEmit` and `eslint` on changed files. Fix errors immediately.
- **On every `git commit`**: a `pre-commit` hook (husky) runs `lint-staged` (prettier + eslint on staged files).
- **Before declaring a task done**: run `pnpm verify`. Don't say "done" until it passes.
- **On every PR**: CI runs full verify + EAS preview build. PRs cannot merge with failing CI.

If a check fails, fix it. Don't disable the hook. Don't `--no-verify`. The user has explicitly asked for these gates to be strict.

## Worktrees

**All worktrees live at `/Users/dania/Code/apps-for-artists/worktrees/<sensible-name>/`** — that is, inside this repo's root, in a top-level `worktrees/` directory (gitignored), named for the work. The directory name is the human-readable slug of the work (the area, the goal, or the feature). The branch inside it changes with each task.

### Path conventions — what is allowed and what is banned

**Allowed:**

- Area worktrees: `worktrees/<area>/` — e.g. `worktrees/color-engine/`, `worktrees/fluid-engine/`. Persistent; one per active area.
- Goal worktrees (multi-session exploration): `worktrees/<goal-slug>/` — e.g. `worktrees/game-progression-goal/`. Tied to a long-lived `experiment/<slug>` branch.
- Ad-hoc feature worktrees: `worktrees/<feat-slug>/` — e.g. `worktrees/per-axis-delta-api/`. Removed after merge.

**Permanently banned:**

- Any path under `.claude/worktrees/` — never. Claude cannot audit what it cannot find, and Dania has been unable to locate her own in-flight work because of this.
- Any sibling directory like `~/Code/apps-for-artists-worktrees/` — replaced by the in-repo `worktrees/` directory.
- Auto-generated random names: `claude/<random>`, `eloquent-germain-<hex>`, `mystifying-euclid-<hex>`, any adjective-noun-hex slug. These pre-2026-05-20 accumulated to 25+ random-name branches and 13+ random-name worktrees and made the repo impossible to audit. **Never again.**

### Branch naming

- `feat/<slug>`, `fix/<slug>`, `chore/<slug>`, `docs/<slug>`, `refactor/<slug>`, `test/<slug>`, `ci/<slug>` — standard work branches that intend to merge.
- `experiment/<slug>` — **live branches** for long-lived exploratory work that may or may not merge. Distinct from the `experiment/<name>` _tag_ convention used for archived dead branches (see CONTEXT.md): live branches with the `experiment/` prefix are distinguished by being branches, not tags.
- Never `claude/<anything>`. Never a random adjective-noun-hex slug.

### How Claude maps a task to a worktree

1. Read the user's request. Identify which area owns the relevant files (see the Areas table below), or whether the work is a goal (multi-session exploration) or a one-off ad-hoc feature.
2. Locate the worktree: `git worktree list | grep <slug>`. If missing, create it at the correct path from the repo root:
   - `git worktree add worktrees/<slug> -b <branch-prefix>/<slug> origin/main`
3. Check the worktree's current branch: `git -C worktrees/<slug> branch --show-current`. Empty output means idle (detached HEAD).
4. If **idle**: propose a branch name (`feat/<short>`, `fix/<short>`, etc.) and confirm before creating it.
5. If **on a named branch**: ask whether to continue that work or start a fresh branch.
6. Do all work from that worktree. Commit, push, open PR with a human-readable name.

### Never use `isolation: "worktree"` on Agent calls

The `Agent` tool accepts an `isolation: "worktree"` parameter that auto-spawns
`.claude/worktrees/<random>/` for the sub-agent. **Never pass this in this
project.** Sub-agents should work in the same area worktree as the parent
session. If a sub-agent needs an isolated copy for safety, create a named
ad-hoc worktree at `worktrees/<sensible-slug>/` first and `cd` into it from
within the agent.

If the harness or FleetView UI defaults to isolation, that default needs to be
turned off at the harness level — the project hooks can only block usage after
the fact, not prevent the spawn.

### Enforcement (automatic)

The ban is mechanically enforced by `.claude/scripts/check-worktree-location.sh`,
a `PreToolUse` hook on Bash / Edit / Write / MultiEdit. Any tool call from a
banned worktree path (`.claude/worktrees/*` or `apps-for-artists-worktrees/*`)
is blocked with an error explaining how to migrate. Any tool call from an
in-repo worktree on a banned branch name (`claude/*` or adjective-noun-hex) is
also blocked. The user no longer has to audit by hand.

If the Claude Code harness auto-spawns an isolation worktree under
`.claude/worktrees/<random>/`, the first tool call there will fail. Recover by
either pushing the work to a `feat/<slug>` branch in the appropriate area
worktree, or removing the throwaway worktree.

Manual audit, when needed:

```bash
git worktree list
```

`main` is always green and always shippable.

### Triage queue for the 9 random-named worktrees with real work

As of 2026-05-27 there are nine random-named worktrees under `.claude/worktrees/`
that still hold real uncommitted or unpushed work (e.g., `feat/fluid-color-match`
is 10 commits ahead of main). Walking through these requires you in the loop —
no auto-decisions are safe. Run when ready:

```bash
.claude/scripts/triage-worktrees.sh
```

The script shows each worktree's dirty files and unpushed commits, then prompts:
recover (push branch to origin), discard (reset + remove), or skip.

## Areas & Worktrees

This repo is organized into **areas** — logical work units that map to one or more package directories. Each currently-active area has a **persistent worktree** at `worktrees/<area>/`. The canonical vocabulary lives in [CONTEXT.md](./CONTEXT.md) (single source of truth for terms); this section lists where each area's worktree lives and what it owns.

| Area                 | Persistent worktree          | Owns                                                                                                                                |
| -------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| **color-engine**     | `worktrees/color-engine`     | `packages/color-engine/`, `packages/paint-data/`                                                                                    |
| **color-match-game** | `worktrees/color-match-game` | `modes/color-match/`                                                                                                                |
| **fluid-engine**     | `worktrees/fluid-engine`     | `packages/fluid-engine/`                                                                                                            |
| **shell-mobile**     | `worktrees/shell-mobile`     | `apps/mobile/` (incl. `eas.json`, `app.json`, `metro.config.js`), `packages/game-shell/`                                            |
| **release-eng**      | `worktrees/release-eng`      | `scripts/`, `docs/store/`, `docs/forbidden-brand-strings.txt`, `.github/workflows/`                                                 |
| **planning**         | `worktrees/planning`         | `CLAUDE.md`, `CONTEXT.md`, `docs/adr/`, `docs/plans/` — the cross-cutting planning and convention surface that any area may consult |
| _ad-hoc feature_     | `worktrees/<feat-slug>`      | Shell-only changes, new-mode scaffolding, isolated fixes. Removed at merge.                                                         |
| _goal (long-lived)_  | `worktrees/<goal-slug>`      | Multi-session exploration on an `experiment/<slug>` branch. e.g. `worktrees/game-progression-goal/`.                                |
| _future_ shell-web   | `worktrees/shell-web`        | `apps/web/` + `packages/game-shell/` — when web actually ships                                                                      |

### Ownership rules

- **By-location** — a file is owned by the area whose directory contains it. `eas.json` is shell-mobile, not release-eng, even though it's release-relevant. Worktree boundaries follow the filesystem.
- **Planning is shared, not parallel** — `CLAUDE.md`, `CONTEXT.md`, and `docs/adr/` belong to the **planning** area. Any other worktree that needs the latest planning state pulls main; no worktree edits these files locally. There is **never** more than one in-flight branch modifying these files. If a planning-doc change becomes necessary mid-feature in another worktree, finish the feature first, then open a planning PR from the planning worktree — do not duplicate the change across two branches.
- **Cross-area PRs** — default is one PR per area. Cross-area PRs are allowed when changes are tightly coupled (e.g., a `ColorMixer` interface change that must ship with its consumer update). Pick the worktree where the _origin_ of the change lives; acknowledge the cross-area touch in the PR description. A `PreToolUse` hook (`.claude/scripts/check-area-ownership.sh`) emits a warning whenever an Edit / Write / MultiEdit touches a file outside the current worktree's owned paths — the warning is a prompt to either justify the cross-area touch in the PR or split it into a separate PR from the owning worktree.
- **Mode worktree lifecycle** — a mode worktree exists while the mode is in active iteration. When the mode ships and stabilizes, `git worktree remove` it. Spin up an ad-hoc worktree for occasional follow-up edits.
- **Registry edits** — a mode is added to `modes/index.ts` only when it has at least an empty rendering screen and one passing smoke test. Half-built modes never appear in `ALL_MODES`.

### Area worktree states

**Idle** — detached HEAD, pointing at latest main. No branch = nothing to clean up. This is the resting state between tasks.

**Active** — on a named `feat/*`, `fix/*`, `chore/*`, or `docs/*` branch. One branch = one PR in progress.

**How Claude works across sessions:**

Claude identifies the area from the task description — _not_ from which directory was opened. Mapping examples: "tune the fluid engine" → `fluid-engine`, "fix the score hint" → `color-match-game`, "update the release notes script" → `release-eng`. Claude then locates the worktree, checks its state, and proposes a branch name before touching any files.

Claude determines state by running `git -C worktrees/<area> branch --show-current` from the repo root at the start of any session. Empty = idle, propose a branch name and confirm. Non-empty = active, ask whether to continue or start fresh.

**Finishing a task:**
After the PR merges, return the worktree to idle:

```bash
cd /Users/dania/Code/apps-for-artists/worktrees/<area>
git fetch origin main
git checkout --detach origin/main
git branch -d feat/<finished-task>
```

### Platform divergence

When a mode's UX needs to differ between platforms, the divergence lives **in the mode dir**, not in a platform shell. Two axes:

- **Mobile vs. web:** start with `react-native-web` so the same `ColorMatchScreen.tsx` renders everywhere; when a wall is hit, add a sibling `.web.tsx`. The web bundler picks `.web.tsx`; Metro picks anything else.
- **iOS vs. Android (within mobile):** Metro resolves `.ios.tsx` → `.native.tsx` → `.tsx` on iOS and `.android.tsx` → `.native.tsx` → `.tsx` on Android. Add an `.ios.tsx` or `.android.tsx` sibling only when a real platform wall is hit; most modes never need either. The `shell-mobile` area stays **one Expo app** that builds for both — never split into `shell-ios` / `shell-android`. iOS- and Android-specific configuration (bundle IDs, permissions, build profiles) lives side by side in `apps/mobile/app.json` and `apps/mobile/eas.json`.

The shell never owns gameplay UI. See `docs/adr/0001-platform-divergence-in-mode-dir.md`.

## Things you do NOT need to ask before doing

- Adding a new package under `packages/` or `modes/` following existing patterns.
- Adding tests for code you wrote.
- Bumping a dev dependency to fix a known issue.
- Refactoring within a single package as long as the public exports don't change.

## Things you DO need to ask before doing

- Changing the `GameMode` contract (`packages/game-shell/src/GameMode.ts`).
- Adding a runtime dependency over ~50KB.
- Touching anything in `apps/mobile/App.tsx` (the shell mount) or the mode registry beyond adding modes.
- Modifying store-listing copy, privacy policy, or anything that ships to users.
- Changing CI gates or pre-commit hooks.

## Useful commands

```
pnpm install              # Install all workspace deps
pnpm verify               # typecheck + lint + test (use this constantly)
pnpm -F @afa/color-engine test       # Run tests in one package
pnpm -F mobile start                  # Start Expo dev server
pnpm -F mobile android                # Build + run on connected Android device
```

## Build scripts (use these — don't re-derive)

- **`pnpm demo`** (`scripts/build-demo.mjs`) — "build a demo off main." Produces `apps/staging/website.html` and starts the Expo Go dev server tagged to `forebuilder/ultramarine`. Re-invoking `pnpm demo` kills the prior dev server and replaces it. Trigger when the user says any of: "build a demo," "build a preview off main," "run the staging demo," "show me main," "what does main look like right now," "rebuild the demo."
- **`pnpm staging`** (`scripts/build-staging.mjs`) — "build the app and ship it." Runs the full release cycle end-to-end: EAS cloud build (production profile, AAB) → `eas submit` to Play **internal** testing track → promote the same AAB to Play **closed** testing (alpha) track → push auto-generated release notes to both tracks. Trigger when the user says any of: "build to staging," "build the APK," "build the updated APK and push to store," "build for Play Store internal," "ship to internal track," "build the production candidate." Closed testing also gets the build so the 14-day / 12-tester pre-production clock keeps running automatically.

Always run `pnpm demo` first and confirm the verification checklist passes before running `pnpm staging`.

### Prerequisites for `pnpm staging`

- `eas` CLI logged into an account with access to `forebuilder/ultramarine`.
- `gh` CLI authenticated (release notes are drafted from PR titles merged to main).
- `GOOGLE_SERVICE_ACCOUNT_KEY_PATH` env var pointing to a Google Play API service account JSON (Release Manager role on the app). Add to your shell config:
  ```
  export GOOGLE_SERVICE_ACCOUNT_KEY_PATH=~/.config/eas/play-ultramarine.json
  ```

### Release notes source for `pnpm staging`

- Default: `scripts/generate-release-notes.mjs` drafts notes from the last 15 merged PRs to main (filtered to feat/fix/perf/refactor titles, capped at 500 chars per Play's per-locale limit).
- Override: create `RELEASE_NOTES.md` at repo root with the exact text you want. The script uses it verbatim if present.

### Helper scripts in `scripts/`

- `scripts/update-play-release-notes.mjs` — pushes release notes to a Play track release (used post-submit to attach notes to the internal-track release that `eas submit` creates).
- `scripts/promote-to-track.mjs` — copies a versionCode (same AAB) onto a different Play track. Used to promote internal→alpha.
- `scripts/generate-release-notes.mjs` — drafts release notes from merged PR titles.

All three are pure Node (no npm deps); each authenticates against the Android Publisher API via a JWT signed with the service account's RSA key. Safe to invoke standalone if you ever need to re-push notes or re-promote without rebuilding.
