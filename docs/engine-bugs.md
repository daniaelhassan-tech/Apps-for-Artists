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

### B3 — Full-mix dollop replaces the swirl, doesn't emerge from it

- **Status:** unblocked by B2 (now ready to implement), but the "full mix"
  feature itself isn't in this worktree's `apps/web-demo` — the testbed only
  has brush / knife / clear. Tracked for the gameplay layer to consume once
  the full-mix UI returns.
- **Found in:** web-test.html (earlier iteration)
- **Repro:** Paint several pigments, tap `full mix`. The 1.4s stir animation runs (palette knife circles in the center), and at the end a uniform JS-computed mix color is dropped as a clean dollop. The stir is theater — the dollop is mathematically correct but isn't actually produced _by_ the stirring.
- **Root cause:** without true diffusion, no amount of stirring can produce a uniform mixed color through fluid mechanics alone. The earlier full-mix path papered over this by computing the mix in JS (SubtractiveMixer) and depositing it as a single splat.
- **Fix:** B2 now lands diffusion. When the full-mix feature is reintroduced, it should:
  1. Drive the stir with the velocity field (a circular swirl in the mix area) for ~1.4s.
  2. Let `DIFFUSION_RATE` (default 0.04) homogenize the dye during and after the stir — roughly 0.5–1s converges.
  3. **Not** deposit a JS-computed dollop on top. The swirled-then-diffused dye IS the mixed result.
  4. Use `SubtractiveMixer` only for the scoring path (ΔE to target), not for the on-canvas color.
- **Belongs to:** the gameplay layer that owns the full-mix UI (consumes `@afa/fluid-engine`).

### B4 — Display shader's max-channel cap may desaturate over-saturated mixes

- **Status:** fixed (sleepy-wozniak-7bad51, 2026-05-13)
- **Found in:** code review
- **Repro:** None confirmed. Look at the wet-mix output for extreme high-intensity inputs where `wetMix` exceeds 1.0 on a channel.
- **Root cause:** in `paintSplatShader`, `wetMix = wetMix / max(mw, 1.0)` divided all three channels by the max channel when over 1.0. This preserved hue ratios but, if `SPLAT_INTENSITY` were ever raised >1, would silently desaturate the whole pixel when only one channel saturated. With the current `K=1.0` config and geometric-mean wet-mix the cap never fired, so this was a defensive change rather than a visible-bug fix.
- **Fix landed:** replaced the vector-scale cap with `wetMix = clamp(wetMix, vec3(0.0), vec3(1.0))`. For inputs in [0,1] with `uMixStrength` in [0,1] this is a no-op (geometric mean stays ≤ 1); only kicks in if future tuning pushes a channel past 1.
- **Belongs to:** `packages/fluid-engine` (`shaders.ts: paintSplatShader`)

---

## Fixed

### B1 — `add` mode spreads the top color instead of integrating

- **Status:** fixed (sleepy-wozniak-7bad51, 2026-05-13)
- **Found in:** web-test.html (and presumably on-device once the APK is in hand)
- **Repro:** Select PR112 (red), paint a stroke across the mix zone. Select PB15:0 (blue), paint a stroke over the red. Result reads as mostly blue with a thin purple seam, not as a region of mixed purple.
- **Root cause:** the paint-splat shader did a geometric-mean wet-mix per splat, but `splatSegment` lays up to 32 sub-splats per pointer segment, and at the brush center the shader's `updateStrength` was 1 — fully replacing the pixel with `wetMix` every splat. Each splat decayed the base exponentially (`base ^ (1-m)`) and added new color, so over a stroke the base channel converged to 0 and the pixel asymptoted toward pure new color regardless of `MIX_STRENGTH`. The math at any single sub-splat was correct; the per-frame iteration is what killed integration.
- **Fix landed:**
  - Split the shader's `updateStrength` into a `spatialMask` (where the splat lives) and a `perFrameRate` (how strongly it mixes per splat).
  - On bare canvas (`wetness=0`) `perFrameRate=1.0` so first paint deposits at full strength.
  - On already-painted pixels (`wetness=1`) `perFrameRate=0.06`, so repeated splats ASYMPTOTE to `wetMix` instead of overshooting toward pure new color.
  - Bumped `MIX_STRENGTH` from 0.15 → 0.5 so `wetMix` is now a true geometric-mean 50/50 target.
  - Alpha still ramps to 1 via `spatialMask` so subsequent strokes see a wet pixel.
- **Belongs to:** `packages/fluid-engine` (`shaders.ts: paintSplatShader`, `config.ts`)

### B2 — No true diffusion in the dye field

- **Status:** fixed (sleepy-wozniak-7bad51, 2026-05-13)
- **Found in:** web-test.html (user feedback: "I think we need true diffusion")
- **Repro:** Paint two distinct color regions adjacent to each other. Switch to `mix` and drag through their boundary. The colors swirl mechanically (advection moves dye via velocity) but never homogenize chemically the way real paint does when stirred.
- **Root cause:** the simulation was pure stable-fluids — advection + pressure projection. Dye was just transported by the velocity field with `DENSITY_DISSIPATION = 0`. There was no diffusion term, so two pigments at adjacent pixels never blended toward a single mixed color regardless of how long you stirred.
- **Fix landed:**
  - New `diffusionShader` in `packages/fluid-engine/src/shaders.ts` — 5-tap (center + 4 neighbors) forward-Euler heat step.
  - New `DIFFUSION_RATE` config knob (default 0.04) in `config.ts`. `0` disables the pass entirely; ~0.04 homogenizes a stirred region in roughly 0.5–1s at 60fps without visibly bleeding edges during normal painting.
  - New pass in `step()` after dye advection — `curl → vorticity → divergence → pressure → grad-subtract → advect velocity → advect dye → diffuse dye`.
  - Diffuses RGB AND alpha together so the "paint presence" signal stays consistent with the color it represents.
- **Belongs to:** `packages/fluid-engine` (`shaders.ts: diffusionShader`, `simulation.ts: step()`, `config.ts: DIFFUSION_RATE`)
