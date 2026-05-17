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

  // Hue family + nominal center hue for tilt math.
  //
  // Hue-band boundaries are calibrated to colloquial English color names.
  // Red is intentionally wide (≈45° span 345..30°) — dark crimson (h≈25°)
  // and burgundy (h≈8°) both read as "red" to humans, not orange.
  // Yellow's upper cutoff is 110° (was 95°) — pale yellows with slight
  // green tilt (lemon/butter/cream tones, h≈95-110°) read as yellow to
  // humans, not green. Lime / yellow-green tones above 110° stay green.
  let family: string;
  let center: number;
  if (h >= 345 || h < 30) {
    family = 'red';
    center = 12;
  } else if (h < 60) {
    family = 'orange';
    center = 42;
  } else if (h < 110) {
    family = 'yellow';
    center = 85;
  } else if (h < 150) {
    family = 'green';
    center = 130;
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
  // Chroma cap is deliberately tight (C < 30): real browns are very
  // desaturated (Raw Umber's masstone C ≈ 22, Sepia mixes around C 15-25).
  // The previous C < 48 threshold caught saturated dark reds (maroon,
  // burgundy, dark crimson — typical C 32-46) and called them brown,
  // which is just wrong. L < 50 stays: above that the color is light
  // enough to still read as its hue family (dusty rose isn't brown).
  if (C < 30 && L < 50) {
    if (family === 'red' || family === 'orange') {
      family = 'brown';
      center = 35;
    } else if (family === 'yellow') {
      family = 'olive';
      center = 85;
    }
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

  // Warmth modifier — bias-aware, per painter's tradition. "Warm" means
  // the variant of the family that leans toward red/yellow/orange;
  // "cool" leans toward green/blue/violet. Each family has its own
  // warmth-axis direction; tilt is the signed hue offset from the
  // family's center.
  //
  // Direction notes:
  //   - red: tilt < 0 = toward magenta = COOL
  //   - orange: tilt > 0 = toward yellow side, but pure orange is warm;
  //             only flag "cool" when it leans well into yellow-green
  //   - yellow: tilt > 0 = toward green = COOL ("lemon yellow"); tilt
  //             negative would be toward orange but yellow leaning warm
  //             reads as the family default, so no flag
  //   - green: bi-directional — toward yellow (negative tilt) = WARM,
  //            toward teal/blue (positive) = COOL
  //   - teal: similar — toward green = warm, toward blue = cool
  //   - blue: tilt > 0 = toward purple-red side = WARM
  //   - indigo: bi-directional
  //   - magenta: tilt < 0 = toward red = WARM
  //   - brown / olive: a red-leaning brown is warm (burnt sienna,
  //     mahogany); a yellow-leaning brown is cool (raw umber). The
  //     prior code had this inverted — it labeled red-leaning brown
  //     as "cool" because of a sign-direction bug. Fixed here.
  if (family === 'red') {
    if (tilt < -18) mods.push('cool');
  } else if (family === 'orange') {
    if (tilt > 18) mods.push('cool');
  } else if (family === 'yellow') {
    if (tilt > 18) mods.push('cool');
  } else if (family === 'green') {
    if (tilt < -18) mods.push('warm');
    else if (tilt > 18) mods.push('cool');
  } else if (family === 'teal') {
    if (tilt < -18) mods.push('warm');
    else if (tilt > 18) mods.push('cool');
  } else if (family === 'blue') {
    if (tilt > 22) mods.push('warm');
  } else if (family === 'indigo') {
    if (tilt > 12) mods.push('warm');
    else if (tilt < -18) mods.push('cool');
  } else if (family === 'magenta') {
    if (tilt < -18) mods.push('warm');
  } else if (family === 'brown' || family === 'olive') {
    // Brown/olive: red-leaning is warm (h < center), yellow-leaning is
    // cool (h > center). Both families have center in the orange-yellow
    // range, so this works for both.
    if (tilt < -14) mods.push('warm');
    else if (tilt > 14) mods.push('cool');
  } else {
    // Fallback for any family not enumerated above (rose, etc.)
    if (tilt > 14) mods.push('warm');
    else if (tilt < -14) mods.push('cool');
  }

  return mods.length > 0 ? `${mods.join(' ')} ${family}` : family;
}
