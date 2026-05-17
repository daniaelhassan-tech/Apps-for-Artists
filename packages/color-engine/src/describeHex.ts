/**
 * describeHex — auto-describe an arbitrary color in plain language.
 *
 * Pure function over CIE Lab. Lives in its own file so both hints.ts
 * (nameForHex fallback) and generatedColors.ts (procedural name source)
 * can use it without a circular import.
 *
 *   describeHex('#0E2B60') → 'deep cool blue'
 *   describeHex('#6B4423') → 'olive'
 *   describeHex('#F5F5F5') → 'off-white'
 *
 * Hue family + bias-aware modifiers from Lab hue angle, chroma, and
 * lightness. Bias-aware = the warm/cool modifier is only marked when the
 * color is atypically shifted within its family. Ported from the design
 * prototype (paint-data.js describeHex).
 */

import { hexToLab } from './conversions';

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

  // Hue family + nominal center hue for tilt math. Centers are placed
  // at the geometric midpoint of each family's hue span so the warm/cool
  // tilt math is symmetric within the family.
  //
  // Boundaries are calibrated to colloquial English color names. Red is
  // intentionally wide (≈45° span 345..30°) — dark crimson (h≈25°) and
  // burgundy (h≈8°) both read as "red", not orange. Yellow's upper
  // cutoff is 110° — pale yellows with slight green tilt (lemon /
  // butter / cream, h≈95-110°) read as yellow to humans, not green.
  let family: string;
  let center: number;
  if (h >= 345 || h < 30) {
    family = 'red';
    center = 8;
  } else if (h < 60) {
    family = 'orange';
    center = 45;
  } else if (h < 110) {
    family = 'yellow';
    center = 85;
  } else if (h < 150) {
    family = 'green';
    center = 130;
  } else if (h < 200) {
    family = 'teal';
    center = 175;
  } else if (h < 260) {
    family = 'blue';
    center = 230;
  } else if (h < 305) {
    family = 'indigo';
    center = 282;
  } else {
    family = 'magenta';
    center = 332;
  }

  // Lower-chroma warm hues read as brown/olive, not red/orange/yellow.
  // Chroma cap is deliberately tight (C < 30): real browns are very
  // desaturated. The previous C < 48 threshold caught saturated dark
  // reds (maroon, burgundy, dark crimson) and called them brown.
  if (C < 30 && L < 50) {
    if (family === 'red' || family === 'orange') {
      family = 'brown';
      center = 35;
    } else if (family === 'yellow') {
      family = 'olive';
      center = 85;
    }
  }
  // Additional olive case: a yellow-family color with low L (mid-tone
  // or darker) and a slight green tilt (negative `a`) reads as olive
  // even when chroma is higher than the brown threshold. Example:
  // #7d7b39 has L≈50, a≈-8, b≈40, C≈40 — clearly olive perceptually,
  // but the C<30 rule above leaves it as "yellow" without this arm.
  if (family === 'yellow' && L < 60 && a <= 0) {
    family = 'olive';
    center = 85;
  }

  // Light-to-mid red/orange → rose, not "muted red" or just "red". Covers
  // the pink / dusty-rose / mauve / blush range painters reach for. The
  // thresholds were loosened from (C<30, L≥55) to (C<40, L≥50): typical
  // pinks land at C 28-38 and dusty roses dip to L 50-55, both of which
  // were getting labeled "red" under the old thresholds.
  if ((family === 'red' || family === 'orange') && C < 40 && L >= 50) {
    family = 'rose';
    center = 8;
  }

  const tilt = ((h - center + 540) % 360) - 180; // signed (-180..180)
  const mods: string[] = [];

  if (L < 26) mods.push('deep');
  else if (L > 80) mods.push('pale');

  if (C < 14) mods.push('muted');

  // Warmth modifier — bias-aware, per painter's tradition. Every
  // chromatic family has BOTH a warm and a cool variant; "warm" leans
  // toward red/orange/yellow on the wheel, "cool" leans toward
  // green/blue/violet. Our 12-pigment palette demonstrates this
  // explicitly: PY175 (cool) + PY154 (warm) yellow, PR122 (cool) +
  // PR112 (warm) red, PB15:3 (cool) + PB15:0 (warm) blue, PG7 (cool)
  // + PG36 (warm) green. The same warm/cool axis applies to non-
  // primaries (orange, teal, indigo, magenta) and to earth families
  // (brown, olive, rose).
  //
  // Each row of WARMTH_PAIR is [side-when-tilt-positive, side-when-
  // tilt-negative], where positive tilt = higher hue angle than the
  // family's center. Whether positive tilt is "warm" or "cool"
  // depends on which way around the wheel each family sits.
  const WARMTH_THRESHOLD = 15;
  type Side = 'warm' | 'cool';
  const WARMTH_PAIR: Record<string, [Side, Side]> = {
    red: ['warm', 'cool'], // toward orange (h>8) = warm; toward magenta = cool
    orange: ['cool', 'warm'], // toward yellow = cool; toward red = warm
    yellow: ['cool', 'warm'], // toward green = cool (lemon); toward orange = warm
    green: ['cool', 'warm'], // toward teal/blue = cool; toward yellow = warm
    teal: ['cool', 'warm'], // toward blue = cool; toward green = warm
    blue: ['warm', 'cool'], // toward purple = warm; toward teal = cool
    indigo: ['warm', 'cool'], // toward magenta/red = warm; toward blue = cool
    magenta: ['warm', 'cool'], // toward red (wraps) = warm; toward purple = cool
    brown: ['cool', 'warm'], // toward yellow = cool (raw umber); toward red = warm (burnt sienna)
    olive: ['cool', 'warm'], // toward green = cool (sage); toward yellow = warm (khaki)
    rose: ['warm', 'cool'], // toward orange (peach) = warm; toward magenta = cool
  };
  const pair = WARMTH_PAIR[family];
  if (pair != null) {
    if (tilt > WARMTH_THRESHOLD) mods.push(pair[0]);
    else if (tilt < -WARMTH_THRESHOLD) mods.push(pair[1]);
  }

  return mods.length > 0 ? `${mods.join(' ')} ${family}` : family;
}
