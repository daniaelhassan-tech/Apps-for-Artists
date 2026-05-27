# @afa/color-engine

Pure-function color math for Apps for Artists — pigment mixing, ΔE2000 perceptual scoring, inverse-recipe search, palette-harmony analysis. No React, no DOM, no Expo dependencies. Lives behind a `ColorMixer` interface so the mixer implementation (currently `SubtractiveMixer`; future Kubelka–Munk / spectral) is swappable.

## Value / hue / chroma — the canonical color vocabulary

Every surface in this app that describes color qualitatively uses the same three axes. Internally they're derived from CIE Lab; user-facing surfaces render them as painter-language phrases, never as axis-labelled readouts.

| Axis       | What it measures              | Lab derivation                                 | Example phrases                                         |
| ---------- | ----------------------------- | ---------------------------------------------- | ------------------------------------------------------- |
| **Value**  | Lightness                     | `L*` (0 = black, 100 = diffuse white)          | "soft contrast", "moderate contrast", "wide contrast"   |
| **Chroma** | Saturation / colorfulness     | `C* = √(a*² + b*²)` (distance from grey)       | "muted intensity", "medium intensity", "bold intensity" |
| **Hue**    | Warm/cool tilt of the palette | `h = atan2(b*, a*)` placed in warm/cool sector | "warm tones", "cool tones", "balanced tones"            |

These three words — value, hue, chroma — are the canonical vocabulary. CONTEXT.md is the source of truth for the term definitions and the rules about avoiding synonyms ("lightness", "saturation", "warmth", "intensity", "tone") in user-facing copy.

The same axes feed:

- **`describePaletteHarmony`** — the photo-paint-game session reward (headline + chip row).
- The future **tuner** inside color-match-game (live haptic feedback as the player nears the target on each axis — deferred, not yet built).
- Any per-card scoring breakdown that drills into accuracy by axis.
- Future surfaces that describe color qualitatively.

Adding a fourth axis would be a real domain commitment, not a quick addition. Three is the canonical count.

## Painter-language rendering

User-facing chip rendering avoids axis-labelled readouts. The colon form (`hue: warm`) reads as a dashboard and is explicitly avoided.

```
A warm, harmonious palette.
warm tones · wide contrast · medium intensity
```

Each phrase corresponds to one axis (hue → value → chroma) but the axis name is never shown. The `HarmonyChip.axis` field is preserved in the function's return so analytics and icon-mapping code can route by axis identity — only the `phrase` field is rendered to the user.

## Modules

| Module                               | Purpose                                                                                |
| ------------------------------------ | -------------------------------------------------------------------------------------- |
| `conversions`                        | hex / RGB / linear-RGB / XYZ / Lab interconversion                                     |
| `scoring`                            | ΔE2000 perceptual distance, score-from-ΔE mapping, score bands                         |
| `SubtractiveMixer` / `NaiveRGBMixer` | Two `ColorMixer` implementations (subtractive is the default; naive RGB is a fallback) |
| `targetGeneration`                   | Random reachable targets + `findRecipeFor` inverse-mix search                          |
| `snapNearMix`                        | Project an external Lab target onto the closest mixable color from a pigment subset    |
| `describePaletteHarmony`             | Holistic palette-harmony evaluation along value / hue / chroma                         |
| `hints`                              | Hint-text generation, recipe-move suggestions, color naming                            |

All modules are pure — no I/O, no side effects, no random source unless explicitly passed via `rng`. Test via Vitest in `src/__tests__/`.

## Mixer contract

Modules that need to evaluate a recipe go through the `ColorMixer` interface, not a concrete implementation:

```ts
interface ColorMixer {
  mix(recipe: readonly MixInput[]): Lab;
}
```

This is what lets `findRecipeFor` / `snapNearMix` work today against subtractive mixing and tomorrow against Kubelka–Munk without algorithmic changes.
