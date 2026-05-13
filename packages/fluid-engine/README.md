# @afa/fluid-engine

WebGL fluid simulation tuned for paint-mixing. Renders into an `expo-gl` `GLView`, exposes a React component + imperative ref API to consumers. **No game logic lives here** — consumers handle pigments, target colors, scoring, recipes, palettes, gestures, and UI on top.

## Usage

```tsx
import { FluidCanvas, type FluidEngineHandle } from '@afa/fluid-engine';
import { useRef } from 'react';

function MyScreen() {
  const ref = useRef<FluidEngineHandle>(null);

  return (
    <>
      <FluidCanvas
        ref={ref}
        // optional config override; anything not provided uses PAINT_CONFIG defaults
        config={{ BRUSH_SHAPE: 0.8 }}
        onReady={(diag) => console.log('format:', diag.formatRGBA)}
        onFailure={(reason) => console.warn(reason)}
      />
      {/* your gesture handler, palette UI, etc. */}
    </>
  );
}

// Inside a gesture handler or pointer callback:
ref.current?.splatSegment(prevX, prevY, x, y, { r: 0.9, g: 0.05, b: 0.03 });
ref.current?.clearVelocity(); // on pointer-up
ref.current?.clear(); // wipe canvas
```

Coordinates are normalized `0..1` with origin top-left (matches `react-native-gesture-handler`). Colors are linear-RGB triples — the consumer is responsible for any sRGB-to-linear conversion (helpers in `@afa/color-engine`).

## Public API

| Export              | Kind            | Purpose                                                                       |
| ------------------- | --------------- | ----------------------------------------------------------------------------- |
| `FluidCanvas`       | React component | Mounts the GL canvas, owns the render loop                                    |
| `FluidEngineHandle` | TS interface    | The ref API: `splat`, `splatSegment`, `clear`, `clearVelocity`, `diagnostics` |
| `SplatInput`        | TS type         | `{ x, y, dx, dy, color }` — payload for a splat                               |
| `FluidConfig`       | TS type         | Full tunable configuration shape                                              |
| `PAINT_CONFIG`      | constant        | Default tuning (the paint-feel preset)                                        |
| `DiagnosticReport`  | TS type         | Capabilities + framebuffer sizes for diagnostics overlays                     |

## Boundary rule

The engine knows nothing about:

- Pigments, paint palettes, hex codes
- Target colors, scoring, recipes
- Gestures, touch events, pointer state
- Game state, modes, scenes

If any of those concepts leak into `packages/fluid-engine/src/`, the boundary is broken. Consumers add them as their own layer.

## Architecture (internal)

Internal modules — these are implementation detail and may change. Consumers do not import from them directly.

```
src/
  index.ts          public re-exports
  FluidCanvas.tsx   React component, GLView lifecycle, RAF loop, useImperativeHandle
  config.ts         FluidConfig type + PAINT_CONFIG default preset
  types.ts          public types (SplatInput, FluidEngineHandle, DiagnosticReport)
  simulation.ts     FluidSimulation class — pure GL pipeline, no React
  shaders.ts        GLSL strings (ported from Pavel Dobryakov's WebGL-Fluid-Simulation, MIT)
  webgl.ts          GL helpers (FBO creation, shader compile, blitter, capability probe)
```

The simulator runs a stable-fluids pipeline (Stam-style: curl → vorticity → divergence → pressure projection → gradient subtract → advection of velocity, then dye) tuned for paint behavior. See the tuning knobs in `PAINT_CONFIG` and the live tuning harness at `apps/web-demo/index.html`.

## Attribution

Core fluid math ported from Pavel Dobryakov's [WebGL-Fluid-Simulation](https://github.com/PavelDoGreat/WebGL-Fluid-Simulation) (MIT, © 2017 Pavel Dobryakov). License attribution preserved in `shaders.ts`. Paint-specific adaptations — wet-on-wet mixing, gel-medium alpha, super-ellipse brush shape, sheen, edge clarity, auto-freeze, etc. — are this project's own contributions.

## Known limitations

- Half-float color buffer is required; devices without `OES_texture_half_float` or `EXT_color_buffer_float` will fail context creation (surfaced via `onFailure`).
- Residual brightness leak at some splat edges, parked for future tuning.
- Non-Newtonian features (`SHEAR_THIN`, `YIELD_STRESS`) are wired in shaders but default off (0) — they need re-tuning to be perceptually satisfying.
