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
  // Red is intentionally wide (≈45° span 345..30°) because dark crimson
  // (h≈25°) and burgundy (h≈8°) both read as "red" to humans, not orange.
  // The classic 22° cutoff felt too narrow — it sent visibly-red dark
  // mixes into the "orange" family.
  let family: string;
  let center: number;
  if (h >= 345 || h < 30) {
    family = 'red';
    center = 12;
  } else if (h < 60) {
    family = 'orange';
    center = 42;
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

  // Light, low-chroma red/orange → rose, not "muted red" / "muted orange".
  // Covers the dusty-rose / mauve / blush range that artists reach for.
  if ((family === 'red' || family === 'orange') && C < 30 && L >= 55) {
    family = 'rose';
    center = 8;
  }

  const tilt = ((h - center + 540) % 360) - 180; // signed (-180..180)
  const mods: string[] = [];

  if (L < 26) mods.push('deep');
  else if (L > 80) mods.push('pale');

  if (C < 14) mods.push('muted');

  // Warmth modifier — only marked when atypically shifted within the family.
  if (family === 'red' || family === 'orange' || family === 'yellow') {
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
