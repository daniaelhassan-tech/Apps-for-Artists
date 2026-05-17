# Onboarding flow — design stub

**Status:** Stub. Not built in PR `feat/color-match-polish`. To be implemented in a follow-up PR with its own focused review.

## Why a stub, not inline

1. The pigment-pack metadata schema (which pigments belong to which pack, how packs gate the achievable color set) is a load-bearing design decision — future packs inherit from it. It deserves a focused PR.
2. The hint-tier progression (`mixesCompleted`-driven `beginner → intermediate → advanced`, already shipped in this branch) is itself a form of soft onboarding. A first-time player sees only "darken it" / "lighten it" / "warmer" / "cooler" — the simplest possible language. They learn value-first via the hints alone.
3. Shipping without an explicit tutorial lets us watch what real players-on-internal-track struggle with. That's better signal than guessing the right script now.

The Phase 1/2/3 progression below remains the target — this doc captures it so it isn't lost.

## The three onboarding phases

### Phase 1 — Value lesson (2-pigment starter)

**Goal:** Teach value (lightness/darkness) before hue. The single most important concept in mixing per painters' teaching tradition.

**Pigments active:** Just two — Titanium White (`PW6`) and a generic ultramarine blue.

**Target generation:** Constrained to colors achievable with only these two — a range of light to deep blues, no hue rotation possible.

**Hint constraint:** Limit `feedbackFor` output to the value axis only. The player can only ever be told "lighter" or "darker." No "warmer / cooler" yet. No "more saturated." Just lightness ↔ darkness.

**Exit condition:** First successful mix that scores 70+. Player advances to Phase 2.

### Phase 2 — Hue lesson (5-pigment base pack)

**Goal:** Teach the six-question color wheel and complementary mixing. The framework Mark Carder teaches in his "mix any color with five pigments" YouTube series.

**Pigments active:** The Carder five-color set —

- Titanium White (PW6)
- A warm yellow (PY154 or equivalent)
- A warm red (PR112 or equivalent)
- A generic ultramarine blue
- Burnt Umber (PBr7)

The user can mix most observable colors with just these five. Vivid cadmium-style hues and phthalo greens are out of reach — these are saved for Phase 3+ packs.

**Concept overlays:** Each new pigment introduction comes with a one-image, one-sentence card —

- White: "White lightens cool colors."
- Yellow: "Yellow lightens warm colors."
- Burnt Umber: "Burnt umber is dark yellow. It darkens warms without cooling them."
- Blue: "Blue darkens, and pulls toward cool."
- Red: "Red warms, and pulls toward red."

These cards appear once, on first encounter. Skippable.

**Hint constraint:** Full value + hue axes available. Chroma hints (`tone-muted` / `tone-saturated`) still hidden — they need the complementary-color framework that comes only at Phase 3.

**Exit condition:** Either (a) 10 mixes in Phase 2 with average score ≥ 65, or (b) explicit "I'm ready to expand" CTA after the player has internalized the loop.

### Phase 3 — Warm/cool upgrade pack (12-pigment full set)

**Goal:** Surface the warm-vs-cool variant axis within each hue family — the structure the current production palette already represents.

**Pigments active:** The 12-pigment production palette (cool/warm pairs for each hue + neutrals). This is what's shipping today via `ACTIVE_PALETTE_IDS`.

**Concept overlay:** A single card explaining "Each color comes in two bias variants — a warmer one and a cooler one. Same-bias mixes stay saturated; opposite-bias mixes mute toward gray. This is the framework for matching real-world colors precisely."

**IAP:** Phase 3 is the first paid unlock. Marketed as "two of every hue, calibrated for warm vs. cool mixing." Brand-name hygiene: refer to it descriptively, never by manufacturer.

**Hint behavior:** Full painter-vocab progression unlocked. Chroma hints fire. Advanced-tier reasoning ("burnt umber darkens without cooling") becomes available as `mixesCompleted` continues to climb.

## Future packs (post-Phase-3)

- **Vivid-color pack** — cadmiums, phthalos (the colors painters reach for when they need a saturation jump beyond what the 12-pigment palette achieves).
- **Specialty pack** — interference, fluorescent, iridescent, metallic. Niche, high-margin.
- **Single-pigment add-ons** — every individual pigment available as a per-pigment IAP. The smallest unit of monetization.

## Pack metadata schema (to be designed)

Sketch of what the schema needs to capture:

```ts
interface PigmentPack {
  id: string; // 'starter' | 'base' | 'warm-cool' | 'vivid' | ...
  name: string; // user-facing
  description: string;
  pigmentIds: ReadonlyArray<string>;
  iapSku: string | null; // null for free packs
  requires: ReadonlyArray<string>; // pack IDs that must be owned first
  introduces: ReadonlyArray<{
    // concept cards shown on unlock
    pigmentId: string;
    sentence: string;
    imageAsset: string;
  }>;
}
```

`ACTIVE_PALETTE_IDS` becomes a derived value: union of all owned packs' `pigmentIds`. Persistence (game-shell MMKV) tracks owned packs.

## Open design questions

1. Is Phase 1 forced (you can't dismiss until you've completed a value mix) or skippable? Hard sell: forced. Easy: skippable.
2. How aggressively do we surface the IAP upgrade in Phase 2? After every Gold? After exit condition? Never automatically?
3. Do "concept cards" auto-show on pigment introduction, or only when the player taps a pigment they haven't tried yet?
4. Does Phase 3 unlock all 12 pigments at once, or staggered (e.g., user unlocks one warm/cool pair per Gold)? Staggered creates more checkpoints but more friction.
5. Brand-name hygiene: every public-facing pack name must avoid manufacturer brand strings. The `forbidden-strings` CI job at `.github/workflows/ci.yml` enforces.
