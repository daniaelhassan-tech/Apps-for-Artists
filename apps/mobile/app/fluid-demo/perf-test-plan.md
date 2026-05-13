# Fluid Demo — Perf test plan

Repeatable manual perf sweep for the WebGL fluid simulation. Each run takes ~5 minutes.

## Gate

**The fluid sim is acceptable if it sustains ≥30fps in Expo Go on a Pixel 10 Pro under continuous dragging.**

Rationale: Expo Go runs JS in dev mode, no Hermes optimization, with debug overhead. A production EAS build typically runs 2-4× faster on the same device. A 30fps Expo Go reading therefore implies ≥60fps in production on flagship hardware. We trade strict measurement (which would require EAS preview builds, ~10 min each) for compressed iteration.

This is a Phase-1 affordance. Once we pick a config to ship, perf must be re-measured on a production build.

## Target device for Phase 1

- **Pixel 10 Pro (Android 15+)** — primary
- iPhone testing deferred (Phase 1 is Android-first per CLAUDE.md)

## How to run

1. From the repo root: `pnpm -F @afa/mobile start`
2. Open Expo Go on Pixel 10 Pro, scan the QR code, wait for bundle load
3. On the main app screen, tap the small **`fluid`** button at bottom-right (dev only). The fluid demo opens full-bleed.
4. Note the diagnostics overlay (top-right):
   - Format path: should read `WebGL2 RGBA16F` on a Pixel 10 Pro
   - Sim resolution: should match `PAINT_CONFIG.SIM_RESOLUTION` (currently 512)
   - Dye resolution: should match `PAINT_CONFIG.DYE_RESOLUTION` (currently 1024)
5. **Idle baseline**: do not touch the screen. Read fps. Should be 60.
6. **Light drag**: slow finger drag in a small circle for 5 seconds. Read fps.
7. **Heavy drag**: vigorous side-to-side drag, full screen, for 10 seconds. Read fps. This is the limiting test.
8. **Recovery**: lift finger and watch fps return to ~60 within 1 second.

## What to record (paste into the run log below)

| Run date   | Build target | Device       | Config           | Idle | Light | Heavy | Format path    | Notes |
| ---------- | ------------ | ------------ | ---------------- | ---- | ----- | ----- | -------------- | ----- |
| YYYY-MM-DD | Expo Go      | Pixel 10 Pro | sim=512 dye=1024 | \_\_ | \_\_  | \_\_  | WebGL2 RGBA16F |       |

## When to re-run

Mandatory re-run when any of these change:

- `SIM_RESOLUTION` or `DYE_RESOLUTION` in `simulation.ts`
- `PRESSURE_ITERATIONS` (each iteration is a full sim-resolution shader pass)
- Adding a new pass to `step()` (new shader on the critical path)
- Editing the `advectionShader`, `pressureShader`, or any other per-frame fragment shader
- Bumping `expo-gl` or React Native versions

Optional re-run on:

- Tuning constants (CURL, VELOCITY_DISSIPATION, etc.) — these don't change pass count
- Adding new splat targets or input handlers — these change call cadence, not per-frame cost

## Common failure modes and what they tell you

- **Format path says `unsupported`** → device lacks half-float color buffer. The styled error screen renders. Note device model; we may need a 16F fallback path or to drop sim resolution.
- **fps drops to 30 idle** → something other than the sim is stealing cycles (a Reanimated animation in App.tsx, Skia rerender). Check that the fluid demo screen has actually unmounted `<Screen />` (FluidDemo replaces it, doesn't overlay).
- **fps drops to 15-20 on heavy drag** → splat-per-frame budget is the bottleneck. The line-segment splat is currently capped at 32 splats per gesture update; raising or lowering this knob in `simulation.ts:splatSegment` is the lever.
- **fps holds at 60 but visual is choppy** → likely RAF cadence vs sim-step cadence mismatch. Reanimated v4 + Hermes should run RAF at 60Hz; if not, check `react-native-worklets/plugin` is the last babel plugin (it is in our config).

## Run log

| Run date           | Build target | Device | Config | Idle | Light | Heavy | Format path | Notes |
| ------------------ | ------------ | ------ | ------ | ---- | ----- | ----- | ----------- | ----- |
| _baseline pending_ |              |        |        |      |       |       |             |       |
