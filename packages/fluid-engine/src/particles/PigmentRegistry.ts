/*
 * PigmentRegistry — CPU-side store mapping linear-RGB pigment colors to
 * stable integer IDs, with a per-pigment Beer-Lambert absorption coefficient
 * that the deposition fragment shader reads from a 1D LUT texture.
 *
 * Why a registry instead of passing color directly to the particle shader:
 *   - Particles emit at high frequency (hundreds/frame) and live for seconds.
 *     Storing an integer pigmentID per particle (one channel of an RGBA16F
 *     state texture) is 4x cheaper than storing a full vec3 color per particle.
 *   - It preserves pigment identity at the particle level — two reds and a
 *     blue keep distinct IDs while in flight, only merging into a blended
 *     texel at the deposit step.
 *   - Sets us up cleanly for true Kubelka-Munk later (Stage 2): add a parallel
 *     `uScattering[N]` table; particles are unchanged.
 *
 * Absorption derivation: K = -log(max(linearRGB, EPS)). Standard
 * "treat sRGB as reflectance at unit thickness" — at thickness T=1 with mass
 * M=1, exp(-K) recovers the original color. Larger thickness or mass
 * produces deeper saturation (Beer-Lambert).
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
   * Idempotent — the same color (to 4 decimal places) returns the existing ID.
   * Throws when the registry is full (cap = 64). Callers should register their
   * palette once at mount, not on every splat.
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
   * Pack absorption vectors into a `MAX_PIGMENTS × 1` RGBA-style Float32Array
   * (laid out as `[K_r, K_g, K_b, 0]` per texel) for upload to the LUT texture
   * the deposit fragment shader samples. Unregistered slots are zero.
   */
  getAbsorptionRGBA(): Float32Array {
    const arr = new Float32Array(MAX_PIGMENTS * 4);
    for (const e of this.entries) {
      const base = e.id * 4;
      arr[base] = e.absorption[0];
      arr[base + 1] = e.absorption[1];
      arr[base + 2] = e.absorption[2];
      // arr[base + 3] = 0  (already)
    }
    return arr;
  }

  /** Cap. Exposed so callers can size their own data structures consistently. */
  static readonly MAX_PIGMENTS = MAX_PIGMENTS;
}

function keyOf(rgb: LinearRGB): string {
  return `${rgb.r.toFixed(4)},${rgb.g.toFixed(4)},${rgb.b.toFixed(4)}`;
}
