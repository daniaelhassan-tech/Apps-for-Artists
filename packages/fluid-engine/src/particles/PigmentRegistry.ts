/*
 * PigmentRegistry — CPU-side store mapping linear-RGB pigment colors to
 * stable integer IDs, plus a per-pigment Beer-Lambert absorption coefficient
 * uploaded to the deposition fragment shader as a `vec3 uAbsorption[N]` array.
 *
 * Why a registry instead of passing color directly to the shader:
 *   - Particles are emitted at high frequency (potentially hundreds per
 *     frame) and live for seconds. Storing an integer pigmentId per particle
 *     (1 channel of an RGBA16F state texture) is 4x cheaper than storing
 *     a full vec3 color per particle.
 *   - It preserves pigment identity at the particle level — two reds and a
 *     blue keep their distinct IDs as they're advected, only merging into a
 *     blended texel at the deposit step.
 *   - It sets us up cleanly for Stage 2 (Kubelka-Munk): add a parallel
 *     `uScattering[N]` array; particles are unchanged.
 *
 * Absorption derivation: K = -log(max(linearRGB, EPS)). This is the standard
 * "treat the pigment color as its reflectance at unit thickness" trick — at
 * thickness T=1 with mass M=1, exp(-K) recovers the original color. Larger
 * thickness or mass produces deeper saturation (Beer-Lambert).
 */

const MAX_PIGMENTS = 64;
const EPS = 0.01;

export type LinearRGB = { readonly r: number; readonly g: number; readonly b: number };

type Entry = {
  readonly id: number;
  readonly key: string;
  readonly rgb: LinearRGB;
  readonly absorption: readonly [number, number, number];
};

export class PigmentRegistry {
  private readonly byKey = new Map<string, Entry>();
  private readonly entries: Entry[] = [];

  /**
   * Register a pigment by its linear-RGB color. Returns a stable integer ID.
   * If the same color (to 4 decimal places) was previously registered, the
   * existing ID is returned — repeated calls are idempotent.
   *
   * Throws when the registry is full (cap = 64). Callers should register
   * their palette once at mount, not on every splat.
   */
  register(rgb: LinearRGB): number {
    const key = keyOf(rgb);
    const existing = this.byKey.get(key);
    if (existing != null) return existing.id;

    if (this.entries.length >= MAX_PIGMENTS) {
      throw new Error(
        `PigmentRegistry is full (cap=${MAX_PIGMENTS}). Register palette once at mount instead of per-splat.`,
      );
    }

    const id = this.entries.length;
    const absorption: readonly [number, number, number] = [
      -Math.log(Math.max(EPS, rgb.r)),
      -Math.log(Math.max(EPS, rgb.g)),
      -Math.log(Math.max(EPS, rgb.b)),
    ];
    const entry: Entry = { id, key, rgb, absorption };
    this.entries.push(entry);
    this.byKey.set(key, entry);
    return id;
  }

  /** Total registered pigments. */
  count(): number {
    return this.entries.length;
  }

  /**
   * Return a Float32Array of length MAX_PIGMENTS*3 with absorption vectors
   * packed contiguously. Unregistered slots are filled with zero (which would
   * mean "no absorption = transparent" — but a particle should never reference
   * an unregistered slot, so this only matters if a uniform read goes out of
   * range, which the deposition shader guards against).
   */
  getAbsorptionArray(): Float32Array {
    const arr = new Float32Array(MAX_PIGMENTS * 3);
    for (const e of this.entries) {
      const base = e.id * 3;
      arr[base] = e.absorption[0];
      arr[base + 1] = e.absorption[1];
      arr[base + 2] = e.absorption[2];
    }
    return arr;
  }

  /** Cap (64). Exposed so callers can size their own data structures consistently. */
  static readonly MAX_PIGMENTS = MAX_PIGMENTS;
}

function keyOf(rgb: LinearRGB): string {
  return `${rgb.r.toFixed(4)},${rgb.g.toFixed(4)},${rgb.b.toFixed(4)}`;
}
