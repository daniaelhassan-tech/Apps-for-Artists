# Engine / color-mixing bug tracker

Bugs against `@afa/fluid-engine` and `@afa/color-engine` — anything where the
mixing math, fluid simulation, or rendering doesn't match what a painter
would expect. UX bugs against the game shell live in commits / PRs, not
here; this file is only for issues whose fix lives below the gameplay layer.

Convention:

- **Status**: `open` / `investigating` / `mitigated` / `fixed`
- **Found in**: where the bug first showed up (web-test, on-device, code review)
- **Repro**: minimal steps that produce the symptom
- **Root cause**: what's actually wrong (or best current hypothesis)
- **Fix sketch**: candidate approach, not committal
- **Belongs to**: package(s) that would carry the fix

Add new bugs at the top. Move fixed bugs to the bottom under "Fixed".

---

## Open

### B1 — `add` mode spreads the top color instead of integrating

- **Status:** open
- **Found in:** web-test.html (and presumably on-device once the APK is in hand)
- **Repro:** Select PR112 (red), paint a stroke across the mix zone. Select PB15:0 (blue), paint a stroke over the red. Result reads as mostly blue with a thin purple seam, not as a region of mixed purple.
- **Root cause (hypothesis):** the paint-splat shader does a 50–50 geometric-mean wet-mix per splat, but `splatSegment` lays ~32 sub-splats per pointer segment. Each sub-splat re-mixes the previous result with the new color, so over a stroke the value asymptotes toward the new color exponentially: `(red ^ 0.5 * blue ^ 0.5)` becomes `((purple ^ 0.5 * blue ^ 0.5) ^ 0.5 * blue ^ 0.5) ...` → blue. The math at any single sub-splat is correct; the iteration is what kills integration.
- **Fix sketch:** options, ranked by intrusiveness —
  1. Reduce sub-splat density (e.g., one stamp per 1.5–2% of screen distance instead of 0.5%) so iteration count drops to 4–8 along a typical stroke. Cheapest fix; may pearl on very fast strokes.
  2. Lower `MIX_STRENGTH` (the per-splat blend factor) inversely with sub-splat count so the net blend over a segment matches the intent. Better feel but harder to calibrate.
  3. Add a true diffusion pass to the dye field (Gaussian blur each frame; tunable rate). Solves both this bug and B2 in one mechanism. Most work.
- **Belongs to:** `packages/fluid-engine`

### B2 — No true diffusion in the dye field

- **Status:** open
- **Found in:** web-test.html (user feedback: "I think we need true diffusion")
- **Repro:** Paint two distinct color regions adjacent to each other. Switch to `mix` and drag through their boundary. The colors swirl mechanically (advection moves dye via velocity) but never homogenize chemically the way real paint does when stirred.
- **Root cause:** the simulation is pure stable-fluids — advection + pressure projection. Dye is just transported by the velocity field with `DENSITY_DISSIPATION = 0`. There is no diffusion term, so two pigments at adjacent pixels never blend toward a single mixed color regardless of how long you stir.
- **Fix sketch:** add a per-step diffusion pass on the dye field — small-kernel Gaussian (5- or 9-tap) applied at low strength every frame, or a Laplacian-like operator (Jos Stam's "diffuse" step from the classic stable-fluids paper). Should be gated by a new config knob (`DIFFUSION_RATE`) so the rest of the app can opt in. Calibrate so the dye visibly settles after a few hundred ms of stirring without bleeding edges during a single stroke.
- **Belongs to:** `packages/fluid-engine` (new `diffusionShader` + step in `simulation.ts`)

### B3 — Full-mix dollop replaces the swirl, doesn't emerge from it

- **Status:** mitigated (visually OK, but not physically truthful)
- **Found in:** web-test.html
- **Repro:** Paint several pigments, tap `full mix`. The 1.4s stir animation runs (palette knife circles in the center), and at the end a uniform JS-computed mix color is dropped as a clean dollop. The stir is theater — the dollop is mathematically correct but isn't actually produced _by_ the stirring.
- **Root cause:** without B2 (diffusion), no amount of stirring can produce a uniform mixed color through fluid mechanics alone. We paper over this by computing the mix in JS (SubtractiveMixer) and depositing it as a single splat.
- **Fix sketch:** once B2 lands, increase stir duration and let the diffusion actually do the homogenization. Drop the final paint-deposit step so the swirled-then-diffused dye field IS the mixed result. JS math becomes a score-only path, not a render path.
- **Belongs to:** `packages/fluid-engine` (depends on B2)

### B4 — Display shader's max-channel cap may desaturate over-saturated mixes

- **Status:** investigating
- **Found in:** code review
- **Repro:** None confirmed. Look at the wet-mix output for extreme high-intensity inputs where `wetMix` exceeds 1.0 on a channel.
- **Root cause (hypothesis):** in `paintSplatShader`, `wetMix = wetMix / max(mw, 1.0)` divides all three channels by the max channel when over 1.0. This preserves hue ratios but only attenuates when SOMETHING is over 1.0. If `SPLAT_INTENSITY` ever pushes a pigment over 1.0 in linear-RGB, the result gets capped and other channels effectively pulled down proportionally. Probably fine in the current `K=1.0` config; flag for inspection if we raise it.
- **Fix sketch:** verify with a sanity test that for `SPLAT_INTENSITY <= 1`, the cap never fires (max channel for any pigment masstone in linear-RGB is ≤ 1). If we ever raise `K`, replace the divide with a clamped max(1, mw) per channel rather than scaling the whole vector.
- **Belongs to:** `packages/fluid-engine` (`shaders.ts: paintSplatShader`)

---

## Fixed

_(none yet)_
