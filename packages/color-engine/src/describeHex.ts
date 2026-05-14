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
  // The L<50 cap is deliberate: above that the color is light enough to
  // still read as its hue family (e.g. dusty rose stays a pale red, not a
  // brown). The previous L<60 cap was eating dusty-rose / mauve hexes.
  if (C < 48 && L < 50) {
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
