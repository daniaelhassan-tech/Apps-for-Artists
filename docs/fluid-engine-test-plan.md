# Fluid engine — paint-behavior test plan

Test cases for `@afa/fluid-engine` and the `apps/web-demo/index.html` tuning harness.
Each test has a programmatic version (drive via `preview_eval` against the web-demo,
or as a vitest under `packages/fluid-engine/src/__tests__/` once a headless WebGL
adapter exists) and an on-device eyeball version (open the mobile FluidDemo).

Sampling helpers used by the web-demo tests (paste into `preview_eval`):

```js
function sampleScreen(x, y) {
  render();
  const px = Math.floor(x * gl.drawingBufferWidth);
  const py = Math.floor((1 - y) * gl.drawingBufferHeight);
  const buf = new Uint8Array(4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf);
  return [buf[0], buf[1], buf[2], buf[3]];
}
function settle(n) {
  for (let i = 0; i < n; i++) step(1 / 60);
}
```

Each test follows the structure: **setup → action → invariants**. An invariant
failing means the bug has regressed.

---

## T1 — B1: Top color does not push over bottom

**Bug:** Splat-on-paint asymptotically converges to the new color regardless of
`MIX_STRENGTH`, because `splatSegment` fires up to 32 sub-splats per pointer event
and each one fully replaces RGB at the splat center.

**Setup:** Clear; paint a red blob at (0.5, 0.5); settle 20 frames.
**Action:** Paint a single splat of blue at (0.5, 0.5); settle 20 frames.
**Invariants:**

- The sampled pixel at (0.5, 0.5) has `r > b`. (Red has not been overwritten by blue.)
- The pixel's brightness `(r+g+b)/3` is within ±20% of the original red.

---

## T2 — Alpha stays bounded by the splat (no outward glow)

**Bug:** Earlier diffusion shader bled alpha outward each frame, growing a halo
of fractional-alpha paint around the deposited region.

**Setup:** Clear; paint a single splat at (0.30, 0.50); settle 120 frames.
**Action:** Probe alpha at pixels far outside the deposited splat
(e.g. (0.45, 0.50), (0.50, 0.50), (0.55, 0.50)).
**Invariants:**

- All probe alphas are 0. The painted region did not creep outward over time.

---

## T3 — Bare canvas does not darken transported paint (alpha-weighted advection)

**Bug:** Hardware bilinear sampling of the dye treats `bare = (0,0,0,0)` as a
"black" tap, pulling painted pixels toward 0 RGB as paint advects past bare
neighbors.

**Setup:** Clear; paint a single red splat at (0.30, 0.50); settle 20 frames.
**Action:** Sample the leftmost solid-alpha pixel (alpha >= 250) of the painted
strip at y=0.50.
**Invariants:**

- The first solid-alpha pixel's red channel is within ~10% of the interior red.
  (No "black band" at the alpha-feather edge — was 40% darker before the splat
  unpremultiplication fix.)

---

## T4 — Knife on bare canvas does not push paint

**Bug:** Knife mode used to inject velocity everywhere within radius, so dragging
the knife through bare canvas would still push nearby paint via the velocity field.

**Setup:** Clear; paint a red splat at (0.30, 0.50); settle 20 frames; record
the blob's center color.
**Action:** Switch to knife. Run a 30-step drag from (0.70, 0.50) to (0.90, 0.50)
entirely on bare canvas (no overlap with the red blob).
**Invariants:**

- Red blob center color is within ±20 RGB units of the recorded value.
- Total RGB delta < 30. (Knife in bare territory did not move the red.)

---

## T5 — Knife drag through paint moves paint

**Bug:** Inverse of T4 — if the gating is too strict, knife inside paint should
still push.

**Setup:** Clear; paint a red splat at (0.50, 0.50); settle 20 frames.
**Action:** Switch to knife. 30-step drag from (0.30, 0.50) to (0.70, 0.50)
through the blob center.
**Invariants:**

- The blob's center-of-mass shifts in the drag direction.
- Total paint mass (sum of alpha across a wide horizontal strip) is roughly
  preserved (within ±15% — exact conservation depends on dissipation settings).

---

## T6 — No "white halo" around painted edges (premultiplied output)

**Bug:** Display shader emitted unpremultiplied (rgb, a) into a `premultipliedAlpha:true`
WebGL canvas. At bare-alpha pixels with leftover paint-color RGB, the browser
composited `rgb + (1-a)*bg` and produced a pale halo over the cream page bg.

**Setup:** Clear; paint a single red splat at (0.30, 0.50); settle 20 frames.
**Action:** Probe RGB at the leftmost pixel one column before the alpha
transitions from 0 to >0.
**Invariants:**

- That pixel reads (0, 0, 0, 0) exactly. No ghost paint-color RGB stored
  at bare alpha.

---

## T7 — No "black band" at the alpha-feather edge (splat stores unpremultiplied)

**Bug:** Splat shader was storing `color * spatialMask` in dye RGB (premultiplied
by the spatial mask), then the display shader premultiplied again at output.
The double multiplication darkened the feather band by an additional 30-40%.

**Setup:** Clear; paint a single red splat at (0.30, 0.50); settle 20 frames.
**Action:** Sample three pixels on the edge gradient:

- the first solid-alpha pixel
- the second
- a deep-interior pixel
  **Invariants:**
- First-solid pixel's R channel is within ~10% of deep-interior R.
- Confirmed by sampling with `SHADING_STRENGTH = 0` that the dye buffer itself
  stores uniform RGB inside the splat (not just a shading artifact).

---

## T8 — No "dark rivers" through stirred paint (alpha-based diffuse shading)

**Bug:** Display shader's diffuse shading was derived from RGB gradients. When
two colors met inside a painted region after advection mixing, the RGB gradient
tilted the fake normal and darkened the boundary by 30%, producing visible dark
streaks through stirred multi-color paint.

**Setup:** Clear; paint two parallel strokes (red on y=0.40, blue on y=0.60)
across x=[0.30, 0.70]. Settle 20.
**Action:** Switch to knife. Run a zigzag swirl through both lines for 3 passes
of 30 frames each. Settle 60.
**Invariants:**

- Sample a horizontal strip through the painted body. Count "dim" pixels with
  `(r+g+b)/3 < 50` AND alpha > 250. With the fix, dim-pixel count should be
  concentrated at the OUTER rim only, not as multiple internal bands.
- Sample with `SHADING_STRENGTH = 0` and confirm the dye buffer itself is NOT
  storing those dim values (if dye is uniform but display is dim, the bug is
  in shading; if dye is also dim, the issue is advection mixing — track separately).

---

## T9 — Captured-canvas voids do not migrate through paint when stirred

**Bug:** Earlier rectified-diffusion approach allowed alpha to grow inward into
voids but the gating threshold caused canvas-color pixels to expand at fuzzy
edges, smearing through painted regions when the knife pushed them.

**Setup:** Clear; paint a large red blob from x=0.20 to x=0.80 at y=0.50.
**Action:** Switch to knife. Stir vigorously in a tight circle inside the painted
region (r=0.08 around center) for 3 rounds of 36 steps each.
**Invariants:**

- After settling 80 frames, the painted region's outer extent should not have
  expanded outward (alpha at original bare positions still 0).
- The interior of the painted region should not contain wide cream streaks
  (`alpha < 100 && (r+g+b)/3 > 200` indicating cream bg compositing through).

---

## T10 — Paint covers canvas during knife drag (sticky alpha)

**Bug:** Standard semi-Lagrangian advection of dye lets the trailing edge of a
moving stroke become bare canvas, looking like "canvas displaces paint." User
spec is "paint covers canvas, canvas doesn't move."

**Setup:** Clear; paint a red splat at (0.30, 0.50); record center color.
**Action:** Switch to knife. 30-step drag from (0.30, 0.50) to (0.60, 0.50).
**Invariants:**

- The original splat position (0.30, 0.50) still has alpha >= 200 after the
  drag (paint stuck there).
- Pixels along the drag path (0.40, 0.50), (0.50, 0.50) also have alpha > 100
  (paint smeared onto canvas).

> **Known regression of this invariant:** sticky alpha makes the painted area
> grow without bound — paint mass is not conserved during stirring. The
> `feat/paint-conservation` branch will replace this model with mass-conservative
> advection while keeping the visual cleanliness fixes above.

---

## T11 — Color mixing through chemical diffusion (RGB-only)

**Setup:** Clear; paint two splats touching each other, red at (0.30, 0.50) and
blue at (0.36, 0.50). Clear velocity to isolate diffusion from advection.
**Action:** Step the sim 300 frames with `clearVelocity()` before each step.
**Invariants:**

- Red-core sample's red channel decreases from its initial value (red is mixing
  outward).
- Blue-core sample's blue channel decreases (blue is mixing outward).
- Alpha at both cores stays at 255 (diffusion does not modify alpha).

---

## T12 — Bare canvas stays bare during diffusion

**Bug:** Earlier rectified diffusion allowed alpha to grow inward toward voids,
but the same gate could lift alpha at the outer edge of paint where neighborA

> 0.5, producing slow outward leak.

**Setup:** Clear; paint a single splat at (0.30, 0.50); settle 180 frames.
**Action:** Count "leaked-bare" pixels in the [0.00, 0.18] horizontal strip
(well outside the splat) — pixels where alpha > 0 OR any RGB channel > 0.
**Invariants:**

- Count is 0. The painted region did not creep outward via diffusion.

---

## T13 — Specular sheen does not fire at the alpha-feather edge

**Bug:** Previously `c += vec3(spec) * uSheen * dye.a` used raw alpha as the spec
gate, so specular added white light proportionally across the entire fractional-
alpha band, producing a visible "white halo" of dye color over the cream bg.

**Setup:** Clear; paint a single splat at (0.30, 0.50); settle 20 frames.
**Action:** Walk outward from the solid-alpha pixel one row at a time and record
brightness against a baseline (e.g. interior brightness).
**Invariants:**

- No external pixels read brighter than the interior. (Spec gate `smoothstep(0.7,
0.95, dye.a)` kicks in only on solid paint.)

---

## T14 — Defaults reload correctly after slider drag

**Bug:** Browser preserves form state across `location.reload()` so slider values
can persist across page reloads, masking config changes.

**Setup:** Drag any slider; reload.
**Action:** Click the "reset" button OR inspect `MIX_STRENGTH`, `BRUSH_SHAPE`,
`CONFIG.SPLAT_FORCE`, `CONFIG.VELOCITY_DISSIPATION`.
**Invariants:**

- All match `DEFAULTS` in the JS source: `mix=0.15`, `brush=1.0`, `force=2300`,
  `veldiss=2.5`, `diffusion=0.04`.

---

## Known open issues (track but do not gate)

### O1 — Linear-RGB advection mixing produces dim results over many stir cycles

**Symptom:** After repeated knife stirring through a multi-color painted region,
the dye buffer's RGB values drift toward dim mid-tones (e.g. red+blue+blue+red
linear average is darker than any single pigment because PB15:0 has a very low
linear-RGB length).

**Why it happens:** Advection's alpha-weighted bilinear blend averages RGB in
linear-RGB space. With pigments that have very dim linear-RGB values (deep blues,
greens), repeated averaging trends toward zero faster than sRGB-perceived
brightness suggests.

**Possible fixes (out of scope for current iteration):**

- sRGB-space averaging (perceptually closer to expected paint mix, but not physically
  accurate).
- Kubelka-Munk style subtractive averaging in the advection shader (matches
  `SubtractiveMixer` from `packages/color-engine`).
- Reduce mixing rate during transport so colors stay distinct longer.

### O2 — Sticky alpha violates mass conservation

**Symptom:** Painted area can grow indefinitely as the knife drags paint across
bare canvas. There is no upper bound on the total alpha integral over the canvas.

**Status:** Tracked for the `feat/paint-conservation` branch. The fix is to drop
`uStickyAlpha=1` for dye and use standard semi-Lagrangian advection, accepting
that the trailing edge of a moving stroke fades to bare alpha as the paint mass
moves forward. The "canvas displaces paint" perception is then addressed by
keeping alpha-weighted bilerp so transported color stays clean.

---

## Procedure

1. Before merging anything that touches `@afa/fluid-engine` or the web-demo
   shaders, run T1–T14 in the web-demo and confirm all invariants hold.
2. After EAS preview build, run the eyeball version on a real device: paint a
   red stroke, paint a blue stroke crossing it, stir with the knife. Confirm
   visually: no halo, no black band, no dark rivers, no canvas spread.
3. Append new bug entries to `docs/engine-bugs.md` with a corresponding test
   here when discovered.
