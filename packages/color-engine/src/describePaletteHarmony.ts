/**
 * describePaletteHarmony — qualitative evaluation of how a set of colors work
 * together as a palette.
 *
 * Why this exists: in photo-paint-game the player finishes a session with N
 * achieved colors (their actual mixes, not the photo's literal clusters). The
 * reward screen shows two things — per-card color accuracy (ΔE2000) and a
 * holistic palette-harmony headline. This function returns the harmony part:
 * a one-line headline plus a row of painter-language chips that describe the
 * palette along the three canonical axes (value, hue, chroma).
 *
 * The three axes — value, hue, chroma — are the project's canonical color
 * vocabulary (see CONTEXT.md). The same axes feed the future tuner inside
 * color-match-game, any per-card scoring breakdown, and every surface that
 * describes color qualitatively. User-facing rendering uses painter-language
 * phrases ("warm tones · wide contrast · medium intensity"), never
 * axis-labelled readouts ("hue: warm").
 *
 * Algorithm: each axis is reduced to a small band (3 levels), then the band
 * combination drives both the chip phrases and the composed headline. Pure,
 * deterministic, on-device. No data files needed.
 *
 * Returns are stable across runs (no randomness, no Math.random).
 */

import type { Lab } from './types';

/** Which canonical axis a chip describes. Stable across UI renderers. */
export type HarmonyAxis = 'value' | 'hue' | 'chroma';

/** Painter-language phrase for one axis, derived from the palette's band on that axis. */
export interface HarmonyChip {
  readonly axis: HarmonyAxis;
  readonly phrase: string;
}

export interface PaletteHarmony {
  /** One-line headline, e.g. "A warm, harmonious palette." Includes the closing period. */
  readonly headline: string;
  /**
   * Three chips, one per axis, in hue → value → chroma order. The order matches
   * the painter-language rendering convention from CONTEXT.md.
   */
  readonly chips: readonly HarmonyChip[];
}

// ─── Band thresholds ────────────────────────────────────────────────────────
//
// Tuned to feel right on typical photo-extracted palettes (4–12 colors).
// Tunable; v1 calibration based on hand-picked references.

/** Value range thresholds (L* delta across the palette). */
const VALUE_NARROW_MAX = 30;
const VALUE_MODERATE_MAX = 60;
// > VALUE_MODERATE_MAX → wide

/**
 * Chroma thresholds. Applied to the **top-half mean** of the palette's chromas
 * (chromas sorted descending, average of the upper half). This captures the
 * dominant chromatic colors and is robust to value-anchor neutrals (very
 * dark or very light colors that are inherently low-chroma but establish
 * the value range). A painter calls a palette "bold" if it contains bold
 * colors, even when paired with deep darks or near-whites.
 */
const CHROMA_MUTED_MAX = 30;
const CHROMA_MEDIUM_MAX = 45;
// > CHROMA_MEDIUM_MAX → bold

/**
 * Below this per-color chroma, an individual color is treated as neutral and
 * excluded from the warm/cool tally. Greys shouldn't drag the palette toward
 * either temperature.
 */
const MIN_CHROMA_FOR_TEMPERATURE = 5;

/**
 * Hue-angle sector (in degrees, measured by atan2(b*, a*)) that counts as
 * warm. Roughly: red (0°) through yellow-green (110°), with a small dip into
 * the red-magenta side (down to -30°). Anything outside this sector is cool.
 *
 * Picked from the painter's warm/cool circle, not from a uniform 180° split:
 *   - Red (h=0°): warm
 *   - Orange (h~40°): warm
 *   - Yellow (h~90°): warm
 *   - Green (h~135°): cool
 *   - Cyan/Blue (h~200°/-90° to -160°): cool
 *   - Violet/Magenta (h~-30° to -60°): borderline; lean cool
 */
const WARM_SECTOR_MIN_DEG = -30;
const WARM_SECTOR_MAX_DEG = 110;

/**
 * Warm-share thresholds: fraction of the palette's chromatic weight that
 * falls in the warm sector. > WARM_DOMINANT → warm; < COOL_DOMINANT → cool;
 * otherwise balanced. The gap from 0.3 to 0.7 is the "no dominant
 * temperature" zone.
 */
const WARM_DOMINANT = 0.7;
const COOL_DOMINANT = 0.3;

// ─── Band types ─────────────────────────────────────────────────────────────

type ValueBand = 'narrow' | 'moderate' | 'wide';
type ChromaBand = 'muted' | 'medium' | 'bold';
type Temperature = 'warm' | 'cool' | 'balanced';

interface Bands {
  readonly value: ValueBand;
  readonly chroma: ChromaBand;
  readonly temperature: Temperature;
}

// ─── Band-to-phrase maps ────────────────────────────────────────────────────

const VALUE_PHRASE: Record<ValueBand, string> = {
  narrow: 'soft contrast',
  moderate: 'moderate contrast',
  wide: 'wide contrast',
};

const CHROMA_PHRASE: Record<ChromaBand, string> = {
  muted: 'muted intensity',
  medium: 'medium intensity',
  bold: 'bold intensity',
};

const TEMPERATURE_PHRASE: Record<Temperature, string> = {
  warm: 'warm tones',
  cool: 'cool tones',
  balanced: 'balanced tones',
};

// ─── Headline composition ───────────────────────────────────────────────────

/**
 * Compose a single-sentence headline from the three bands. Handles 13 distinct
 * outcomes — more than the v1 minimum of 8 — by branching on temperature
 * first, then chroma + value modifiers.
 */
function composeHeadline(b: Bands): string {
  if (b.temperature === 'warm') {
    if (b.chroma === 'bold' && b.value === 'wide') return 'A luminous, warm palette.';
    if (b.chroma === 'bold') return 'A warm, vibrant palette.';
    if (b.chroma === 'muted' && b.value === 'narrow') return 'A warm, earthy palette.';
    if (b.chroma === 'muted') return 'A soft, warm palette.';
    return 'A warm, balanced palette.';
  }
  if (b.temperature === 'cool') {
    if (b.chroma === 'bold' && b.value === 'wide') return 'A luminous, cool palette.';
    if (b.chroma === 'bold') return 'A cool, vibrant palette.';
    if (b.chroma === 'muted' && b.value === 'narrow') return 'A quiet, cool palette.';
    if (b.chroma === 'muted') return 'A soft, cool palette.';
    return 'A cool, balanced palette.';
  }
  // balanced (no dominant temperature)
  if (b.value === 'wide') return 'A high-contrast palette.';
  if (b.chroma === 'muted') return 'A quiet palette.';
  return 'A balanced palette.';
}

// ─── Axis computation ───────────────────────────────────────────────────────

function valueBand(colors: readonly Lab[]): ValueBand {
  let lo = Infinity;
  let hi = -Infinity;
  for (const c of colors) {
    if (c.L < lo) lo = c.L;
    if (c.L > hi) hi = c.L;
  }
  const range = hi - lo;
  if (range < VALUE_NARROW_MAX) return 'narrow';
  if (range < VALUE_MODERATE_MAX) return 'moderate';
  return 'wide';
}

function chromaBand(colors: readonly Lab[]): { band: ChromaBand; aggregate: number } {
  // Sort chromas descending, then take the mean of the upper half. This
  // captures the palette's dominant chromatic colors while ignoring
  // value-anchor neutrals (very dark / very light colors that are inherently
  // low-chroma but used to establish contrast).
  const chromas = colors.map((c) => Math.sqrt(c.a * c.a + c.b * c.b)).sort((a, b) => b - a);
  const topCount = Math.max(1, Math.ceil(chromas.length / 2));
  const aggregate = chromas.slice(0, topCount).reduce((s, c) => s + c, 0) / topCount;
  if (aggregate < CHROMA_MUTED_MAX) return { band: 'muted', aggregate };
  if (aggregate < CHROMA_MEDIUM_MAX) return { band: 'medium', aggregate };
  return { band: 'bold', aggregate };
}

/**
 * Temperature is derived by tallying which side of the warm/cool circle each
 * color falls on, weighted by its chroma. This handles palettes where Lab's
 * a* axis alone misleads — pure blues have positive a* (slight magenta tilt)
 * but very negative b*, and the painter's eye reads them as cool.
 *
 *   - Each color's hue angle h = atan2(b*, a*) determines its sector
 *     (warm if h ∈ [-30°, 110°], cool otherwise).
 *   - Each color contributes its own chroma to the side it lands on. Neutrals
 *     (chroma below MIN_CHROMA_FOR_TEMPERATURE) are skipped — they shouldn't
 *     drag the palette toward either temperature.
 *   - The warm-share ratio decides: > WARM_DOMINANT → warm; < COOL_DOMINANT →
 *     cool; in between → balanced (no temperature dominates).
 */
function temperatureBand(colors: readonly Lab[]): Temperature {
  let warmWeight = 0;
  let coolWeight = 0;

  for (const c of colors) {
    const chroma = Math.sqrt(c.a * c.a + c.b * c.b);
    if (chroma < MIN_CHROMA_FOR_TEMPERATURE) continue;
    const hueDeg = (Math.atan2(c.b, c.a) * 180) / Math.PI;
    if (hueDeg > WARM_SECTOR_MIN_DEG && hueDeg < WARM_SECTOR_MAX_DEG) {
      warmWeight += chroma;
    } else {
      coolWeight += chroma;
    }
  }

  const total = warmWeight + coolWeight;
  if (total === 0) return 'balanced'; // entirely neutral palette
  const warmShare = warmWeight / total;
  if (warmShare > WARM_DOMINANT) return 'warm';
  if (warmShare < COOL_DOMINANT) return 'cool';
  return 'balanced';
}

// ─── Public API ─────────────────────────────────────────────────────────────

/**
 * Reduce a palette of Lab colors to a harmony headline plus axis chips.
 *
 * @param colors  The palette to evaluate. Must be non-empty.
 * @throws        Error when `colors` is empty.
 */
export function describePaletteHarmony(colors: readonly Lab[]): PaletteHarmony {
  if (colors.length === 0) {
    throw new Error('describePaletteHarmony: colors must be non-empty');
  }

  const value = valueBand(colors);
  const { band: chroma } = chromaBand(colors);
  const temperature = temperatureBand(colors);

  const bands: Bands = { value, chroma, temperature };

  const chips: HarmonyChip[] = [
    { axis: 'hue', phrase: TEMPERATURE_PHRASE[temperature] },
    { axis: 'value', phrase: VALUE_PHRASE[value] },
    { axis: 'chroma', phrase: CHROMA_PHRASE[chroma] },
  ];

  return {
    headline: composeHeadline(bands),
    chips,
  };
}
