# Fluid Demo — Stable Fluids tuned for paint

This module is the Phase 1 thin-slice exploration of moving from procedural Skia paint rendering to a real GPU-driven fluid simulation. Drag a finger on the screen and paint smears with viscous flow.

It is vendored Dobryakov source ported to TypeScript + `expo-gl`, intentionally kept inside `apps/mobile/` (not extracted to a package) until we know whether the approach is worth investing in. If it is, the simulator + WebGL plumbing graduate to `@afa/fluid-engine`.

## Why stable fluids?

Stable fluids (Jos Stam, 1999) is the Navier–Stokes solver everyone reaches for in real-time graphics. It is:

- Mobile-feasible — Pavel Dobryakov's [WebGL Fluid Simulation](https://github.com/PavelDoGreat/WebGL-Fluid-Simulation) ships on iOS and Android phones at 60fps
- Open-source — MIT-licensed reference implementation we can vendor
- Composable — distinct passes (advection, projection, splatting) that we can swap, replace, or layer atop

**Stable fluids is not designed for paint.** Paint is non-Newtonian (yield stress, shear-thinning, holds peaks). Stable fluids is Newtonian and effectively inviscid. The gap between "stable fluids" and "paint" is real and we close it through:

1. **Aggressive damping**: `VELOCITY_DISSIPATION` set high so paint decelerates fast (sticky)
2. **No vorticity**: `CURL ≈ 0` so paint doesn't swirl on its own
3. **Slow dye dissipation**: paint persists where you put it instead of fading
4. **Rendering tricks** (the bigger lever): substrate texture, density-gradient specular sheen, wetness — most of the "paint feel" actually lives in the display shader, not the physics. (Phase 2.)

If after Phase 1 the artifact still reads as "smoke", we have two pivot options:

- **SPH (Smoothed Particle Hydrodynamics)** — Lagrangian; particles carry color and naturally form blobs. Better paint feel at the cost of harder rendering and particle-count limits on mobile.
- **MPM (Material Point Method)** — hybrid grid+particle solver, gold standard for paint-like behavior but the highest implementation cost.

Both can layer on top of the stable-fluids substrate later. The decision point is after Phase 1 evaluation on device.

## Why not Skia?

Skia (the current paint-mixing game in `App.tsx`) is procedural: dollops are stamped sprites with carefully tuned visual rules. It cannot react to physics — the knife doesn't _push_ paint, it stamps a smear shape that happens to look paint-like. That ceiling is what we're trying to break through with a GPU fluid sim.

## Coordinate conventions

- Pointer input arrives normalized to **[0, 1]** in screen space, **y=0 at top** (matches React Native gesture-handler).
- `simulation.splat()` flips Y internally to GL convention (y=0 at bottom).
- Splat radius is in normalized FBO units.
- Color uniforms are linear-light RGB (sRGB → linear conversion done in `paint.ts`).

## Tuning knobs

All paint-feel constants live in `simulation.ts` as `PAINT_CONFIG`. The ones that matter most:

| Knob                   | Default | Higher →                               | Lower →                     |
| ---------------------- | ------- | -------------------------------------- | --------------------------- |
| `VELOCITY_DISSIPATION` | 3.5     | Stickier, paint stops sooner           | Looser, smoke-like flow     |
| `DENSITY_DISSIPATION`  | 0.5     | Paint fades faster                     | Paint persists indefinitely |
| `CURL`                 | 2       | Swirly, smoke-like vorticity           | Calm, no spontaneous motion |
| `PRESSURE`             | 0.8     | More incompressibility carried forward | Faster pressure relaxation  |
| `PRESSURE_ITERATIONS`  | 20      | More incompressible (smoother smears)  | More compressible, cheaper  |
| `SPLAT_RADIUS`         | 0.18    | Wider strokes                          | Finer lines                 |
| `SPLAT_FORCE`          | 5000    | Stronger momentum injection            | Softer touch                |
| `SIM_RESOLUTION`       | 512     | Sharper velocity field, slower         | Coarser, faster             |
| `DYE_RESOLUTION`       | 1024    | Sharper paint, more memory             | Softer paint, less memory   |

## Architectural shape

```
apps/mobile/app/fluid-demo/
  README.md          — this file
  perf-test-plan.md  — how to measure fps + when to re-run
  shaders.ts         — all GLSL as TS template strings
  webgl.ts           — context probe, FBO/DoubleFBO, shader compile/link, blit
  simulation.ts      — FluidSimulation class: step() and render() and splat()
  paint.ts           — paint palette (PIGMENTS → linear-RGB swatches)
  FluidDemo.tsx      — React component: GLView + Gesture.Pan + UI overlays
  index.tsx          — re-exports FluidDemo
```

The simulator imports only from `./shaders` and `./webgl`. It never reaches into `@afa/color-engine` or `@afa/paint-data` — those are consumed only by `paint.ts`, which produces a plain `{r, g, b}` triple. The boundary is intentional: the simulator is colorless, the React layer is the only platform-coupled code, and the shaders are bundler-agnostic strings.

## Deferred to Phase 2

- Extract simulator + webgl helpers into `@afa/fluid-engine` package
- Knife pickup / scoop-and-deposit interaction
- Canvas substrate texture (realistic woven canvas underneath the dye)
- Specular sheen from dye-density gradient (wet-paint highlight)

## Deferred to feature pool

- Audio coupling to splat velocity (ASMR squelch)
- Haptics on splat impulse
- Kubelka–Munk in-shader color mixing
- GPU-side score readback
- Web wrapper
- Pressure-projection re-tuning for paint behavior
- Mixbox licensing evaluation

## A note on TWGL.js

The original plan called for TWGL.js as a lightweight WebGL wrapper. After porting Dobryakov's source, the manual `gl.createShader` / `gl.compileShader` / `gl.linkProgram` plumbing in `webgl.ts` ended up being a 1:1 mapping for what `twgl.createProgramInfo` would have produced. Adding TWGL on top would have been a layer of indirection for the same code, so it's not in Phase 1.

If Phase 2 extracts this into `@afa/fluid-engine`, TWGL becomes more attractive: its uniform-by-name `setUniforms({uVelocity: tex, dt})` pattern collapses the per-frame `gl.uniform1i / gl.uniform2f / ...` boilerplate considerably, and `createBufferInfoFromArrays` is cleaner than the hand-rolled blit quad. We'll revisit at extraction time.

## Attribution

Core fluid simulation ported from Pavel Dobryakov's WebGL-Fluid-Simulation (MIT License, Copyright © 2017 Pavel Dobryakov). License text is preserved in shader and source-file headers. The original is here: https://github.com/PavelDoGreat/WebGL-Fluid-Simulation
