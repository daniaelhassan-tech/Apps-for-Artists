/**
 * Pigment opacity class. Affects how a pigment behaves in glazing layers and
 * is displayed to the user as a visual hint on the palette.
 */
export type Opacity = 'opaque' | 'semiOpaque' | 'translucent' | 'transparent';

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
  /** Generic pigment name. NEVER a brand name (no "Golden", "Liquitex", etc.). */
  readonly name: string;
  /** Color Index code (e.g., "PB15", "PR108"). Same as id for lookup convenience. */
  readonly ciCode: string;
  /** Approximate masstone (full-strength color) as a #RRGGBB hex string. */
  readonly masstoneHex: string;
  readonly opacity: Opacity;
  /**
   * Spectral reflectance curve sampled at 10nm intervals from 380nm to 730nm
   * (36 values, each in [0, 1]). Populated when KubelkaMunkMixer ships.
   */
  readonly reflectance: readonly number[] | null;
}
