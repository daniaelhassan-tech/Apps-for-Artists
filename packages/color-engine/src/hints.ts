/**
 * Player-facing color description, naming, and hint generation.
 *
 *   nameForHex(hex)       → "Burnt Sienna" | null  (named only when close)
 *   describeHex(hex)      → "deep cool blue" | "muted olive" | "pale yellow"
 *   suggestHint(t, m)     → one natural sentence: "A touch of Yellow Medium would warm it."
 *
 * Ported from the design prototype (paint-data.js). All three are pure
 * functions over Lab-space — no mixer dependency, no state.
 *
 * `suggestHint` is bias-aware in its pigment picks:
 *   - going warmer on the b axis → suggest Yellow Medium (warm yellow)
 *   - going cooler on the b axis → suggest Phthalo Blue (cool blue)
 *   - going warmer on the a axis → suggest Naphthol Red (warm red)
 *   - going cooler on the a axis → suggest Phthalo Green (cool green)
 * It picks the bias-matching pigment from our 12, never a wrong-bias one.
 */

import { findClosestReferenceName } from '@afa/paint-data';
import { hexToLab } from './conversions';
import { deltaE2000 } from './scoring';

// ─── nameForHex ─────────────────────────────────────────────────────────────

export interface NameForHexOptions {
  /** Max ΔE2000 distance to count as a match. Default 6. */
  readonly maxDeltaE?: number;
}

/**
 * Look up the closest named reference color. Returns null when nothing is
 * within `maxDeltaE` (default 6, matches the design's threshold).
 */
export function nameForHex(hex: string, options: NameForHexOptions = {}): string | null {
  const maxDeltaE = options.maxDeltaE ?? 6;
  return findClosestReferenceName(
    hex,
    (a: string, b: string) => deltaE2000(hexToLab(a), hexToLab(b)),
    maxDeltaE,
  );
}

// ─── describeHex ────────────────────────────────────────────────────────────

/**
 * Auto-describe an arbitrary color in plain language, e.g. "warm indigo",
 * "muted olive", "deep crimson", "pale grey". Used for the player's swatch
 * label when it doesn't match any named reference.
 */
export function describeHex(hex: string): string {
  const { L, a, b } = hexToLab(hex);
  const C = Math.hypot(a, b);
  const h = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;

  // Near-greyscale
  if (C < 6) {
    if (L > 85) return 'off-white';
    if (L > 65) return 'pale grey';
    if (L > 45) return 'mid grey';
    if (L > 22) return 'charcoal';
    return 'near-black';
  }

  // Hue family + nominal center hue for tilt math
  let family: string;
  let center: number;
  if (h >= 350 || h < 22) {
    family = 'red';
    center = 12;
  } else if (h < 55) {
    family = 'orange';
    center = 38;
  } else if (h < 95) {
    family = 'yellow';
    center = 80;
  } else if (h < 145) {
    family = 'green';
    center = 120;
  } else if (h < 200) {
    family = 'teal';
    center = 170;
  } else if (h < 260) {
    family = 'blue';
    center = 240;
  } else if (h < 305) {
    family = 'indigo';
    center = 285;
  } else {
    family = 'magenta';
    center = 325;
  }

  // Lower-chroma warm hues read as brown/olive, not red/orange/yellow.
  if (C < 48 && L < 60) {
    if (family === 'red' || family === 'orange') {
      family = 'brown';
      center = 35;
    } else if (family === 'yellow') {
      family = 'olive';
      center = 85;
    }
  }

  const tilt = ((h - center + 540) % 360) - 180; // signed (-180..180)
  const mods: string[] = [];

  if (L < 26) mods.push('deep');
  else if (L > 80) mods.push('pale');

  if (C < 14) mods.push('muted');

  // Warmth modifier — only marked when atypically shifted within the family.
  if (family === 'red' || family === 'orange' || family === 'yellow') {
    // already warm; mark "cool" only on strong negative tilt
    if (tilt < -18) mods.push('cool');
  } else if (family === 'indigo') {
    if (tilt > 12) mods.push('warm');
    else if (tilt < -18) mods.push('cool');
  } else if (family === 'blue') {
    if (tilt > 22) mods.push('warm');
  } else {
    if (tilt > 14) mods.push('warm');
    else if (tilt < -14) mods.push('cool');
  }

  return mods.length > 0 ? `${mods.join(' ')} ${family}` : family;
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
