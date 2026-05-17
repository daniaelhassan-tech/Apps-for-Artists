# Apps for Artists — Project Conventions

You are working in a pnpm monorepo that ships a calm, ASMR-style modular color-mixing game for mobile (Android-first via Expo / EAS, iOS later). This file is the source of truth for how to work in this repo. Read it on every session.

## What this repo is

- An **umbrella monorepo** for current and future artist-focused mobile apps.
- First app: a color-match mode where users mix a target color from a palette of real pigments (named generically, e.g., "Phthalo Blue (PB15)") and get a perceptual-distance score.
- Future modes (clay/nerikomi, candy extrusion, photo colorblocking) plug into the same `GameMode` contract — see "Architecture" below.
- Owned by Forebuilder LLC. Public app name is TBD; the **repo and umbrella name is "Apps for Artists" / `apps-for-artists`**.

## Hard rules (do not violate)

1. **Use pnpm, never npm or yarn.** This is a pnpm workspace; mixing package managers corrupts the lockfile.
2. **Run `pnpm verify` before declaring a task complete.** That runs typecheck + lint + tests. If anything fails, the task is not done.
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
  game-shell/            # GameMode contract, mode registry types, shared scoring/save infra
  ui-paint/              # Shared Skia/Reanimated paint-blob, palette, canvas components
  audio/                 # ASMR sound system (expo-av wrapper)
modes/
  color-match/           # First GameMode plugin
.claude/                 # Project-scoped Claude config (subagents, hooks, slash commands)
.github/workflows/       # CI
docs/                    # ADRs, mode contract spec, store-listing copy, privacy policy source
```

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

For any task longer than a single small edit, create a git worktree at `~/Code/apps-for-artists-worktrees/<branch>`. Branch naming: `feat/<short>`, `fix/<short>`, `chore/<short>`. One PR per worktree, squash-merged into `main`.

`main` is always green and always shippable.

## Things you do NOT need to ask before doing

- Adding a new package under `packages/` or `modes/` following existing patterns.
- Adding tests for code you wrote.
- Bumping a dev dependency to fix a known issue.
- Refactoring within a single package as long as the public exports don't change.

## Things you DO need to ask before doing

- Changing the `GameMode` contract (`packages/game-shell/src/GameMode.ts`).
- Adding a runtime dependency over ~50KB.
- Touching anything in `apps/mobile/app/_layout.tsx` or the mode registry beyond adding modes.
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
