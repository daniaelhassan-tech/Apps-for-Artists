import { requirePigment } from '@afa/paint-data';
import type { ColorMixer } from './ColorMixer';
import { hexToRgb, linearToXyz, srgbToLinear, xyzToLab } from './conversions';
import { deltaE2000, score as scoreFn } from './scoring';
import type { Lab, LinearRGB, MixInput } from './types';

/**
 * v0.1 placeholder mixer. Weighted average of linear-RGB masstones by quantity.
 *
 * Pros: trivially correct math, no dependencies on spectral data, fast.
 * Cons: NOT pigment-accurate. Phthalo Blue + Cadmium Yellow mixed in linear RGB
 * gives a grayish-green, not the saturated green real acrylics produce.
 *
 * The interface is the architectural piece — `KubelkaMunkMixer` lands behind
 * the same interface when pigment reflectance data is wired up.
 */
export class NaiveRGBMixer implements ColorMixer {
  mix(inputs: readonly MixInput[]): Lab {
    if (inputs.length === 0) {
      throw new Error('NaiveRGBMixer.mix: at least one input is required');
    }
    let totalWeight = 0;
    let rAcc = 0;
    let gAcc = 0;
    let bAcc = 0;
    for (const input of inputs) {
      if (!Number.isFinite(input.grams) || input.grams < 0) {
        throw new Error(
          `NaiveRGBMixer.mix: grams must be a non-negative finite number, got ${input.grams} for ${input.pigmentId}`,
        );
      }
      if (input.grams === 0) continue;
      const pigment = requirePigment(input.pigmentId);
      const lin = srgbToLinear(hexToRgb(pigment.masstoneHex));
      rAcc += lin.r * input.grams;
      gAcc += lin.g * input.grams;
      bAcc += lin.b * input.grams;
      totalWeight += input.grams;
    }
    if (totalWeight === 0) {
      throw new Error('NaiveRGBMixer.mix: total quantity must be greater than zero');
    }
    const mixed: LinearRGB = {
      r: rAcc / totalWeight,
      g: gAcc / totalWeight,
      b: bAcc / totalWeight,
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
