import { requirePigment } from '@afa/paint-data';
import type { ColorMixer } from './ColorMixer';
import { hexToRgb, linearToXyz, srgbToLinear, xyzToLab } from './conversions';
import { deltaE2000, score as scoreFn } from './scoring';
import type { Lab, LinearRGB, MixInput } from './types';

const EPS = 0.005;

/**
 * Multiplicative pigment-mixing approximation: weighted geometric mean of
 * linear-RGB pigment values (equivalent to subtractive Beer–Lambert mixing
 * with a single absorption channel per primary).
 *
 * Why it's better than NaiveRGBMixer for paint:
 * - Linear-RGB averaging always pulls mixes toward the centroid of color
 *   space, so any two distant pigments mix toward gray. That's wrong for
 *   paint: warm yellow + warm red should stay a saturated orange.
 * - Geometric mean is multiplicative — it preserves "color identity" of
 *   the strongest absorber in each channel. Mixing red (≈(1,0,0)) with
 *   yellow (≈(1,1,0)) gives (sqrt(1*1), sqrt(0*1), sqrt(0*0)) = (1,0,0)
 *   = red. Same-bias mixes stay saturated.
 * - White (≈(1,1,1)) acts as a tinter: mixing with anything pulls each
 *   channel toward 1 by a fractional power, lightening without saturating
 *   the mix to white.
 * - Two opposite-bias colors (e.g., warm yellow + cool blue) mix muddy
 *   in all channels — because both pigments absorb something in each
 *   channel, the product is low. That matches real-paint behavior.
 *
 * The EPS floor (0.005) avoids log(0) for pigments with very dark
 * channels (e.g., Carbon Black). Channels never collapse to absolute
 * zero, but get close enough to produce believable shadows.
 *
 * Caveats / limitations:
 * - Not pigment-spectrum accurate. Real pigments absorb across many
 *   wavelengths; this approximation uses only sRGB primaries. The
 *   future KubelkaMunkMixer with reflectance curves will do better.
 * - Doesn't model opacity / scattering vs. translucency, just hue
 *   composition. Cadmium Yellow Medium and Hansa Yellow with very
 *   different opacities mix the same way here.
 */
export class SubtractiveMixer implements ColorMixer {
  mix(inputs: readonly MixInput[]): Lab {
    if (inputs.length === 0) {
      throw new Error('SubtractiveMixer.mix: at least one input is required');
    }

    let totalWeight = 0;
    let logR = 0;
    let logG = 0;
    let logB = 0;

    for (const input of inputs) {
      if (!Number.isFinite(input.grams) || input.grams < 0) {
        throw new Error(
          `SubtractiveMixer.mix: grams must be a non-negative finite number, got ${input.grams} for ${input.pigmentId}`,
        );
      }
      if (input.grams === 0) continue;
      const pigment = requirePigment(input.pigmentId);
      const lin = srgbToLinear(hexToRgb(pigment.masstoneHex));
      logR += Math.log(Math.max(EPS, lin.r)) * input.grams;
      logG += Math.log(Math.max(EPS, lin.g)) * input.grams;
      logB += Math.log(Math.max(EPS, lin.b)) * input.grams;
      totalWeight += input.grams;
    }

    if (totalWeight === 0) {
      throw new Error('SubtractiveMixer.mix: total quantity must be greater than zero');
    }

    const mixed: LinearRGB = {
      r: Math.exp(logR / totalWeight),
      g: Math.exp(logG / totalWeight),
      b: Math.exp(logB / totalWeight),
    };
    return xyzToLab(linearToXyz(mixed));
  }

  distance(a: Lab, b: Lab): number {
    return deltaE2000(a, b);
  }

  score(target: Lab, mixed: Lab): number {
    return scoreFn(target, mixed);
  }
}
