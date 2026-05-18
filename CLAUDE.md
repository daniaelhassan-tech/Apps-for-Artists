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

Each area has a **permanent worktree directory** at `~/Code/apps-for-artists-worktrees/<area>/`. The directory name never changes. The branch inside it changes with each task.

**How Claude maps a task to an area and worktree:**

1. Read the user's request. Identify which area owns the relevant files (see the Areas table below).
2. Locate the area's worktree: `git worktree list | grep <area>`. If missing, create it: `git worktree add ~/Code/apps-for-artists-worktrees/<area> --detach origin/main`.
3. Check the worktree's current branch: `git -C ~/Code/apps-for-artists-worktrees/<area> branch --show-current`. Empty output means idle (detached HEAD).
4. If **idle**: propose a branch name (`feat/<short>`, `fix/<short>`, etc.) and confirm before creating it. E.g. _"This is a fluid-engine task. I'll create `feat/impasto-depth-cue` — ok?"_
5. If **on a named branch**: ask whether to continue that work or start a fresh branch.
6. Do all work from that area worktree. Commit, push, open PR with a human-readable name.

**`claude/<random>` names are permanently banned** — for worktrees, branches, and PRs. Every branch and worktree that touches this repo must be human-readable and auditable. `claude/*` branches accumulated to 25+ during the pre-2026-05-18 period and required a full audit session to clear; this must not happen again. If Claude Code auto-generates a `claude/<random>` worktree for an isolated background task, delete it and its branch as soon as the task completes — never push to origin.

`main` is always green and always shippable.

## Areas & Worktrees

This repo is organized into **areas** — logical work units that map to one or more package directories. Each currently-active area has a **persistent worktree** at `~/Code/apps-for-artists-worktrees/<area>/`. The canonical vocabulary lives in [CONTEXT.md](./CONTEXT.md) (single source of truth for terms); this section lists where each area's worktree lives and what it owns.

| Area                 | Persistent worktree                                  | Owns                                                                                                                        |
| -------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **color-engine**     | `~/Code/apps-for-artists-worktrees/color-engine`     | `packages/color-engine/`, `packages/paint-data/`                                                                            |
| **color-match-game** | `~/Code/apps-for-artists-worktrees/color-match-game` | `modes/color-match/`                                                                                                        |
| **fluid-engine**     | `~/Code/apps-for-artists-worktrees/fluid-engine`     | `packages/fluid-engine/`                                                                                                    |
| **shell-mobile**     | `~/Code/apps-for-artists-worktrees/shell-mobile`     | `apps/mobile/` (incl. `eas.json`, `app.json`, `metro.config.js`), `packages/game-shell/`                                    |
| **release-eng**      | `~/Code/apps-for-artists-worktrees/release-eng`      | `scripts/`, `docs/store/`, `docs/forbidden-brand-strings.txt`, `.github/workflows/`, `CLAUDE.md`, `CONTEXT.md`, `docs/adr/` |
| _ad-hoc_             | spin up via `git worktree add`                       | Shell-only changes, new-mode scaffolding, isolated fixes                                                                    |
| _future_ shell-web   | `~/Code/apps-for-artists-worktrees/shell-web`        | `apps/web/` + `packages/game-shell/` — when web actually ships                                                              |

### Ownership rules

- **By-location** — a file is owned by the area whose directory contains it. `eas.json` is shell-mobile, not release-eng, even though it's release-relevant. Worktree boundaries follow the filesystem.
- **Cross-area PRs** — default is one PR per area. Cross-area PRs are allowed when changes are tightly coupled (e.g., a `ColorMixer` interface change that must ship with its consumer update). Pick the worktree where the _origin_ of the change lives; acknowledge the cross-area touch in the PR description.
- **Mode worktree lifecycle** — a mode worktree exists while the mode is in active iteration. When the mode ships and stabilizes, `git worktree remove` it. Spin up an ad-hoc worktree for occasional follow-up edits.
- **Registry edits** — a mode is added to `modes/index.ts` only when it has at least an empty rendering screen and one passing smoke test. Half-built modes never appear in `ALL_MODES`.

### Area worktree states

**Idle** — detached HEAD, pointing at latest main. No branch = nothing to clean up. This is the resting state between tasks.

**Active** — on a named `feat/*`, `fix/*`, `chore/*`, or `docs/*` branch. One branch = one PR in progress.

**How Claude works across sessions:**

Claude identifies the area from the task description — _not_ from which directory was opened. Mapping examples: "tune the fluid engine" → `fluid-engine`, "fix the score hint" → `color-match-game`, "update the release notes script" → `release-eng`. Claude then locates the worktree, checks its state, and proposes a branch name before touching any files.

Claude determines state by running `git -C ~/Code/apps-for-artists-worktrees/<area> branch --show-current` at the start of any session. Empty = idle, propose a branch name and confirm. Non-empty = active, ask whether to continue or start fresh.

**Finishing a task:**
After the PR merges, return the worktree to idle:

```bash
cd ~/Code/apps-for-artists-worktrees/<area>
git fetch origin main
git checkout --detach origin/main
git branch -d feat/<finished-task>
```

### Platform divergence

When the color-match-game's UX needs to differ between platforms (mobile vs. web), the divergence lives **in the mode dir**, not in a platform shell. Start with `react-native-web` so the same `ColorMatchScreen.tsx` renders everywhere; when a real UX wall is hit, add a sibling `ColorMatchScreen.web.tsx` next to the existing file. Metro picks the `.native.tsx`; the web bundler picks the `.web.tsx`. The shell never owns gameplay UI. See `docs/adr/0001-platform-divergence-in-mode-dir.md`.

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
