# Platform divergence lives in the mode dir, not in the shell

When a game mode's UX needs to differ between platforms (mobile vs. web; or, within mobile, iOS vs. Android), the divergence belongs **inside the mode's own directory** as platform-resolved sibling files, not in a platform shell that overrides the mode. The mode always owns its visual surface; the platform shell only owns its app entry, configuration, and the `ModeHost` mount. The `GameMode<TState, TScore>` contract does not change.

The bundler-resolved file extensions, in resolution order:

| Bundler               | Resolution order                        |
| --------------------- | --------------------------------------- |
| Metro (iOS build)     | `.ios.tsx` → `.native.tsx` → `.tsx`     |
| Metro (Android build) | `.android.tsx` → `.native.tsx` → `.tsx` |
| Web bundler           | `.web.tsx` → `.tsx`                     |

So `ColorMatchScreen.tsx` is the default that ships everywhere; add `.ios.tsx` / `.android.tsx` only when you hit a real platform wall within mobile, and `.web.tsx` only when you hit a wall between mobile and web. Most modes will never need any of these.

There is exactly **one mobile shell** (`apps/mobile/`, owned by the `shell-mobile` area) that builds for both iOS and Android via Expo + EAS. Platform-specific configuration (bundle IDs, permissions, build profiles) lives in parallel `ios` / `android` blocks inside the shell's `app.json` and `eas.json` — never split into separate shell-ios / shell-android packages.

## Considered alternatives

- **E2: mode is engine-only, shell renders.** Strip the `Component` from the `GameMode` contract; each platform shell (apps/mobile, apps/web) implements its own UI per mode by importing the mode's engine. Rejected because every new mode would require UI work in every shell, and the mode loses ownership of its visual identity — game-feel becomes a cross-cutting concern.
- **E3-only: react-native-web everywhere, no divergence.** Use `react-native-web` and accept whatever UX compromises that imposes. Rejected as the long-term answer because we expect real UX divergence eventually. Adopted as the _starting point_: ship the same `ColorMatchScreen.tsx` to both platforms via `react-native-web` until the first wall is hit, then introduce a `.web.tsx` sibling for just that file.

## Consequences

- The `color-match-game` worktree owns code for every platform the game runs on — one mental unit.
- Platform shells (`shell-mobile`, future `shell-web`) stay small: app entry + bundler config + `ModeHost` mount. They never grow with the mode count.
- The bundler-extension convention (`.ios.tsx` / `.android.tsx` / `.native.tsx` / `.web.tsx`) is load-bearing — a future engineer who deletes one half thinking it's dead code would break the other platform. The CLAUDE.md "Platform divergence" section warns about this.
- `shell-mobile` stays a single area regardless of how many mobile platforms it targets. iOS support is added by populating the existing `ios` block in `app.json` / `eas.json`, not by spinning up a new shell package or worktree.
