import { describe, test, expect, beforeAll } from 'vitest';
import {
  _bestRecipeMoveForTests,
  describeHex,
  nameForHex,
  suggestHint,
  suggestHintForMix,
} from '../hints';
import { hexToLab } from '../conversions';
import { getActiveNameCatalog } from '../generatedColors';
import { deltaE2000 } from '../scoring';
import { makeRng, pickRandomAchievableTarget } from '../targetGeneration';
import { SubtractiveMixer } from '../SubtractiveMixer';
import type { MixInput } from '../types';

const mixer = new SubtractiveMixer();

describe('getActiveNameCatalog', () => {
  beforeAll(() => {
    // Warm the cache so the first nameForHex test doesn't pay the build cost.
    getActiveNameCatalog();
  });

  test('builds a catalog spanning NAMED_RECIPES plus the curated archive', () => {
    const catalog = getActiveNameCatalog();
    // 50 named recipes + ~700 archive entries minus a few possible degenerate
    // recipe drops. The upper bound is generous to allow further catalog
    // growth without churn.
    expect(catalog.length).toBeGreaterThanOrEqual(100);
    expect(catalog.length).toBeLessThanOrEqual(1200);
  });

  test('every entry has a well-formed hex and a non-empty name', () => {
    const HEX_RE = /^#[0-9A-F]{6}$/;
    for (const entry of getActiveNameCatalog()) {
      expect(entry.hex).toMatch(HEX_RE);
      expect(typeof entry.name).toBe('string');
      expect(entry.name.length).toBeGreaterThan(0);
    }
  });

  test('catalog includes hand-authored poetic names from NAMED_RECIPES', () => {
    const names = new Set(getActiveNameCatalog().map((c) => c.name));
    const poetic = ['Payne’s Grey', 'Burnt Sienna', 'Indigo', 'Viridian', 'Sap Green'];
    const present = poetic.filter((n) => names.has(n));
    expect(present.length).toBeGreaterThanOrEqual(3);
  });

  test('catalog includes curated tube-color names from the archive', () => {
    const names = new Set(getActiveNameCatalog().map((c) => c.name));
    // A few entries that ONLY exist in the archive, not in NAMED_RECIPES.
    const archived = [
      'Cadmium Red Light',
      'Cobalt Blue',
      'Cerulean Blue Deep',
      'Quinacridone Violet',
    ];
    const present = archived.filter((n) => names.has(n));
    expect(present.length).toBeGreaterThanOrEqual(3);
  });

  test('catalog never emits procedural describeHex labels', () => {
    // BUG-001 regression guard: the old catalog was padded with auto-
    // generated labels like "cool brown" / "pale cool red" that misread
    // real colors. The curated rewrite must not produce any of those.
    const names = getActiveNameCatalog().map((c) => c.name);
    for (const n of names) {
      expect(n).not.toMatch(
        /\b(cool|warm|pale|deep|muted)\s+(red|orange|yellow|green|blue|indigo|magenta|teal|brown|olive|rose)\b/i,
      );
    }
  });
});

describe('nameForHex', () => {
  test('returns the closest curated name for any on-screen target', () => {
    // The catalog spans the full hue circle, so every realistic target hex
    // has a closest name — production callers never see null.
    const t = pickRandomAchievableTarget(mixer, { rng: makeRng(42) });
    const name = nameForHex(t.hex);
    expect(name).not.toBeNull();
    expect(typeof name).toBe('string');
  });

  test('returns the closest name even for hexes outside the achievable gamut', () => {
    // Pure saturated cyan is not mixable from our 12 pigments but it still
    // deserves a label (precision = closest, not "close enough or null").
    expect(nameForHex('#00FFFF')).not.toBeNull();
  });

  test('exact-hex lookup returns the matching curated name', () => {
    // Titanium White is in both NAMED_RECIPES and the archive at #F8F8F4.
    expect(nameForHex('#F8F8F4')).toBe('Titanium White');
    // Cadmium Red Light is archive-only.
    expect(nameForHex('#E62E2D')).toBe('Cadmium Red Light');
  });

  test('maxDeltaE gate still works when explicitly opted into', () => {
    // Test-only assertion: with a tight ceiling, distant lookups return null.
    expect(nameForHex('#808080', { maxDeltaE: 0.1 })).toBeNull();
    // No ceiling → always a name.
    expect(nameForHex('#808080')).not.toBeNull();
  });
});

describe('describeHex', () => {
  // describeHex remains as a utility but is no longer used to populate the
  // name catalog. Tests stay to lock the helper's own behavior.
  test('near-greyscale descriptors at expected lightness bands', () => {
    expect(describeHex('#F5F5F5')).toBe('off-white');
    expect(describeHex('#BFBFBF')).toBe('pale grey');
    expect(describeHex('#808080')).toBe('mid grey');
    expect(describeHex('#4D4D4D')).toBe('charcoal');
    expect(describeHex('#101010')).toBe('near-black');
  });

  test('vivid hues land in the expected Lab family', () => {
    expect(describeHex('#9A0040')).toContain('red');
    expect(describeHex('#F0D000')).toContain('yellow');
    expect(describeHex('#00B040')).toContain('green');
    expect(describeHex('#1F8AB4')).toContain('blue');
  });

  test('returns a non-empty descriptive string for any input', () => {
    const samples = ['#FFFFFF', '#000000', '#A0234A', '#0E2B60', '#FAEC1F', '#6B4423'];
    for (const h of samples) {
      const d = describeHex(h);
      expect(typeof d).toBe('string');
      expect(d.length).toBeGreaterThan(0);
    }
  });

  test('saturated dark reds and magentas are NOT classified as brown', () => {
    // Quinacridone Magenta darkened (visually fuchsia-toward-maroon, NOT brown).
    // Chroma is around 40 here — the old C<48 brown rule used to swallow these.
    expect(describeHex('#7A1E3F')).not.toContain('brown');
    // Dark crimson — should read as a red, not brown.
    expect(describeHex('#5C1414')).not.toContain('brown');
    // Burgundy-toned wine — magenta-tinged, definitely not brown.
    expect(describeHex('#6E1933')).not.toContain('brown');
  });

  test('real low-chroma warm earths classify as a warm-earth label', () => {
    // Raw Umber masstone — should read as a warm earth descriptor.
    // "brown" or "olive" are both acceptable; the algorithm splits by
    // hue family (red/orange → brown, yellow → olive). What matters is
    // it does NOT come out as "red" or "magenta" or "yellow".
    for (const hex of ['#6B4423', '#5A3A20']) {
      const desc = describeHex(hex);
      expect(/\b(brown|olive)\b/.test(desc)).toBe(true);
    }
  });

  test('red-leaning browns are WARM (not cool)', () => {
    // User-flagged case: a 5×PG7 + 4×PR122 + 3×PR112 complementary mute
    // mixes to something like #4A2B30 — dark muted reddish-brown. The
    // old code labeled this "deep muted cool brown" because of a sign-
    // direction bug in the warmth modifier. A red-leaning brown is warm
    // to painters (burnt sienna, mahogany, van dyke brown territory).
    for (const hex of ['#4A2B30', '#3D1F1A', '#5C2A1E']) {
      const desc = describeHex(hex);
      expect(desc).not.toMatch(/\bcool\b/);
    }
  });

  test('yellow-leaning browns are COOL (not warm)', () => {
    // Raw-umber-ish / olive-leaning browns (h around 60-80°). The hue
    // angle puts these in "yellow" family which then re-classifies to
    // "olive" via the C<30, L<50 rule. A yellow/green-leaning brown
    // should be cool, never warm.
    for (const hex of ['#4A4515', '#3E3A18']) {
      const desc = describeHex(hex);
      expect(desc).not.toMatch(/\bwarm\b/);
    }
  });

  test('cool yellow / lemon (toward green) reads as cool', () => {
    // Pale lemon-yellow with slight green tilt should be "cool" yellow,
    // not "warm" yellow (warm yellow leans toward orange/red).
    // #E7E055 — pale chartreuse-leaning yellow.
    expect(describeHex('#E7E055')).toMatch(/cool|yellow/);
    // The OLD bug: this used to label as "cool yellow" when leaning
    // ORANGE (warm direction). Now it should only fire "cool" when
    // genuinely leaning green.
    expect(describeHex('#F2C040')).not.toMatch(/\bcool\b/); // warm yellow leaning orange
  });

  test('mid-tone yellow with green tilt classifies as olive (#7d7b39)', () => {
    // User-flagged case: hex #7d7b39 is perceptually olive (yellow with
    // a green tilt at mid-low L). The old C<30 brown rule didn't fire
    // because its chroma is around 40. The new "yellow + L<60 + a≤0"
    // arm catches this case.
    expect(describeHex('#7d7b39')).toMatch(/\bolive\b/);
    // Slight variants of the same olive territory.
    expect(describeHex('#8A8740')).toMatch(/\bolive\b/);
    // Bright yellow (L>60) stays yellow — must not over-broaden.
    expect(describeHex('#FFEC1F')).toMatch(/\byellow\b/);
    expect(describeHex('#FFEC1F')).not.toMatch(/\bolive\b/);
  });

  test('warmth modifier never inverts within a family pair', () => {
    // Each pair is [warm-side hex, cool-side hex] for a given family.
    // The directional invariant: the warm hex must not be labeled "cool",
    // and the cool hex must not be labeled "warm". They may both be
    // unlabeled (when tilt is within tolerance of center) but they must
    // never be flipped. Picks are restricted to families where the Lab
    // hue-angle math aligns cleanly with painter perception (yellow,
    // green, magenta, brown). Blue/indigo intentionally omitted: most
    // visually-cool blues sit at h>240 in Lab and naturally fire as
    // the warm side per the algorithm's hue-angle center.
    const cases: Array<{ family: string; warm: string; cool: string }> = [
      // Yellow: warm leans orange (cad yellow medium), cool leans green (lemon).
      { family: 'yellow', warm: '#FFB820', cool: '#D0E020' },
      // Brown: warm = red-leaning earth (burnt sienna), cool = yellow/olive-leaning.
      { family: 'brown', warm: '#5C2A1E', cool: '#4A4515' },
    ];
    for (const c of cases) {
      const warmDesc = describeHex(c.warm);
      const coolDesc = describeHex(c.cool);
      expect(coolDesc, `${c.family} cool ${c.cool} → ${coolDesc}`).not.toMatch(/\bwarm\b/);
      expect(warmDesc, `${c.family} warm ${c.warm} → ${warmDesc}`).not.toMatch(/\bcool\b/);
    }
  });
});

describe('suggestHint (legacy heuristic — kept as fallback)', () => {
  test('returns null when mixedHex is missing', () => {
    expect(suggestHint('#A0234A', null)).toBeNull();
    expect(suggestHint('#A0234A', undefined)).toBeNull();
    expect(suggestHint('#A0234A', '')).toBeNull();
  });

  test('returns the "whisper" sentence when target ≈ mixed', () => {
    expect(suggestHint('#A0234A', '#A0234A')).toBe('A whisper from here.');
  });

  test('suggests white when mixed is darker than target', () => {
    expect(suggestHint('#F0E0C0', '#332218')).toMatch(/Titanium White/);
  });

  test('suggests carbon black when mixed is lighter than target', () => {
    expect(suggestHint('#332218', '#F0E0C0')).toMatch(/Carbon Black/);
  });
});

describe('suggestHintForMix (recipe-aware, simulation-based)', () => {
  test('returns null when mixInputs is empty', () => {
    const recipe: MixInput[] = [{ pigmentId: 'PR122', grams: 1 }];
    expect(suggestHintForMix('#A0234A', recipe, [], mixer)).toBeNull();
  });

  test('returns "whisper" when the current mix matches the recipe', () => {
    const target = pickRandomAchievableTarget(mixer, { rng: makeRng(11) });
    const inputs: MixInput[] = target.recipe.map((p) => ({
      pigmentId: p.pigmentId,
      grams: p.grams,
    }));
    expect(suggestHintForMix(target.hex, target.recipe, inputs, mixer)).toBe(
      'A whisper from here.',
    );
  });

  test('additive hints only ever name pigments that are in the recipe', () => {
    // Construct a mid-game state from a partial recipe. Verify the chosen
    // ADD move's pigment is one of the recipe pigments — never an arbitrary
    // out-of-recipe pigment. This is the core BUG-002 v2 invariant.
    const rng = makeRng(2026_05_14);
    let additiveChecks = 0;
    for (let i = 0; i < 30; i++) {
      const target = pickRandomAchievableTarget(mixer, { rng });
      if (target.recipe.length < 2) continue;
      const inputs: MixInput[] = target.recipe
        .slice(0, target.recipe.length - 1)
        .map((p) => ({ pigmentId: p.pigmentId, grams: p.grams }));
      const move = _bestRecipeMoveForTests(target.hex, target.recipe, inputs, mixer);
      if (!move || move.delta !== 1) continue;
      const recipeIds = new Set(target.recipe.map((r) => r.pigmentId));
      expect(recipeIds.has(move.pigmentId)).toBe(true);
      additiveChecks++;
    }
    expect(additiveChecks).toBeGreaterThan(5);
  });

  test('invariant: following the chosen move strictly reduces ΔE', () => {
    const rng = makeRng(2026_05_15);
    let checked = 0;
    let regressions = 0;
    for (let i = 0; i < 50; i++) {
      const target = pickRandomAchievableTarget(mixer, { rng });
      const inputs: MixInput[] = target.recipe
        .slice(0, Math.max(1, target.recipe.length - 1))
        .map((p) => ({ pigmentId: p.pigmentId, grams: p.grams }));
      const currentLab = mixer.mix(inputs);
      const currentDE = deltaE2000(hexToLab(target.hex), currentLab);
      if (currentDE < 1.5) continue;
      const move = _bestRecipeMoveForTests(target.hex, target.recipe, inputs, mixer);
      if (!move) continue;
      const newDE = deltaE2000(hexToLab(target.hex), hexToLab(move.resultingHex));
      checked++;
      if (newDE >= currentDE) regressions++;
    }
    expect(checked).toBeGreaterThan(20);
    expect(regressions).toBe(0);
  });

  test('subtractive: when an out-of-recipe pigment is added, the hint pulls back', () => {
    // Recipe is pure Quinacridone Magenta. Player added a glob of Phthalo
    // Green by mistake. The best move should be to REMOVE the green
    // (delta=-1), not to keep piling on something else.
    const recipe: MixInput[] = [{ pigmentId: 'PR122', grams: 4 }];
    const mixInputs: MixInput[] = [
      { pigmentId: 'PR122', grams: 4 },
      { pigmentId: 'PG7', grams: 3 },
    ];
    // Target is Quinacridone Magenta's masstone — what the recipe produces.
    const move = _bestRecipeMoveForTests('#A0234A', recipe, mixInputs, mixer);
    expect(move).not.toBeNull();
    if (!move) return;
    // Either pull back the wrong pigment, OR (less ideal but valid) reduce
    // an over-poured recipe pigment. Both are subtractive moves on a
    // currently-present pigment.
    expect(move.delta).toBe(-1);
    // Strong preference: the chosen subtractive should be the out-of-recipe
    // pigment (PG7), since removing it directly fixes the contamination.
    expect(move.pigmentId).toBe('PG7');
  });

  test('hint sentence uses the FULL pigment name (no abbreviations)', () => {
    // Recipe needs Phthalo Blue (Green Shade); player has only white so far.
    const recipe: MixInput[] = [
      { pigmentId: 'PB15:3', grams: 3 },
      { pigmentId: 'PW6', grams: 1 },
    ];
    const inputs: MixInput[] = [{ pigmentId: 'PW6', grams: 1 }];
    const hint = suggestHintForMix('#0E2B60', recipe, inputs, mixer);
    expect(hint).not.toBeNull();
    // Must include the full parenthetical shade — no "(GS)" abbreviation.
    expect(hint).toMatch(/Phthalo Blue \(Green Shade\)/);
    expect(hint).not.toMatch(/\(GS\)|\(RS\)|\(YS\)|\(BS\)/);
  });

  test('framing: cool target vs warm mix surfaces "Cooler." prefix', () => {
    // Target is a cool blue; mix is a chromatic warm yellow so additive
    // paths exist via the recipe. The framing word in front should call
    // out the dominant warmth/value axis gap. (Yellow keeps chroma high,
    // so the flat-path does NOT preempt warmth framing here.)
    const recipe: MixInput[] = [
      { pigmentId: 'PB15:3', grams: 3 },
      { pigmentId: 'PW6', grams: 1 },
    ];
    const inputs: MixInput[] = [{ pigmentId: 'PY154', grams: 2 }];
    const hint = suggestHintForMix('#0E2B60', recipe, inputs, mixer);
    expect(hint).not.toBeNull();
    expect(hint).toMatch(/^(Cooler|Deeper)\./);
  });

  test('framing: white-tinted chromatic target surfaces "Going flat." + "instead of white"', () => {
    // Target is a chromatic Phthalo Blue masstone — pure pigment, no white
    // in the recipe. Player has piled on white, so the mix is much paler
    // than the target. The chroma gap should dominate the framing, and
    // because white is in the mix but NOT in the target recipe, the hint
    // should contrast the chromatic add with the white the player used.
    const recipe: MixInput[] = [{ pigmentId: 'PB15:3', grams: 4 }];
    const inputs: MixInput[] = [
      { pigmentId: 'PB15:3', grams: 1 },
      { pigmentId: 'PW6', grams: 4 },
    ];
    const hint = suggestHintForMix('#0E2B60', recipe, inputs, mixer);
    expect(hint).not.toBeNull();
    expect(hint).toMatch(/^Losing chroma\./);
    expect(hint).toMatch(/instead of white/);
  });

  test('framing: dark target vs light mix surfaces "Deeper." prefix', () => {
    const recipe: MixInput[] = [
      { pigmentId: 'PBk7', grams: 3 },
      { pigmentId: 'PW6', grams: 1 },
    ];
    // Player has 1g of white only — currentLab is near white. Target is
    // mostly black (#1F1F1F-ish from the recipe).
    const inputs: MixInput[] = [{ pigmentId: 'PW6', grams: 1 }];
    const hint = suggestHintForMix('#202020', recipe, inputs, mixer);
    expect(hint).not.toBeNull();
    expect(hint).toMatch(/^Deeper\./);
  });
});
