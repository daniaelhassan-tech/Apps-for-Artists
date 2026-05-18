# `pnpm staging` auto-bumps versionName

Stage 1 of `pnpm staging` reads `apps/mobile/app.json` `expo.version`, bumps the semver component (default: patch; `--minor` / `--major` flags override), writes it back, and creates a `chore(release): bump version to <new>` commit. Every Play release thereby gets a unique `versionName`, distinct from the EAS-auto-incremented `versionCode`.

## Considered alternatives

- **Manual `chore(release):` PR before staging.** Open a PR that bumps `app.json`, merge it, then run `pnpm staging`. Rejected because the friction discouraged version-discipline — historically, multiple releases (vc5, vc6, vc7) shipped with `versionName: 1.0.0`, making Play Console build rows visually indistinguishable. Automation removes the friction; the bump becomes free.
- **Tie `versionName` 1:1 to `versionCode`** (e.g., `versionCode = 7` → `versionName = 1.0.7`). Rejected because it loses the semver signal — there's no way to express "this is a minor release" or "this is a major rewrite." Semver in this app is for **us**, not external consumers, so it has to remain interpretable.
- **Prompt for bump each run.** Interactive `(patch / minor / major)` selector at the start. Rejected because the patch default plus `--minor` / `--major` flags already capture the same expressiveness without an extra prompt — and Stage 3's gate is already the right "do I really want to ship" friction point.

## Consequences

- Every `pnpm staging` produces a new git commit (`chore(release): bump version to X.Y.Z`) and a new `release/X.Y.Z` tag (Stage 8). The bump commit lands on the branch you ran staging from — usually `main`. If you run staging from a feature branch, the bump lands there; you have to merge it manually to keep main in sync.
- Semver drifts toward "release count" unless flags are used. A long quiet period followed by ten patches reads as `1.0.0 → 1.0.10` — the version number stops mapping to "amount of user-visible change." This is acceptable because pre-launch, version semantics aren't user-promised. We can re-evaluate after launch (perhaps via CHANGELOG-driven semver).
- The pre-stage check (working tree must be clean) is load-bearing — without it, the bump commit could include accidental staged changes. The orchestrator's Stage 1 enforces this.
- Rollback path: if `pnpm staging` aborts after Stage 1, the bump commit is still in your history. Revert it manually with `git reset --hard HEAD~1` before retrying, or run `pnpm staging:resume` (skips the bump on resume).
