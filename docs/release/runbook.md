# Release runbook

The end-to-end "how to ship" doc for Apps for Artists. The canonical entry point is `pnpm staging` — a 9-stage Play Store release pipeline. This runbook covers what each stage does, how to recover from a mid-pipeline failure, and the one-time setup you need before any of this works.

## TL;DR

```bash
pnpm staging              # ship a patch release (1.1.0 → 1.1.1)
pnpm staging --minor      # ship a minor release (1.1.0 → 1.2.0)
pnpm staging --major      # ship a major release (1.1.0 → 2.0.0)
pnpm staging:resume       # continue after a mid-pipeline failure
pnpm staging:status -- --version-code 7   # check which Play tracks contain a vc
```

## What happens when you run `pnpm staging`

| Stage           | What it does                                                                                                                                                                                                                                | Re-run command            |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| 1. `bump`       | Bumps `apps/mobile/app.json` `expo.version` per semver. Commits as `chore(release): bump version to <new>`.                                                                                                                                 | `pnpm staging:bump`       |
| 2. `notes`      | Generates user-facing release notes → `RELEASE_NOTES.md`. AI-summarized if `ANTHROPIC_API_KEY` is set; bullet-list fallback otherwise.                                                                                                      | `pnpm staging:notes`      |
| 3. `preview`    | Launches three preview channels in parallel: HTML side-by-side (vs. last `release/*` tag) in browser; Expo Go via Metro (no QR — appears under your phone's Projects tab); `eas update --channel preview` OTA refresh. **Single y/N gate.** | `pnpm staging:preview`    |
| 4. `build`      | `eas build --platform android --profile production`. Cloud build, ~10–20 min, AAB output.                                                                                                                                                   | `pnpm staging:build`      |
| 5. `submit`     | `eas submit` to Play Console **internal** track.                                                                                                                                                                                            | `pnpm staging:submit`     |
| 6. `promote`    | Promotes the same versionCode to Play **closed testing (alpha)** track. Idempotent.                                                                                                                                                         | `pnpm staging:promote`    |
| 7. `notes-push` | Pushes `RELEASE_NOTES.md` to both internal + alpha tracks.                                                                                                                                                                                  | `pnpm staging:notes-push` |
| 8. `tag`        | Creates `git tag release/<versionName>` and pushes it.                                                                                                                                                                                      | `pnpm staging:tag`        |
| 9. `screenshot` | Archives `apps/staging/website.html` under `docs/release/screenshots/<versionName>/`. Becomes the "before" image for the next release's diff.                                                                                               | `pnpm staging:screenshot` |

State is checkpointed in `.release-state.json` (gitignored) after each successful stage. If anything fails, fix it and run `pnpm staging:resume`.

## Stage 3 in detail — the preview gate

The pre-ship verification stage launches three artifacts at once. You inspect whichever subset you care about, then answer one y/N.

### Channel (a): HTML side-by-side

`apps/staging/preview.html` opens in your default browser with two iframes:

- **Left**: HTML built from the most recent `release/*` git tag (the "before" state — what testers see today).
- **Right**: HTML built from HEAD (what you're about to ship).

If no `release/*` tag exists yet, the left pane shows a placeholder. The "before" build is built by temporarily checking out the tag, running `pnpm -F @afa/staging build`, copying the output, then returning to your previous HEAD. Refuses to run if your working tree is dirty (would lose changes).

### Channel (b): Expo Go on your phone (no QR)

`expo start` runs in a child process. **When your Expo Go phone app is signed into the same account as your CLI**, the project appears under "Development servers" automatically — no scanning required.

One-time setup:

1. Install Expo Go on your phone
2. Sign in as the same user as `eas whoami` (currently `dania519`)
3. Make sure phone and laptop are on the same network (or use `--tunnel`)

### Channel (c): `eas update` to the preview channel

If `apps/mobile/eas.json` has `channel: preview` on the preview build profile (it does), `eas update --channel preview` pushes a JS/asset OTA to your installed preview APK. Takes ~5 seconds.

One-time setup:

```bash
cd apps/mobile
eas build --profile preview --platform android
# install the resulting APK on your phone (link/QR shown in the build output)
```

After this, every Stage 3 invocation refreshes the installed preview APK over-the-air for free. Re-do the build only when native code changes (rare in this app — most changes are JS).

If the preview APK isn't installed, Channel (c) is a no-op with a warning. Channels (a) and (b) still work.

### The gate

One prompt. `y` proceeds to Stage 4 (real EAS build for Play). `n` exits with code 10 and keeps the state checkpoint — you can re-run later.

## Recovery from failures

State lives in `.release-state.json` at the repo root. Each stage marks itself complete; resume picks up at the first incomplete stage.

```bash
# Pipeline failed at stage 5 (submit). Fix the underlying issue (Play credentials,
# network, etc.) and:
pnpm staging:resume

# Need to re-run just one stage without resuming from scratch:
pnpm staging:promote

# Throw away the checkpoint and start over from stage 1:
pnpm staging --fresh
```

## Prerequisites (one-time)

- `eas` CLI logged in (`eas whoami` works). You're a member of the `forebuilder` org.
- `gh` CLI authenticated (`gh auth status` works) — used to fetch merged PRs for release notes.
- `GOOGLE_SERVICE_ACCOUNT_KEY_PATH` env var → Play API service-account JSON with Release Manager role on `com.appsforartists.ultramarine`. Example:
  ```bash
  export GOOGLE_SERVICE_ACCOUNT_KEY_PATH=~/.config/eas/play-ultramarine.json
  ```
- Optional: `ANTHROPIC_API_KEY` for AI-summarized release notes. Without it, falls back to a cleaned-up bullet list from merged PR titles.
- Expo Go on your phone, signed in as `dania519` (or whichever account your CLI is logged into).
- A preview-profile APK installed on your phone (see Stage 3 one-time setup above).

## Customizing release notes

Two override paths:

1. **Pre-create `RELEASE_NOTES.md`** at the repo root before running `pnpm staging`. Stage 2 will use it verbatim.
2. **Edit `RELEASE_NOTES.md` between Stage 2 and Stage 3**: Stage 2 writes it, but Stage 3 doesn't read it. Stages 6 (`promote`) and 7 (`notes-push`) read whatever's in the file at the moment they run. So if Stage 3 fails or you want to revise notes after seeing the preview, just edit the file and re-run from Stage 6.

Cap: 500 chars (Play Store per-locale limit). Both modes apply the cap unless you pass `--no-cap` to `notes.mjs` directly.

## Why the staging vocabulary is confusing (and how to talk about it)

- **`pnpm staging`** (verb) — the Play release pipeline orchestrator. This file.
- **`apps/staging/`** (directory) — the HTML demo build target consumed by `pnpm demo`. Same word, different referent.

When talking about the release pipeline, prefer "the staging pipeline" or "`pnpm staging`". When talking about the directory, prefer "the staging package" or "the HTML demo". See `CONTEXT.md` → Flagged ambiguities.

## Failure-mode FAQ

**Q: EAS whoami shows `dania519` but the app is in the `forebuilder` org. Is that a problem?**
No. `apps/mobile/app.json` has `owner: forebuilder` and a `projectId` that resolves to `@forebuilder/ultramarine`. Builds route correctly. The orchestrator prints a preamble line explaining this. If EAS itself prints a warning about the owner mismatch, it's cosmetic. See `docs/release/expo-setup.md`.

**Q: I ran `pnpm staging` twice in the same hour. Did testers get spammed?**
Yes. Both Play tracks (internal + closed testing/alpha) share the same tester list, so every successful `pnpm staging` ships an update to all testers. To batch releases, don't run staging until you have something worth shipping. See ADR-0002.

**Q: The "before" panel in Stage 3 is empty.**
First release — no `release/*` git tag exists yet. Normal.

**Q: Stage 6 (promote) says the versionCode is already on alpha.**
That's the idempotent behavior — re-running is safe. Move on.

**Q: I want to inspect a versionCode's track status without re-running anything.**

```bash
pnpm staging:status -- --version-code 7
```
