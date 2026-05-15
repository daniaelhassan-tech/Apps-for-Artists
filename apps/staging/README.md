# Staging

A self-contained, single-file build of the mobile app for the browser. Every
workspace package (`@afa/fluid-engine`, `@afa/color-engine`, `@afa/paint-data`,
`@afa/game-shell`) and the mobile app's UI are bundled together via React
Native Web through the **production import graph** — no code duplication.

The artifact is **one file:** `apps/staging/website.html`. Open it directly
or upload it anywhere.

## The two commands

### `pnpm -F @afa/staging build`

One-shot. Runs `expo export`, then inlines the JS bundle into a single
self-contained `website.html`.

```sh
pnpm -F @afa/staging build
open apps/staging/website.html        # or upload to any static host
```

### `pnpm -F @afa/staging dev`

Live loop. Same build, plus:

- watches `apps/mobile/`, `packages/*/src/`, and `modes/` for changes,
- rebuilds `website.html` on save (debounced 250 ms),
- serves it at `http://localhost:4173/` with a 1-second auto-reload poll,
  so the browser refreshes itself after each rebuild.

Edit a shader in `packages/fluid-engine/src/shaders.ts`, save, glance at the
tab — the new build is on screen in ~10 s.

```sh
pnpm -F @afa/staging dev
# → http://localhost:4173/
```

Set a different port with `STAGING_PORT=5000 pnpm -F @afa/staging dev`.

## What gets bundled

The mobile app's `App.tsx` is the entry point, and right now it boots into
the fluid-sim demo (`ENTRY = 'fluid'`). Everything imported through that
graph is in the bundle:

- `@afa/fluid-engine` — shaders, simulation step, `<FluidCanvas>`
- `@afa/color-engine` — `SubtractiveMixer`, `pickRandomAchievableTarget`, `nameForHex`, hint logic
- `@afa/paint-data` — pigment palette, reflectance curves
- `@afa/game-shell` — `GameMode` contract (used by future modes)
- `apps/mobile/app/ultramarine` — gesture handling, palette UI

If you edit any of those, the dev loop picks it up.

## What does NOT work yet

The Skia color-match path (`ENTRY = 'skia'` in `App.tsx`) renders black on
web because `@shopify/react-native-skia` needs a `<WithSkiaWeb>` wrapper that
hasn't been added. Keep `ENTRY = 'fluid'` for staging.

## Promotion to prod

This package has no production deployment of its own. The intended flow:

1. Iterate locally with `pnpm -F @afa/staging dev`.
2. When the branch is good, push and open a PR (CI runs typecheck + tests).
3. Merging the PR to `main` is the promotion to "prod" — the mobile build
   pipeline produces the actual app store artifact from `main`.

`website.html` itself is gitignored — it's a build output, not source.

## Files

```
apps/staging/
├── package.json
├── README.md           (this file)
├── .gitignore
├── scripts/
│   ├── build.mjs       (one-shot: expo export → inline → website.html)
│   └── dev.mjs         (watch + rebuild + serve with auto-reload)
├── dist/               (intermediate expo output; gitignored)
└── website.html        (THE artifact; gitignored)
```

## Troubleshooting

- **"website.html not built yet"** — first build is still running; wait a few
  seconds and refresh.
- **Bundle is large** (~2 MB) — that's the full React Native Web + Skia
  runtime + your packages, inlined. For a host that supports compression
  (Netlify/Vercel/Cloudflare), gzip cuts it to ~500 KB.
- **macOS file watcher misses changes** — Node's recursive `fs.watch` is
  reliable on macOS but tracks individual files. If a save isn't detected,
  touch the file again, or restart `pnpm dev`.
