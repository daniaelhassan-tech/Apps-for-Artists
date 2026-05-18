# Platform divergence lives in the mode dir, not in the shell

When a game mode's UX needs to differ between platforms (today mobile only; web is a near-future target), the divergence belongs **inside the mode's own directory** as platform-resolved sibling files (`ColorMatchScreen.native.tsx` / `ColorMatchScreen.web.tsx`), not in a platform shell that overrides the mode. The mode always owns its visual surface; the platform shell only owns its app entry, configuration, and the `ModeHost` mount. The `GameMode<TState, TScore>` contract does not change.

## Considered alternatives

- **E2: mode is engine-only, shell renders.** Strip the `Component` from the `GameMode` contract; each platform shell (apps/mobile, apps/web) implements its own UI per mode by importing the mode's engine. Rejected because every new mode would require UI work in every shell, and the mode loses ownership of its visual identity — game-feel becomes a cross-cutting concern.
- **E3-only: react-native-web everywhere, no divergence.** Use `react-native-web` and accept whatever UX compromises that imposes. Rejected as the long-term answer because we expect real UX divergence eventually. Adopted as the _starting point_: ship the same `ColorMatchScreen.tsx` to both platforms via `react-native-web` until the first wall is hit, then introduce a `.web.tsx` sibling for just that file.

## Consequences

- The `color-match-game` worktree owns code for every platform the game runs on — one mental unit.
- Platform shells (`shell-mobile`, future `shell-web`) stay small: app entry + bundler config + `ModeHost` mount. They never grow with the mode count.
- The bundler-extension convention (`.native.tsx` / `.web.tsx`) is load-bearing — a future engineer who deletes one half thinking it's dead code would break the other platform. The CLAUDE.md "Platform divergence" section warns about this.
