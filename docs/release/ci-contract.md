# CI contract

What `.github/workflows/ci.yml` guarantees on every PR, and what it explicitly does not.

## What CI verifies

| Job                 | Checks                                                                                                                                                           | Blocks PR?            |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| `verify`            | `pnpm format:check` (prettier), `pnpm typecheck` (tsc --noEmit), `pnpm lint`, `pnpm test:ci`                                                                     | Yes                   |
| `staging-smoke`     | Builds `apps/staging/website.html`. Structural smoke test: file size, inline `<script>`, no leftover external URLs, presence of mode-shell strings.              | Yes                   |
| `icon-default-warn` | MD5-checks `apps/mobile/assets/icon.png`, `adaptive-icon.png`, `splash-icon.png` against known Expo template defaults. Emits `::warning::` annotations on match. | **No** — warning only |
| `forbidden-strings` | Greps the working tree against `docs/forbidden-brand-strings.txt`. Fails on any match outside the explicit allow-list (docs/, tests, this file's namespace).     | Yes                   |

## Artifacts produced

- **`ui-snapshot-html`** — `apps/staging/website.html` from the PR build, attached to every CI run. Open it in a browser to see the current state of the app. Retention: 14 days. New CI run replaces the artifact (`overwrite: true`).

## What CI does NOT verify

Important — these run only at release time, not on every PR:

- **EAS production build does not run on PRs.** A successful CI run does **not** prove that `eas build --profile production` will succeed. That's verified only when you run `pnpm staging`.
- **No real-device install test.** CI never installs the AAB or APK on a phone. Tester feedback covers that.
- **No visual-regression diff.** The UI snapshot artifact is a current-state snapshot, not a baseline comparison. A regression that doesn't error visibly (color drift, icon swap, layout shift) can pass CI silently.
- **No version-bump enforcement.** A PR can land without bumping `app.json` `expo.version`. The `pnpm staging` orchestrator bumps automatically at release time.
- **No Play Store metadata sync.** Listing copy, screenshots, content rating answers, and data-safety form are managed in Play Console directly. CI doesn't touch them.
- **No icon-default block.** The icon-default check is intentionally a _warning_, not a failure. It surfaces the issue without preventing merges.

## When CI changes

Any modification to `.github/workflows/ci.yml` or the scripts under `scripts/ci/` requires a PR. The pre-commit hook and `pnpm verify` do not exercise these CI-only scripts — verify them by opening a draft PR.

## Where to look when CI fails

- **`verify` failed** — Run `pnpm verify` locally; reproduce. For specific failures, see CLAUDE.md "Quality gates" section.
- **`staging-smoke` failed** — Run `pnpm -F @afa/staging build && node scripts/ci/html-smoke.mjs` locally. Most likely cause: a code change broke the web export, or the bundle stopped inlining assets.
- **`icon-default-warn` annotated** — Not a failure, but visible in the PR. Replace the listed asset with a real Ultramarine icon. See `docs/release/runbook.md`.
- **`forbidden-strings` failed** — A brand name from `docs/forbidden-brand-strings.txt` landed in source. The error message names the file and term. Replace with a generic equivalent.
