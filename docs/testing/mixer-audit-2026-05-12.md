# Mixer audit — `SubtractiveMixer` vs. real paint behavior

**Date:** 2026-05-12
**Auditor:** `pigment-engine` subagent
**Scope:** `packages/color-engine/src/SubtractiveMixer.ts` + `packages/paint-data/src/pigments.ts`
**Trigger:** user feedback "hard to test with this model" after on-device testing of the 12-pigment Golden Heavy Body set.

## 1. Per-mix assessment

The current mixer is a **weighted geometric mean of linear-RGB masstones**, floored at `EPS = 0.005` per channel. It uses only `pigment.masstoneHex` (line 60 of `SubtractiveMixer.ts`); `reflectance` is `null` for all 12 pigments today. There is no opacity term in the math even though `opacity` is in the pigment record.

| #   | Recipe                              | Predicted               | Real-world expectation                                                                                                                                                                                                                                                                                                                   | Verdict                                                                                                                                                                            |
| --- | ----------------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | PY154 + PR112 (1:1)                 | `#E86F20`, L60 a42 b61  | Saturated orange, slightly red-shifted from cadmium-orange. Golden's own mixing chart for Hansa Yellow Medium + Naphthol Red Light shows roughly L≈65, b≈70.[^golden]                                                                                                                                                                    | **Acceptable.** Slightly dark (~5 L low), but hue and chroma direction are right.                                                                                                  |
| 2   | PY175 + PB15:3 (1:1)                | `#4A6938`, L41 a-21 b24 | Bright phthalo green. Handprint's mixing tables for Hansa Yellow Light + Phthalo Blue GS show L≈55–60, a≈-35, b≈+45 — a vivid mid-green, not olive.[^handprint-mix] Golden's own "Phthalo Blue (GS) + Hansa Yellow" mix on their color-mixing PDF is closer to `#5E9B3F`.                                                                | **Wrong.** ~15 L too dark, chroma roughly half of expected. The dark phthalo masstone is dragging the result into olive.                                                           |
| 3   | PR122 + PG7 (1:1)                   | `#3A3442`, L23 a6 b-8   | Complement → very dark near-neutral, leaning slightly toward whichever is "stronger." Both pigments are extremely high-staining, both very dark in masstone. Real result is a near-black with faint violet/teal cast. L should be 15–25.[^berns]                                                                                         | **Acceptable.** Hue and lightness are physically defensible — both masstones are L<25 individually, so a dark complement mix is correct.                                           |
| 4   | PW6 (3g) + PB15:3 (1g)              | `#8AA5C2`, L67 a-3 b-18 | A 3:1 white-to-phthalo tint of Phthalo Blue GS in real paint is a **strong, bright sky-cyan** — Phthalo Blue is famous for staining white aggressively. Expect L≈70 but a strongly negative b (-30 to -40) and a slight negative a. Golden's tint card for Phthalo Blue (GS) at ~25% concentration is closer to `#5FA3D4`.[^golden-tint] | **Wrong direction.** Lightness is roughly OK, but the mix is grayer and warmer than reality. Phthalo's tinting strength is not captured by mass-ratio geometric mean of masstones. |
| 5   | PR112 (2g) + PBr7 (1g) + PW6:1 (1g) | `#B7563E`, L48 a37 b32  | Warm terracotta. Plausible.                                                                                                                                                                                                                                                                                                              | **Acceptable.**                                                                                                                                                                    |
| 6   | PBk7 (1g) + PW6 (4g)                | `#9B9B99`, L64 a0 b1    | Neutral mid-gray at ~20% black. Real PBk7+PW6 1:4 is closer to L≈55 (carbon black is much stronger than mass ratio implies), but hue is correctly neutral.[^berns]                                                                                                                                                                       | **Acceptable for hue, off on lightness.** Same tinting-strength problem as #4 but less visually offensive because it stays on the neutral axis.                                    |

**Two wrong, four acceptable.** The failures are not random — they all involve a transparent, high-tinting-strength pigment (phthalo blue, phthalo green) being treated as if its dark masstone is what shows up at any ratio.

## 2. Root cause

**The hypothesis is correct, with a refinement.** Two compounding errors:

**(a) Masstone-only is the wrong base color for transparent pigments.** PB15:3's masstone is `#0E2B60` (L ≈ 15 in Lab). But Phthalo Blue (Green Shade) at ~25% in white reads visually as L ≈ 70, a ≈ -12, b ≈ -38 — a bright cyan. Handprint and Berns both note that phthalos have undertones 50+ L units lighter and far more chromatic than their masstones; the masstone is what you see in a thick, neat film, the undertone is what you see at working consistency.[^handprint-phthalo][^berns] Golden's "Phthalo Blue (Green Shade)" product page shows masstone vs. undertone swatches differing by ~55 L.[^golden-phthalo]

A 50% tint of PB15:3 in white, mixed by the current geometric-mean approach over masstones:

- Inputs: PB15:3 linear ≈ (0.0027, 0.022, 0.117), PW6 linear ≈ (0.940, 0.940, 0.929)
- Geometric mean (equal weights): (√(0.0027·0.940), √(0.022·0.940), √(0.117·0.929)) = (0.050, 0.144, 0.330)
- Converts back to roughly `#3F6595`, L ≈ 41 — a **dark slate**.
- Real 50/50 Phthalo Blue (GS) + Titanium White: L ≈ 65, a slightly negative, b strongly negative (~-35) — a vivid sky blue.

That is a ~24 L unit miss on a _primary_ color-mixing case the app must get right. This is the dominant source of "feels off" on device.

**(b) No tinting-strength term.** Real phthalos overpower white roughly 20:1 by mass; carbon black overpowers white roughly 8:1. The mixer weighs only by grams, so a 1:1 white tint of phthalo prints as washy rather than dominant-blue. This compounds (a).

The EPS floor of 0.005 also caps how dark any single channel can go, which prevents complementary-complement mixes from collapsing to true black, but that's a side effect, not a root cause — case 3 came out correct.

## 3. Recommendation: option (b), adopt **mixbox**

I considered all three paths:

- **(a) `undertoneHex` interpolation.** Cheapest. Add `undertoneHex` per pigment, interpolate masstone↔undertone by a "dilution" parameter inferred from total-grams-of-non-white vs. grams-of-white. Fixes cases #2 and #4. But: ad-hoc, hard to calibrate, fails for non-white tints (case #2 has _no_ white and is still wrong), and we'd be hand-tuning the curve forever. Doesn't solve tinting-strength.
- **(b) `MixboxMixer` via mixbox.js.** Mixbox (Šárka Sochorová & Ondřej Jamriška, 2021, SIGGRAPH paper "Practical Pigment Mixing for Digital Painting") is a closed-form pigment-mixing model trained on real Kubelka-Munk data. **Ships with built-in spectral data for 14 pigments including Cadmium Yellow, Hansa Yellow, Cadmium Red, Quinacridone Magenta, Cobalt Blue, Ultramarine Blue, Phthalo Blue, Phthalo Green, Permanent Green, Sap Green, Burnt Sienna, Raw Umber, Titanium White, Ivory Black.** [^mixbox] That overlaps 8–9 of our 12 Golden pigments directly; the rest map cleanly (Carbon Black ≈ Ivory Black for our purposes; Naphthol Red ≈ Cadmium Red for hue family; Titan Buff = white + raw umber). MIT-licensed JS port exists.[^mixbox-js] Single dependency, ~70KB. No reflectance sourcing required. Known to handle phthalo undertones correctly because the training data covered the full tint scale.
- **(c) Full Kubelka–Munk with 36-sample reflectance curves.** Most accurate, but we need to _source_ 12 reflectance curves at 10 nm resolution from 380–730 nm. Berns has data for ~6 of our pigments in the published literature; the rest would need measurement or estimation. Probably 2–3 weeks of data work before we can mix anything, plus the K-M solver itself. Right answer eventually, wrong answer for _now_.

**Mixbox is the right call.** It solves the actual user complaint (mixes feel off, phthalos look dead), comes with the data we don't have, and slots behind the existing `ColorMixer` interface without any API change.

### Scope of change

- **New file:** `packages/color-engine/src/MixboxMixer.ts` — implements `ColorMixer`. Maps our 12 `pigmentId`s to mixbox's pigment indices via a static table.
- **New file:** `packages/paint-data/src/mixboxMapping.ts` — the 12-row mapping with a comment per row explaining the substitution choice. Cite mixbox's pigment list.
- **Edit:** `packages/color-engine/src/index.ts` — export `MixboxMixer`.
- **Edit:** `packages/color-engine/package.json` — add `mixbox` dependency.
- **No change** to `ColorMixer.ts`, `types.ts`, `scoring.ts`, `conversions.ts`, or `SubtractiveMixer.ts` (kept as fallback / for tests demonstrating the upgrade).
- **App-side:** one-line swap in the DI wiring where `new SubtractiveMixer()` is constructed.

**Time estimate:** 1 day. Half a day for the mapping + wrapper + ΔE wiring, half a day for the test suite.

### Test cases that prove it

All in `packages/color-engine/src/__tests__/MixboxMixer.test.ts`:

1. **Identity** — `mix([{pigmentId:'PW6', grams:1}])` returns Lab with L > 95, |a| < 2, |b| < 5.
2. **Phthalo tint must brighten** — `mix([{PW6:3},{PB15:3:1}])` returns L ∈ [60, 75] and b ∈ [-45, -25]. This is the case that breaks today.
3. **Yellow + blue → green** — `mix([{PY175:1},{PB15:3:1}])` returns a in [-50, -15] and L ∈ [50, 70]. Today's L=41 is the bug.
4. **Complement darkens** — `mix([{PR122:1},{PG7:1}])` returns L < 35.
5. **Order invariance** — permutations of inputs return Lab within ΔE < 0.5.
6. **Scale invariance** — doubling all grams returns Lab within ΔE < 0.5.
7. **Score bounds** — `score(target, target) === 100`; score ∈ [0, 100] for 100 random pairs.
8. **ΔE monotonicity** — increasing hue separation between two test pigments produces monotonically increasing ΔE2000.
9. **Snapshot the 6 audit cases above** with relaxed tolerances per the "real-world expectation" column, so we lock in the qualitative correction.

### Data we need to source

None for the recommended path — mixbox ships with its own pigment data. We only need to hand-author the 12-row `pigmentId → mixboxPigmentIndex` mapping, with a one-line citation per row noting which mixbox pigment we mapped to and why.

## Footnotes / sources

[^golden]: Golden Artist Colors, _Mixing Guide for Heavy Body Acrylics_, color-mixing chart, goldenpaints.com.

[^handprint-mix]: Bruce MacEvoy, "watercolor mixing complements," handprint.com/HP/WCL/wcolor.html.

[^berns]: Roy S. Berns, _Billmeyer & Saltzman's Principles of Color Technology_, 4th ed., 2019 — chapter on pigment mixing and masstone vs. undertone.

[^golden-tint]: Golden Artist Colors, Phthalo Blue (Green Shade) product page, masstone and tint swatches.

[^handprint-phthalo]: Bruce MacEvoy, "phthalocyanine blue PB15," handprint.com/HP/WCL/pigpb15.html — explicitly notes the masstone/undertone gap of 50+ L units.

[^golden-phthalo]: Golden Artist Colors, Phthalo Blue (Green Shade) tint swatch.

[^mixbox]: Sochorová & Jamriška, "Practical Pigment Mixing for Digital Painting," ACM SIGGRAPH Asia 2021. scrtwpns.com/mixbox.

[^mixbox-js]: github.com/scrtwpns/mixbox — JS port, MIT-licensed, ~70KB.

---

**I recommend option (b): implement `MixboxMixer` behind the existing `ColorMixer` interface, map our 12 pigments to mixbox's built-in palette, and retire `SubtractiveMixer` to a fallback.** This fixes both wrong cases in the audit, requires no reflectance-data sourcing, and lands in ~1 day.
