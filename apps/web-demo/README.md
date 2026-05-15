# Paint Fluid — web tuning harness

A single self-contained HTML file (`index.html`) that runs the same fluid simulation as the React Native demo in [`apps/mobile/app/fluid-demo/`](../mobile/app/fluid-demo/), but in any browser. **Purpose: a fast iteration loop for tuning shader parameters without rebuilding native.**

## How to use

Open `apps/web-demo/index.html` in a browser. No dev server, no build step, no Expo. Drag to paint.

### Engine toggle

The top of the tuning panel has a **particles | dye (legacy)** toggle:

- **particles** (default) — the new GPU pigment-particle renderer. Velocity solver unchanged, but pigment lives on per-particle state textures, deposits additively each frame, and resolves via Beer–Lambert. Order-independent overlap; thickness-based opacity. Mirrors `packages/fluid-engine/src/particles/`.
- **dye (legacy)** — the original Eulerian dye-texture renderer with geometric-mean wet-on-wet mixing and alpha-as-thickness. Has the covering / draw-order / muddying artifacts the particle engine fixes.

Switching engines clears the canvas (so artifacts from the previous engine don't bleed into the new one). The recipe panel persists since it's CPU-only and shared by both engines.

The right-side panel exposes the live tuning knobs:

| Slider               | Affects                                                                         |
| -------------------- | ------------------------------------------------------------------------------- |
| splat intensity      | Per-stamp paint opacity (linear-RGB multiplier)                                 |
| mix strength         | Wet-on-wet color blending. 1 = strict layer, 0.5 = 50-50 mix, →0 = barely tints |
| splat radius         | Stroke width                                                                    |
| brush shape          | 0 = round Gaussian, 1 = rounded-rectangle stamp (paintbrush/knife)              |
| splat force          | Velocity push per stamp                                                         |
| velocity dissipation | How fast momentum dies                                                          |
| shading              | Diffuse-gradient highlight intensity (wet-paint sunlight)                       |
| edge clarity         | Smoothstep alpha remap (soft → crisp anti-aliased edges)                        |
| wet sheen            | Blinn-Phong specular highlight                                                  |
| settle delay         | ms of no input before sim auto-pauses                                           |

Plus tools:

- **brush / knife** (bottom-left) — knife mode pushes paint without depositing new pigment
- **clear** (bottom-right) — wipes the canvas and the recipe
- **recipe tracker** (above palette) — live readout of the predicted mix color from what's been deposited

When you find a tuning you like, hit **copy values**. The values are formatted to paste back into `PAINT_CONFIG` in [simulation.ts](../mobile/app/fluid-demo/simulation.ts).

## Architectural status

This is a **tuning harness**, not the production renderer. The mobile build runs the same shaders, the same simulation logic, and reads the same constants from `PAINT_CONFIG`. When the two diverge (typically because a feature was added here first), the mobile shaders + simulation should be re-synced before shipping. The latest known-good sync state is recorded in the most recent `apps/web-demo/index.html ↔ apps/mobile/app/fluid-demo/` commit.

## Features still in code but hidden from the panel

These are wired in the shaders and `FluidConfig` but no longer have UI sliders (they're set to 0 in the current preset, and were taking up panel space):

- `DENSITY_DISSIPATION` — paint fade rate
- `CURL` — vorticity / spontaneous swirling
- `SHEAR_THIN` — non-Newtonian rest-stickiness (heavy-body acrylic feel)
- `YIELD_STRESS` — Bingham plastic threshold (gel/toothpaste feel)

To re-expose any of these, add a `<div class="control-row">` slot in `index.html` and a `bind('<name>', …)` call. The underlying constants and shader plumbing are all still there.

## Hidden non-Newtonian dials

The non-Newtonian features (shear-thinning, Bingham yield-stress) are real and tested but aren't perceptually satisfying without further tuning — they read as "subtle behavior change" rather than "feels like thick paint". Likely a phase-2 problem to revisit.

## Known open issue

There's a residual glow / brightness leak in some edge cases — exact reproduction still TBD. Most likely related to the dye field's alpha being decoupled from RGB after advection. Park for now; the artifact is acceptable for current testing.
