# Architecture review — Apps for Artists

**Date:** 2026-05-14
**Trigger:** Dania asked to step back from the particle-pigment refactor and review the whole app for higher-leverage opportunities.

## Where you actually are (the unvarnished read)

**The headline finding:** `apps/mobile/App.tsx:1465` has `const ENTRY: 'fluid' | 'skia' = 'fluid';`. The actual color-match game (`Screen()`) is in the bundle but unreachable from the running UI. The app currently boots straight into the fluid testbed. The active surface for the last several sessions has been the fluid engine — but it's not on the shipping path of the game.

**What actually exists vs. what CLAUDE.md describes:**

| CLAUDE.md says                                                   | Reality                                                                                                                                        |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `modes/<id>/` plugin packages, `modes/index.ts` registry         | Doesn't exist. No `modes/` folder.                                                                                                             |
| `packages/ui-paint`, `packages/audio`                            | Don't exist.                                                                                                                                   |
| `packages/fluid-demo`                                            | Doesn't exist as a package; lives at `apps/mobile/app/fluid-demo/`.                                                                            |
| Mode-registry-driven shell                                       | `App.tsx` is 1,914 lines, monolithic, hard-toggle between two screens via a const.                                                             |
| `mode-builder` subagent scaffolds new modes against the contract | The contract exists (`packages/game-shell/src/GameMode.ts`) and is well-formed, but **nothing implements it**. Color-match isn't a `GameMode`. |

**What's actually shipping-grade good:**

- `packages/color-engine` — ΔE2000, conversions, hints, named-color catalog, target generation. Solid, tested.
- `packages/paint-data` — 12 curated pigments with warm/cool bias structure that maps to actual color theory (justpaint.org). Genuine gameplay IP.
- The Skia brush in `App.tsx` (`PAINT_BRUSH_SKSL`, lines 198–277) — gorgeous SkSL shader with bristle/blob/grain/rim. **Does heavy-body acrylic better than the fluid sim does.**
- `packages/fluid-engine` — competent Stam-style stable fluids, separate concerns, well-documented. But disconnected from the game.

**What was written down and not acted on:**

- `docs/mixer-audit-2026-05-12.md`. Two days ago. Brutally clear: the mixer gets phthalo cases wrong by ~24 L units, and recommends a 1-day swap to mixbox.js (MIT-licensed, ~70KB, ships with K-M-trained pigment data covering 8–9 of the 12 pigments directly). **No code change has been made.** This is gold on the floor.

## The tension to name

Effort has been pouring into making the fluid sim _behave_ like paint. Meanwhile:

1. The actual color-match game **doesn't use the fluid sim for mixing.** Mixing is mathematical, in Lab space, via `SubtractiveMixer`. The fluid sim is at most a future render substrate.
2. The math mixer that _is_ on the shipping path has a known correctness bug, documented by the audit, with a known fix.
3. The actual painted render that _is_ on the shipping path is Skia, not WebGL fluid, and the Skia brush is excellent.

Every hour spent improving fluid-engine correctness is an hour spent on a feature whose role in the product is undefined. Exploratory work is real work — but it's worth being honest that it's exploratory.

## Opportunities, ranked by leverage ÷ cost

### 1. (Highest leverage, lowest cost) Implement mixbox. ~1 day. SHIPS THE GAME.

The audit is right and the swap is small. `MixboxMixer implements ColorMixer`, table of `pigmentId → mixbox index`, one-line DI change. Test cases #2 and #4 from the audit go from "wrong" to "correct." Mixed colors stop feeling dead. The score becomes trustworthy.

**This is the only opportunity here that is unambiguously net-positive regardless of every other decision.** Do it first. Everything else is conditional on questions not yet decided.

### 2. Decide what the fluid engine is FOR.

Three honest possibilities:

- **(a) Replace Skia in color-match.** Fluid canvas _is_ the mix square. Then particle pigment, Beer–Lambert, deposition buffers — all of it matters because rendering = scoring substrate. Multi-week investment.
- **(b) Substrate for a NEW mode** ("free paint" ASMR, no scoring, stroke-and-mix). Then current artifacts are mostly fine and particle work is optional polish.
- **(c) Hero animation only** — splash, transitions, target reveal. Then perfectionism on covering/muddying is overkill; tune what's there and ship.

**This decision is upstream of every fluid-engine improvement.** Without it, fluid work is uncalibrated.

### 3. Land the GameMode registry CLAUDE.md describes.

Right now color-match isn't a `GameMode`. It's hardcoded in App.tsx. Adding a second mode (clay, candy, photo colorblocking) means either extracting color-match into a real mode first (painful, but once), or duplicating the monolith (death). The cost of "do it right at mode #2" is much higher than "do it now with only one mode."

Concretely: split App.tsx's `Screen()` into `modes/color-match/`, implement `GameMode<ColorMatchState, ColorMatchScore>`, add `modes/index.ts` registry, gut the App.tsx shell down to mode selection + iterator. ~2–3 days. Unblocks every future mode and makes the `mode-builder` subagent real.

### 4. Use the data already curated.

- **`pigment.reflectance`** is `null` on every pigment. Mixbox doesn't need it, so this is no longer a blocker — retire the field or earmark it for true K–M in a Stage-3 future.
- **`pigment.bias` (warm/cool/neutral)** is the _actual gameplay teaching_ — color theory that real artists pay for at art school. It's in the data, used in `hints.ts`, but not surfaced as a player-facing mechanic. A "warm pairs" challenge tier, a "cool yellow + cool blue" tutorial level, a bias-aware hint UI ("you need a _warmer_ red") — each is a 1–2 day feature with high pedagogical value.
- **`pigment.opacity`** (`opaque|semiOpaque|translucent|transparent`) is in the model but never used. Mixbox can incorporate it for tinting strength; the UI can show it as a swatch overlay. Free depth.

### 5. Lean into Skia. It may be all you need.

The `PAINT_BRUSH_SKSL` shader does heavy-body acrylic with bristle ridges, blob thickness variation, pigment grain, edge buildup, uniform-luminance modulation so hue never shifts. It's better paint than the fluid engine produces. For _color-match specifically_, where the user picks pigments and quantities and watches a stroke reveal, this is plausibly the right answer — and the fluid engine becomes work for a different mode entirely.

Concrete test: flip `ENTRY` back to `'skia'`, swap in mixbox, play 10 levels on device. If it feels good, the fluid engine is no longer urgent.

### 6. Particle pigment refactor (the original ask).

Still has merit, but **only if you commit to opportunity 2(a)**. Even within 2(a), it's downstream of mixbox — fix the math of mixing before fixing the visual of overlapping. Mass-conservation, Beer–Lambert deposition, order-independence: all real wins, but only on the assumption that the fluid canvas is the rendering substrate of the actual game. Until that's decided, this is speculative work.

### 7. Store-readiness.

`docs/` has `forbidden-brand-strings.txt` (good) and the mixer audit. **No privacy policy. No data-safety questionnaire answers. No content rating. No store-listing copy. No screenshots. No feature graphic.** CLAUDE.md describes a `store-readiness` subagent that's supposed to audit this — it hasn't been invoked. Non-technical, but it gates Play Console submission.

### 8. Test coverage on paint behavior.

Color-engine has good unit tests. There is no end-to-end "user mixes phthalo + white → expected Lab" test — which is exactly the gap that let the mixer bug land. After mixbox, lock in a snapshot test of the 6 audit recipes against expected Lab values with relaxed tolerances. Cheap insurance against regressions.

## Honest recommendation

**The particle refactor is the kind of work that feels productive and isn't yet.** It's deep, fun, well-scoped, and looks like progress. But it's downstream of two decisions not yet made: "what is the fluid engine for in the product" and "is the broken mixer the real reason mixing feels off."

**If forced to one move this week:**

1. Implement mixbox (1 day).
2. Flip `ENTRY` back to `'skia'`.
3. Play 10 levels with corrected math and the Skia brush.
4. Then decide whether the fluid engine is replacing Skia (back to particles), spawning a new mode, or just decoration.

If after step 3 the game feels good and the score is trustworthy, the path to ship is mixbox → mode registry → store-readiness, in that order, and the fluid engine waits for a real reason to come back. If after step 3 the visual mixing still feels wrong even though the math is now right, _then_ the fluid engine has a clear job and the particle plan reactivates.
