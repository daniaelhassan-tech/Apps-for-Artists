# Feature flags

Single source of truth: [`packages/game-shell/src/featureFlags.ts`](../packages/game-shell/src/featureFlags.ts) (to be created when the prototype build starts).

Flags are simple boolean exports. The staging HTML reads them via a small build-time inline. No remote config service, no LaunchDarkly. The point is that you can flip a flag in 30 seconds without spelunking.

## How a flag is consumed

```ts
import { FEATURES } from '@afa/game-shell';

if (FEATURES.valueTuner) {
  // render the tuner UI
}
```

In the staging HTML, the same object is inlined as `window.FEATURES = { ... }` so the demo can branch on it identically.

## Current flag set

| Flag                 | Default | What it gates                                                                                         |
| -------------------- | ------- | ----------------------------------------------------------------------------------------------------- |
| `valueTuner`         | **off** | The per-axis tuner UI in the Value lesson. Designed in `feat/value-tuner`.                            |
| `personalizedStudio` | **off** | The cozy My Studio variant — plants, tea, brushes in water. Designed in `feat/personalized-studio`.   |
| `photoMatch`         | **off** | The Photo Match game mode (parallel development by Dania). Hamburger entry shows "soon" tag when off. |
| `hueLesson`          | **off** | The Hue practice mode (needs color-wheel UI). Practice hub shows "coming soon" when off.              |
| `temperatureLesson`  | **off** | The Temperature practice mode. Practice hub shows "coming soon" when off.                             |
| `noBlackMode`        | **off** | The constraint hard-mode toggle on Today's Mix. Surfaces once enough dailies are cleared.             |
| `haptics`            | **off** | Tactile + audio paint feedback (`@afa/haptics-audio`). Native-only; invisible in HTML preview.        |

## How to flip a flag

### Code-edit (the normal path)

1. Open `packages/game-shell/src/featureFlags.ts`.
2. Change `false` → `true` (or vice versa) on the line for the flag.
3. Commit. Conventional message: `chore(flags): turn on valueTuner`.

That's it. Both the mobile app and the staging HTML pick up the change on the next build.

### Runtime override (for testing without a rebuild)

Settings → **Developer** (a hidden screen, accessed by tapping the app version label five times in Settings) shows every flag with a toggle. Overrides are persisted to MMKV per device. Useful for QA-ing a feature without forcing a code-flip on the main branch.

Developer screen overrides:

- Are device-local. Never sync across users.
- Reset to defaults via a "Reset all flags" button at the bottom.
- Persist across app restarts until explicitly reset.

## Retiring a flag

Once a feature has shipped on for 30 days with no issues:

1. Delete the flag from `featureFlags.ts`.
2. Grep for `FEATURES.<flagName>` and remove the `if` branches that gated it (keep the "on" path).
3. Remove the flag's row from this file.
4. Commit as `chore(flags): retire <flagName> — feature is live`.

The point of retirement is that flags are debt — every flag is a branch in the code that someone has to read. Don't let them linger.

## Why this shape

Considered and rejected:

- **GrowthBook / LaunchDarkly / remote config.** Overkill for v1; introduces network dependency and adds a vendor. The fastest flag is the local one.
- **Environment variables.** Hard to manage at runtime; can't be flipped from inside the app for QA.
- **A JSON file checked into the repo.** Loses typing. We want TypeScript autocomplete on flag names.
- **MMKV-only (no compile-time defaults).** Loses the "if I never set this on this device, I get the canonical default" property. Bad for new installs.

The `featureFlags.ts` + MMKV-override combo gives us: typed access, fast code-flip, runtime override for QA, all without a vendor.

## When to add a flag

- A feature is being developed in a sibling branch and needs to land code that doesn't run for users yet → flag it.
- A feature is risky enough that you want a kill-switch after launch → flag it.
- The UX is being A/B-tested → flag it (treat the flag value as the bucket).
- The feature is a simple boolean toggle the user controls → that's a Setting, not a flag. Don't conflate.

## When NOT to add a flag

- Cosmetic changes that ship with the code.
- Bug fixes.
- Anything where the "off" path is "the old behavior" you'd never want to keep — just ship the change.

When in doubt: a flag is debt. Add one only if the alternative is shipping unfinished code into a path users hit.
