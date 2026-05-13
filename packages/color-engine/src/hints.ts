/**
 * Player-facing name lookup and hint generation.
 *
 *   nameForHex(hex)       → "Burnt Sienna" | "warm indigo" | null
 *   suggestHint(t, m)     → one natural sentence: "A touch of Yellow Medium would warm it."
 *
 * describeHex lives in its own file (./describeHex) and is re-exported below
 * for backward compatibility. Both this module and generatedColors use it,
 * which would create a cycle if it lived here.
 */

import { hexToLab } from './conversions';
import { describeHex } from './describeHex';
import { getActiveNameCatalog } from './generatedColors';
import { deltaE2000 } from './scoring';

export { describeHex };

// ─── nameForHex ─────────────────────────────────────────────────────────────

export interface NameForHexOptions {
  /**
   * Max ΔE2000 distance to count as a match. Default 6.
   *
   * The active catalog is built from achievable mixes (NAMED_RECIPES with
   * computed hexes plus procedurally-generated achievable colors labeled
   * via describeHex), so a match returns either a poetic art-historical
   * name or a clear descriptive one. Returns null if nothing matches —
   * the UI layer should fall back to describeHex(hex) when null.
   */
  readonly maxDeltaE?: number;
}

/**
 * Look up the closest achievable name. Returns null when nothing in the
 * active catalog is within `maxDeltaE` (default 6).
 */
export function nameForHex(hex: string, options: NameForHexOptions = {}): string | null {
  const maxDeltaE = options.maxDeltaE ?? 6;
  const targetLab = hexToLab(hex);
  let best: { name: string; d: number } | null = null;
  for (const entry of getActiveNameCatalog()) {
    const d = deltaE2000(targetLab, hexToLab(entry.hex));
    if (d < maxDeltaE && (best == null || d < best.d)) {
      best = { name: entry.name, d };
    }
  }
  return best?.name ?? null;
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
