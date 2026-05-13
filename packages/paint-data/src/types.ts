/**
 * Pigment opacity class. Affects how a pigment behaves in glazing layers and
 * is displayed to the user as a visual hint on the palette.
 */
export type Opacity = 'opaque' | 'semiOpaque' | 'translucent' | 'transparent';

/**
 * Color bias — the hidden secondary lean of a pigment. Critical for mixing:
 * SAME-bias pairs produce vivid secondaries (cool yellow + cool blue → bright
 * green); OPPOSITE-bias pairs mute toward neutral. The 12 starter pigments are
 * deliberately split into warm/cool pairs across yellow, red, blue, and green
 * so the player can experience this directly. Neutrals (white, black, umber,
 * titan buff) don't carry a meaningful bias for our purposes.
 *
 * Reference: willkempartschool.com/the-hidden-secret-of-colour-mixing/
 */
export type Bias = 'warm' | 'cool' | 'neutral';

/**
 * A single pigment entry. Keyed by Color Index code — the public-domain
 * industry-wide pigment identifier (e.g., "PB15" for Phthalo Blue).
 *
 * Reflectance curve is null in v0.1 (NaiveRGBMixer doesn't need it). When the
 * KubelkaMunkMixer lands, this slot will be populated with a 36-sample curve
 * (380nm–730nm at 10nm intervals) sourced from open academic references.
 */
export interface Pigment {
  /** Color Index code, the primary key. */
  readonly id: string;
  /** Generic pigment name. NEVER a manufacturer brand — only Color Index nomenclature, e.g. "Phthalo Blue (PB15:3)". See docs/forbidden-brand-strings.txt for the enforced list. */
  readonly name: string;
  /** Color Index code (e.g., "PB15", "PR108"). Same as id for lookup convenience. */
  readonly ciCode: string;
  /** Approximate masstone (full-strength color) as a #RRGGBB hex string. */
  readonly masstoneHex: string;
  readonly opacity: Opacity;
  /**
   * Color bias — warm/cool/neutral. See `Bias` type for why this matters.
   */
  readonly bias: Bias;
  /**
   * Spectral reflectance curve sampled at 10nm intervals from 380nm to 730nm
   * (36 values, each in [0, 1]). Populated when KubelkaMunkMixer ships.
   */
  readonly reflectance: readonly number[] | null;
}
