/**
 * Player-facing name lookup and hint generation.
 *
 *   nameForHex(hex)              → "Burnt Sienna" | "warm indigo" | null
 *   suggestHint(t, m)            → Lab-delta heuristic (no mixer access).
 *   suggestHintForMix(t, ins, x) → simulation-based, guaranteed to reduce ΔE
 *                                  against the same mixer used for scoring.
 *
 * App code should prefer `suggestHintForMix` — it asks the mixer "what
 * happens if I add one more gram of each pigment?" and recommends the
 * winner. That makes hints faithful to the scoring engine: if a player
 * follows the hint, the score-ΔE actually goes down.
 *
 * `suggestHint` is kept as a fallback for cases where mixInputs aren't
 * available; it reasons in Lab space and can mis-predict for high-tinting
 * pigments (phthalos especially), which is the bug BUG-002 calls out.
 *
 * describeHex lives in its own file (./describeHex) and is re-exported below
 * for backward compatibility. Both this module and generatedColors use it,
 * which would create a cycle if it lived here.
 */

import { requirePigment } from '@afa/paint-data';
import type { ColorMixer } from './ColorMixer';
import { hexToLab, labToHex } from './conversions';
import { describeHex } from './describeHex';
import { getActiveNameCatalog } from './generatedColors';
import { deltaE2000 } from './scoring';
import type { Lab, MixInput } from './types';

export { describeHex };

// ─── nameForHex ─────────────────────────────────────────────────────────────

export interface NameForHexOptions {
  /**
   * Optional ΔE2000 ceiling — when set, returns null if the closest
   * catalog entry is farther than this. Used by tests that need to assert
   * "this hex is outside the catalog's coverage." Production callers do
   * NOT pass this — every on-screen color deserves a name, even an
   * approximate one ("closest match wins, always").
   */
  readonly maxDeltaE?: number;
}

/**
 * Return the closest curated color name to `hex` by ΔE2000 perceptual
 * distance. The catalog is built once from `NAMED_RECIPES` (engine-mixed
 * canonical hexes) plus the curated tube-color archive — see
 * `generatedColors.ts`. Always returns a name in production (the catalog
 * spans the full hue circle, so there is always a closest entry). Returns
 * null only when `maxDeltaE` is passed and nothing falls within it.
 */
export function nameForHex(hex: string, options: NameForHexOptions = {}): string | null {
  const targetLab = hexToLab(hex);
  let best: { name: string; d: number } | null = null;
  for (const entry of getActiveNameCatalog()) {
    const d = deltaE2000(targetLab, hexToLab(entry.hex));
    if (best == null || d < best.d) {
      best = { name: entry.name, d };
    }
  }
  if (best == null) return null;
  if (options.maxDeltaE != null && best.d > options.maxDeltaE) return null;
  return best.name;
}

// ─── suggestHint ────────────────────────────────────────────────────────────

interface Move {
  readonly mag: number;
  readonly kind: 'value' | 'warmth' | 'redgreen' | 'chroma-low';
  readonly pigment: string | null;
  readonly verb: string;
}

/**
 * Given target and mixed hex, return ONE natural-language sentence saying
 * how to get closer. Picks the 1-2 biggest Lab deltas and recommends bias-
 * matching pigments from our 12. Returns null if mixedHex is null/empty;
 * returns "A whisper from here." for near-perfect matches.
 *
 * Pigments named in hints are the SHORT colloquial names ("Yellow Medium",
 * "Phthalo Blue") rather than the full Color Index names ("Benzimidazolone
 * Yellow Medium"). Easier to scan in a one-line hint.
 *
 * Bias-aware: choosing Yellow Medium (warm) over Yellow Light (cool) for
 * "warmer" recommendations, Phthalo Blue Green-Shade (cool) over Phthalo
 * Blue Red-Shade (warm) for "cooler" recommendations, etc.
 */
export function suggestHint(targetHex: string, mixedHex: string | null | undefined): string | null {
  if (!mixedHex) return null;
  const t = hexToLab(targetHex);
  const m = hexToLab(mixedHex);
  const dL = t.L - m.L;
  const da = t.a - m.a;
  const db = t.b - m.b;
  const Ct = Math.hypot(t.a, t.b);
  const Cm = Math.hypot(m.a, m.b);
  const dC = Ct - Cm;

  const moves: Move[] = [];
  if (Math.abs(dL) > 4) {
    moves.push({
      mag: Math.abs(dL),
      kind: 'value',
      pigment: dL > 0 ? 'Titanium White' : 'Carbon Black',
      verb: dL > 0 ? 'lighten' : 'deepen',
    });
  }
  if (Math.abs(db) > 4) {
    // b axis: yellow ↔ blue. Warm yellow vs cool blue → bias-matching picks.
    moves.push({
      mag: Math.abs(db) * 0.9,
      kind: 'warmth',
      pigment: db > 0 ? 'Yellow Medium' : 'Phthalo Blue',
      verb: db > 0 ? 'warm' : 'cool',
    });
  }
  if (Math.abs(da) > 4) {
    // a axis: red ↔ green. Warm red vs cool green → bias-matching picks.
    moves.push({
      mag: Math.abs(da) * 0.9,
      kind: 'redgreen',
      pigment: da > 0 ? 'Naphthol Red' : 'Phthalo Green',
      verb: da > 0 ? 'warm' : 'cool',
    });
  }
  if (dC < -8) {
    moves.push({
      mag: Math.abs(dC) * 0.4,
      kind: 'chroma-low',
      pigment: null,
      verb: 'enrich',
    });
  }
  moves.sort((a, b) => b.mag - a.mag);

  if (moves.length === 0) return 'A whisper from here.';

  const top = moves.slice(0, 2);
  if (top.length === 1) {
    const only = top[0];
    if (only.kind === 'chroma-low') return 'Pull back the white for a richer hue.';
    return `A touch of ${only.pigment} would ${only.verb} it.`;
  }
  const [m1, m2] = top;
  if (m1.kind === 'chroma-low') return `A touch of ${m2.pigment}, with a little less white.`;
  if (m2.kind === 'chroma-low') return `A touch of ${m1.pigment}, with a little less white.`;
  if (m1.verb === m2.verb) {
    return `A touch of ${m1.pigment} and a hint of ${m2.pigment} would ${m1.verb} it.`;
  }
  return `A touch of ${m1.pigment} and a hint of ${m2.pigment} would get you closer.`;
}

// ─── suggestHintForMix ──────────────────────────────────────────────────────

export interface RecipeMove {
  /** Pigment to nudge. */
  readonly pigmentId: string;
  /** +1 means "add a touch more", -1 means "pull back a touch". */
  readonly delta: 1 | -1;
  /** Predicted ΔE2000 after the move, against the SAME mixer used to score. */
  readonly resultingDeltaE: number;
  /** Lab result of the simulated move. */
  readonly resultingLab: Lab;
}

/**
 * One-word framing that names HOW the current mix differs from the target:
 * "Cooler.", "Warmer.", "Lighter.", "Deeper.", or '' when the gap is small
 * enough on every axis that no axis dominates.
 *
 * Warmth combines both Lab axes: the b axis (yellow ↔ blue) is the primary
 * warm/cool signal in artist practice; the a axis (red ↔ green) is
 * secondary. We weight b more than a accordingly. Value uses L directly.
 */
function warmthValueFraming(current: Lab, target: Lab): string {
  const dL = target.L - current.L;
  const dA = target.a - current.a;
  const dB = target.b - current.b;
  const dWarmth = dB + 0.5 * dA;

  const aL = Math.abs(dL);
  const aW = Math.abs(dWarmth);

  if (aL < 3 && aW < 3) return '';
  if (aL >= aW) return dL > 0 ? 'Lighter.' : 'Deeper.';
  return dWarmth > 0 ? 'Warmer.' : 'Cooler.';
}

/**
 * Apply a ±1g change to mixInputs for one pigment. Drops the entry when
 * grams falls to 0; appends a new entry when adding a pigment not yet
 * present.
 */
function applyDelta(
  mixInputs: ReadonlyArray<MixInput>,
  pigmentId: string,
  delta: 1 | -1,
): MixInput[] {
  const out: MixInput[] = [];
  let found = false;
  for (const i of mixInputs) {
    if (i.pigmentId !== pigmentId) {
      out.push(i);
      continue;
    }
    found = true;
    const grams = i.grams + delta;
    if (grams > 0) out.push({ ...i, grams });
  }
  if (!found && delta > 0) out.push({ pigmentId, grams: 1 });
  return out;
}

/**
 * Find the single best ±1g move from current `mixInputs` toward `targetHex`.
 *
 * Candidate moves:
 *   - +1g of any pigment in `targetRecipe` (the canonical recipe — what
 *     the engine used to construct the target). Restricting additions to
 *     this set guarantees hints stay on the simplest path; we never
 *     suggest a pigment that isn't already part of the target's recipe.
 *   - -1g of any pigment currently in `mixInputs`. Subtractive moves
 *     unwind both over-poured recipe pigments AND out-of-recipe pigments
 *     the player added by mistake.
 *
 * Winner is the move with the lowest predicted ΔE2000 after applying it.
 * Returns null if no candidate reduces ΔE meaningfully (overshoot state).
 */
export function bestRecipeMove(
  targetHex: string,
  targetRecipe: ReadonlyArray<MixInput>,
  mixInputs: ReadonlyArray<MixInput>,
  mixer: ColorMixer,
): RecipeMove | null {
  if (mixInputs.length === 0) return null;
  const targetLab = hexToLab(targetHex);
  const currentLab = mixer.mix(mixInputs);
  const currentDE = deltaE2000(targetLab, currentLab);

  const candidates: RecipeMove[] = [];
  const consider = (pigmentId: string, delta: 1 | -1): void => {
    const trial = applyDelta(mixInputs, pigmentId, delta);
    if (trial.length === 0) return; // can't empty the mix
    let trialLab: Lab;
    try {
      trialLab = mixer.mix(trial);
    } catch {
      return;
    }
    candidates.push({
      pigmentId,
      delta,
      resultingDeltaE: deltaE2000(targetLab, trialLab),
      resultingLab: trialLab,
    });
  };

  for (const r of targetRecipe) consider(r.pigmentId, +1);
  for (const i of mixInputs) {
    if (i.grams <= 0) continue;
    consider(i.pigmentId, -1);
  }

  if (candidates.length === 0) return null;
  const best = candidates.reduce((a, b) => (a.resultingDeltaE <= b.resultingDeltaE ? a : b));
  // Move must actually move the needle — otherwise it's noise.
  if (best.resultingDeltaE >= currentDE - 0.3) return null;
  return best;
}

/**
 * Build a recipe-aware hint sentence for the player.
 *
 * Steps:
 *   1. If the mix is already within ΔE2000 1.5 of the target, return
 *      "A whisper from here." (no action needed).
 *   2. Otherwise find the best ±1g recipe move via `bestRecipeMove`. Only
 *      pigments in `targetRecipe` are candidates for ADDITION; any pigment
 *      currently in the mix is a candidate for SUBTRACTION.
 *   3. Prepend a one-word "Warmer." / "Cooler." / "Lighter." / "Deeper."
 *      framing when the axis gap to the target is large enough to call
 *      out — gives the player a directional cue beyond the pigment name.
 *   4. Use the full pigment name from the palette (e.g.
 *      "Phthalo Blue (Green Shade)", not an abbreviation) so the player
 *      can find it on the dock without guessing.
 *
 * Returns null when `mixInputs` is empty (no hint to give yet).
 */
// Pigment ids treated as chroma-flatteners — adding them lifts L but drops C.
const WHITE_IDS = new Set(['PW6', 'PW6:1']);

// Chroma gap (target C* minus current C*) above which the mix reads as "flat"
// against the target. Tuned so a target at C*≈40 with current C*≈30 still
// trips the path — i.e., a ~25% chroma loss is enough to surface flatness.
const FLAT_CHROMA_GAP = 8;

function chromaOf(lab: Lab): number {
  return Math.hypot(lab.a, lab.b);
}

export function suggestHintForMix(
  targetHex: string,
  targetRecipe: ReadonlyArray<MixInput>,
  mixInputs: ReadonlyArray<MixInput>,
  mixer: ColorMixer,
): string | null {
  if (mixInputs.length === 0) return null;
  const targetLab = hexToLab(targetHex);
  const currentLab = mixer.mix(mixInputs);
  const currentDE = deltaE2000(targetLab, currentLab);
  if (currentDE < 1.5) return 'A whisper from here.';

  const move = bestRecipeMove(targetHex, targetRecipe, mixInputs, mixer);
  const chromaGap = chromaOf(targetLab) - chromaOf(currentLab);
  const isFlat = chromaGap > FLAT_CHROMA_GAP;
  const frame = isFlat ? 'Losing chroma.' : warmthValueFraming(currentLab, targetLab);

  if (!move) {
    return frame
      ? `${frame} Try a different balance — this one has overshot.`
      : 'Try a different balance — this one has overshot.';
  }

  const pigmentName = requirePigment(move.pigmentId).name;

  // Flat-path copy: when the chroma gap dominates, prefer copy that names
  // white as the cause when white is in the mix but NOT in the target recipe
  // (i.e., the player tinted a chromatic target with white — the classic
  // value/chroma-coupling mistake this hint is meant to teach).
  if (isFlat) {
    const moveIsWhiteSubtraction = move.delta < 0 && WHITE_IDS.has(move.pigmentId);
    if (moveIsWhiteSubtraction) {
      return `Losing chroma. Less ${pigmentName}.`;
    }
    const recipeHasWhite = targetRecipe.some((r) => WHITE_IDS.has(r.pigmentId));
    const mixHasWhite = mixInputs.some((i) => WHITE_IDS.has(i.pigmentId) && i.grams > 0);
    if (move.delta > 0 && mixHasWhite && !recipeHasWhite) {
      return `Losing chroma. Try a touch of ${pigmentName} instead of white.`;
    }
  }

  const action = move.delta > 0 ? `A touch more ${pigmentName}.` : `Less ${pigmentName}.`;
  return frame ? `${frame} ${action}` : action;
}

// Internal helper for tests that want to verify the simulation invariant
// directly without parsing the sentence. Returns the raw best move plus
// the resulting hex so a test can assert "ΔE strictly decreased."
export function _bestRecipeMoveForTests(
  targetHex: string,
  targetRecipe: ReadonlyArray<MixInput>,
  mixInputs: ReadonlyArray<MixInput>,
  mixer: ColorMixer,
): { pigmentId: string; delta: 1 | -1; resultingHex: string } | null {
  const move = bestRecipeMove(targetHex, targetRecipe, mixInputs, mixer);
  if (!move) return null;
  return {
    pigmentId: move.pigmentId,
    delta: move.delta,
    resultingHex: labToHex(move.resultingLab),
  };
}
