# Apps for Artists

A modular monorepo of calm, ASMR-style mobile apps for visual artists. First app: a pigment-accurate color-mixing game.

> **Working name only.** Public app name and trademark are TBD. The repo, npm scope (`@afa/`), and umbrella project are "Apps for Artists."

## Status

🚧 Day 0 — repo scaffolding and Claude Code dev workflow only. No game code yet.

## Stack

- **React Native + Expo** (TypeScript, Expo Router)
- **pnpm workspaces** monorepo
- **Skia** for paint rendering, **Reanimated v3** for animations
- **Pigment-accurate color mixing** via own Kubelka-Munk implementation (open pigment reflectance data)
- Android first via EAS Build; iOS later

## Architecture in one paragraph

Game modes are _registered, not imported_ by the shell. The Expo app iterates over `ALL_MODES` from `modes/index.ts`. Adding a new mode (clay/nerikomi, candy extrusion, photo colorblocking, etc.) means creating a new package under `modes/<name>` that implements the `GameMode` contract from `@afa/game-shell` and adding one line to `modes/index.ts`. The shell never changes when a mode is added.

See [`CLAUDE.md`](./CLAUDE.md) for the full conventions.

## Develop

```bash
pnpm install
pnpm verify              # typecheck + lint + test
pnpm -F mobile start     # start Expo dev server (once apps/mobile exists)
```

## Repo layout

```
apps/mobile/    # Expo app shell
packages/       # Shared libraries (color-engine, paint-data, game-shell, ui-paint, audio)
modes/          # Game mode plugins (color-match is the first)
.claude/        # Project-scoped Claude Code config (subagents, hooks, scripts)
.github/        # CI
docs/           # ADRs, brand-string blocklist, privacy policy source
```

## License

Proprietary. Owned by Forebuilder LLC.
