# Expo / EAS setup

The canonical truth about which Expo accounts and EAS projects are involved in shipping Ultramarine.

## Active project

- **Owner**: `forebuilder` (org)
- **Slug**: `ultramarine`
- **Full name**: `@forebuilder/ultramarine`
- **Project ID**: `d173d9d8-449a-4051-8197-8e342e882b27`
- **Android package**: `com.appsforartists.ultramarine`

Source of truth: `apps/mobile/app.json` (`expo.owner`, `expo.slug`, `expo.extra.eas.projectId`).

## Active CLI user

Currently `dania519` (personal Expo account, member of `forebuilder` org with Owner role). The EAS CLI is logged in as this user; you can verify with:

```bash
eas whoami
```

Routing works correctly because the `projectId` in `app.json` resolves to the `forebuilder`-owned project regardless of which user initiated the build. Build rows show `dania519` as the **initiating actor**, but the project itself is owned by `forebuilder` — that's two different things.

## The EAS owner-mismatch warning

EAS may emit a warning on `eas build` / `eas submit` along the lines of:

```
You are logged in as dania519. This project is owned by forebuilder.
```

**This is cosmetic.** The build still routes correctly. The orchestrator (`scripts/build-staging.mjs`) prints a clarifying preamble:

```
 eas user:  dania519
 app owner: forebuilder (per apps/mobile/app.json)
 note: building as a member of forebuilder org — projectId routes correctly
```

If the underlying EAS warning bothers you, options (in order of preference):

1. **Live with it** — it's accurate and harmless.
2. **Log in as a different user** that's only a member of `forebuilder` (would require creating one).
3. **Suppress via env var** — investigate whether EAS exposes a flag to silence the owner-mismatch check. As of writing, no documented suppression exists.

## Orphan projects

**Confirmed state (May 2026):** No orphan `Ultramarine` project exists under `@dania519`. The only ultramarine-related project is `@forebuilder/ultramarine`.

A separate `@dania519/Apps for Artists` project exists from earlier umbrella-name experiments. It is intentionally retained as an archive — no new builds route to it (the `projectId` in `apps/mobile/app.json` resolves to `@forebuilder/ultramarine`), and it doesn't create confusion with the active project. Leave it alone.

If a `dania519/Ultramarine` project ever reappears (e.g., from an accidental `eas init` without `--owner forebuilder`), delete it via the project's Settings page in <https://expo.dev>.

## Build profiles

Configured in `apps/mobile/eas.json`:

| Profile      | Distribution | Output | Channel      | Purpose                                                                                       |
| ------------ | ------------ | ------ | ------------ | --------------------------------------------------------------------------------------------- |
| `preview`    | internal     | APK    | `preview`    | Personal device install (sideloaded). Refreshed instantly via `eas update --channel preview`. |
| `production` | (store)      | AAB    | `production` | Play Store releases. Shipped via `pnpm staging`.                                              |

The `preview` channel was added so that Stage 3 of `pnpm staging` can refresh the installed preview APK over-the-air, without paying for a full rebuild.

## Updates (OTA / Expo Updates)

Two distinct channels:

- **`preview`** — refreshed by `eas update --channel preview` during the staging preview gate (Stage 3). Targets the manually-installed preview APK on Dania's phone.
- **`production`** — set on the production build profile. Currently not used for OTA pushes; production updates ship via a new versionCode through Play. Future option: cut JS-only hotfixes via `eas update --channel production` after the AAB-installed app fingerprint stabilizes.

## What to do if the project ID is wrong

If `eas project:info` ever shows a different `fullName` than `@forebuilder/ultramarine`, stop and investigate before running `pnpm staging`. The release pipeline assumes `app.json` is the source of truth. Mismatches usually mean `app.json` was edited or `eas init` was run accidentally.

```bash
cd apps/mobile && eas project:info
# Expected:
# fullName  @forebuilder/ultramarine
# ID        d173d9d8-449a-4051-8197-8e342e882b27
```
