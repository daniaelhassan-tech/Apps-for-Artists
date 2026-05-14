# Staging

A static-HTML build of the mobile app, produced from whatever is currently checked out
in this monorepo. Every workspace package (`@afa/fluid-engine`, `@afa/color-engine`,
`@afa/paint-data`, `@afa/game-shell`, the mobile app's UI) is bundled in via React
Native Web. No code is copied; it's the production code path, just shipped to a browser.

Use this to:

- Test the latest of every component in one place before pushing to a real build.
- Share a link with collaborators by serving `dist/` from any static host.
- Iterate on shader / engine / UI tuning with the actual production import graph.

## One-command workflow

From the repo root:

```sh
# Get the latest main and refresh deps.
git fetch origin
git checkout main
git pull --ff-only origin main
pnpm install

# Build + serve. Opens at http://localhost:4173/
pnpm -F @afa/staging start
```

## Build only (no server)

```sh
pnpm -F @afa/staging build
# Output: apps/staging/dist/index.html (open it directly, or host it anywhere)
```

The resulting `dist/` directory is fully static — drop it into Netlify, Vercel,
GitHub Pages, S3, anything. No server-side code.

## What you'll see

Right now the mobile app boots into the fluid-sim demo (the `ENTRY = 'fluid'`
constant in `apps/mobile/App.tsx`). You'll see the WebGL2 fluid canvas, the
pigment palette, and an HUD with `WebGL2 RGBA16F · sim … · dye … · NN fps · web`.

The Skia color-match path is **not** currently web-compatible — `@shopify/react-native-skia`
needs a `<WithSkiaWeb>` wrapper that hasn't been added. Flipping `ENTRY` to `'skia'`
will produce a black screen on web until that's done. Stick with `'fluid'` for staging.

## Why this folder exists separately

`apps/staging` is _just_ a build pipeline — it has no source code of its own. The
mobile app is the source of truth; this package only contains the script that
exports it for the browser. Keeping it isolated means:

- The mobile app's `package.json` doesn't grow scripts that don't belong there.
- The staging build artifact has its own gitignored `dist/` so it can't accidentally
  leak into the mobile app's working tree.
- Future staging targets (a different entry point, a different render mode) can
  live here without touching `apps/mobile`.

## Clean

```sh
pnpm -F @afa/staging clean
```
