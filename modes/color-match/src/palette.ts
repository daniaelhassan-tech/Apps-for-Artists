/*
 * Extensible pigment palette for color-match.
 *
 * Goals (per the Phase-1/2/3 onboarding stub in docs/onboarding-flow.md):
 *   - Support 1–24 active pigments with no UI restructuring.
 *   - No fixed "warm / cool / neutral" rows. Pigments are sorted by hue
 *     angle in CIELab (atan2(b, a)) so the dock reads as a continuous
 *     spectrum and future packs slot in naturally.
 *   - Each swatch carries its Color Index id ("PB15:0") and colloquial
 *     name ("Phthalo Blue") so the UI can render a two-line caption.
 *
 * `ACTIVE_PALETTE_IDS` is the single IAP-swap point — a future
 * entitlements check rewrites this list to deliver per-user packs;
 * everything downstream (the dock, the gesture handler, the recipe
 * overlay) reads `PALETTE` and `swatchFor(id)` without caring how the
 * IDs were chosen.
 *
 * Boundary file: this is the only place in the mode that touches
 * @afa/paint-data or @afa/color-engine conversion helpers.
 */

import { hexToLab, hexToRgb, srgbToLinear } from '@afa/color-engine';
import { PAINT_CONFIG } from '@afa/fluid-engine';
import { PIGMENTS, type Pigment } from '@afa/paint-data';

export interface Swatch {
  /** Pigment Color Index id (e.g. "PB15:0"). */
  readonly id: string;
  /** Display name from paint-data (e.g. "Phthalo Blue Red Shade"). */
  readonly name: string;
  /** Hex masstone for UI rendering of the swatch button. */
  readonly hex: string;
  /** Linear-RGB scaled by SPLAT_INTENSITY — feeds the engine splat. */
  readonly color: { readonly r: number; readonly g: number; readonly b: number };
  /**
   * Hue angle in CIELab (radians, atan2(b, a)). Used for spectrum
   * ordering. Achromatic pigments (chroma < CHROMA_EPSILON) get NaN and
   * sort to the end of the dock.
   */
  readonly hueAngle: number;
}

// Below this chroma in Lab space, the pigment is essentially achromatic
// (whites, blacks, certain umbers) and a hue angle is meaningless.
const CHROMA_EPSILON = 5;

function toSwatch(p: Pigment): Swatch {
  const lin = srgbToLinear(hexToRgb(p.masstoneHex));
  const k = PAINT_CONFIG.SPLAT_INTENSITY;
  const lab = hexToLab(p.masstoneHex);
  const chroma = Math.hypot(lab.a, lab.b);
  return {
    id: p.id,
    name: p.name,
    hex: p.masstoneHex,
    color: { r: lin.r * k, g: lin.g * k, b: lin.b * k },
    hueAngle: chroma < CHROMA_EPSILON ? Number.NaN : Math.atan2(lab.b, lab.a),
  };
}

function lookup(ids: ReadonlyArray<string>): Swatch[] {
  return ids.flatMap((id) => {
    const p = PIGMENTS.find((x) => x.id === id);
    return p ? [toSwatch(p)] : [];
  });
}

/**
 * IAP swap point. The active set of pigments. Today: all 12 pigments
 * the production APK ships with. A future entitlements layer rewrites
 * this list to deliver smaller (onboarding Phase 1/2) or larger
 * (vivid-pack, specialty-pack) selections.
 *
 * Order here is the canonical "what's in the active set"; visual
 * ordering in the dock is decided downstream by hue-angle sort.
 */
export const ACTIVE_PALETTE_IDS: ReadonlyArray<string> = [
  // Hues (warm + cool variants of each family)
  'PY175', // Yellow (cool)
  'PY154', // Yellow (warm)
  'PG7', // Green (cool)
  'PG36', // Green (warm)
  'PB15:3', // Blue (cool / green shade)
  'PB15:0', // Blue (warm / red shade)
  'PR122', // Red (cool)
  'PR112', // Red (warm)
  // Neutrals
  'PBr7', // Burnt Umber — "dark yellow" per Carder
  'PBk7', // Carbon Black
  'PW6', // Titanium White (warm side)
  'PW6:1', // Titanium White (cool side)
];

/**
 * The active palette as Swatch objects, sorted by hue angle so the dock
 * reads as a continuous spectrum (yellow → green → cyan → blue → magenta
 * → red), with achromatics (whites, blacks, umbers) trailing at the end.
 * Adding new pigments to ACTIVE_PALETTE_IDS slots them into the correct
 * spectral location automatically.
 */
export const PALETTE: ReadonlyArray<Swatch> = sortBySpectrum(lookup(ACTIVE_PALETTE_IDS));

function sortBySpectrum(swatches: Swatch[]): Swatch[] {
  // Chromatic swatches: order by hue angle, starting at yellow (b > 0,
  // a near zero → angle near π/2) and walking the wheel.
  const chromatic = swatches.filter((s) => !Number.isNaN(s.hueAngle));
  const achromatic = swatches.filter((s) => Number.isNaN(s.hueAngle));
  // Walk the wheel starting from yellow (90°). Subtract π/2 then
  // normalize to [0, 2π) so yellow→green→blue→red is monotonically
  // increasing.
  const TAU = Math.PI * 2;
  chromatic.sort((a, b) => {
    const aa = (a.hueAngle - Math.PI / 2 + TAU) % TAU;
    const bb = (b.hueAngle - Math.PI / 2 + TAU) % TAU;
    return aa - bb;
  });
  // Achromatics: order white → umbers → black (light to dark) so the
  // tail of the dock reads from lightest to darkest neutral. Use the
  // L of the masstone hex for this — pure hue angle is undefined here.
  achromatic.sort((a, b) => hexToLab(b.hex).L - hexToLab(a.hex).L);
  return [...chromatic, ...achromatic];
}

/** Lookup helper for converting a pigmentId → its display swatch. */
export function swatchFor(pigmentId: string): Swatch | undefined {
  return PALETTE.find((s) => s.id === pigmentId);
}

/**
 * Chunk the (sorted) palette into rows of `width` for grid rendering.
 * Default width 4 keeps the dock readable at standard mobile widths;
 * with 12 pigments this is 3 rows of 4, with 24 it would be 6 rows.
 * The final row pads with `undefined` so the grid stays rectangular —
 * the UI hides empty cells.
 */
export const SWATCHES_PER_ROW = 4;

export function chunkIntoRows(
  palette: ReadonlyArray<Swatch>,
  width: number = SWATCHES_PER_ROW,
): ReadonlyArray<ReadonlyArray<Swatch>> {
  if (width <= 0) return [palette];
  const out: Swatch[][] = [];
  for (let i = 0; i < palette.length; i += width) {
    out.push(palette.slice(i, i + width));
  }
  return out;
}
