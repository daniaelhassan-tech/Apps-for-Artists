import { requireMixboxMapping } from '@afa/paint-data';
// @ts-expect-error -- mixbox ships no type declarations.
import mixbox from 'mixbox';
import type { ColorMixer } from './ColorMixer';
import { linearToXyz, srgbToLinear, xyzToLab } from './conversions';
import { deltaE2000, score as scoreFn } from './scoring';
import type { Lab, MixInput, RGB } from './types';

/**
 * Pigment mixing via mixbox (Sochorová & Jamriška, "Practical Pigment Mixing
 * for Digital Painting", SIGGRAPH Asia 2021, scrtwpns.com/mixbox).
 *
 * Mixbox is a closed-form pigment model trained on real Kubelka-Munk data
 * for 13 pigments (Cadmium Yellow, Hansa Yellow, Cadmium Orange, Cadmium Red,
 * Quinacridone Magenta, Cobalt Violet, Ultramarine Blue, Cobalt Blue, Phthalo
 * Blue, Phthalo Green, Permanent Green, Sap Green, Burnt Sienna). Any sRGB
 * input is decoded into a 7-dimensional "latent" representation; mixing is
 * done by weighted average of latents; the result is decoded back to sRGB.
 *
 * Why this is a strict upgrade from SubtractiveMixer:
 *   - Captures the masstone/undertone gap for transparent pigments (the
 *     phthalo-blue + white case the audit showed was 24 L units wrong).
 *   - Captures relative tinting strength implicitly because the latent
 *     decoder is trained on real-paint behaviour, not on RGB primaries.
 *   - No reflectance-curve sourcing required — the trained model ships
 *     with the library.
 *
 * Pigment substitutions are documented in `@afa/paint-data/mixboxMapping`.
 * Notable forced choices:
 *   - PR112 (Naphthol Red Light) ↔ Cadmium Red — modest hue gap.
 *   - PBr7 (Raw Umber) ↔ Burnt Sienna — only earth in the mixbox set.
 *   - PW6:1 (Titan Buff) — no direct match, mapped to an off-white RGB.
 *
 * Licensing note: mixbox 2.0 is CC-BY-NC-4.0 (non-commercial). Apps-for-Artists
 * is a hobby/educational project today; if we ever monetise the mixer this
 * needs a commercial license from Secret Weapons (mixbox@scrtwpns.com) or a
 * swap to a K-M solver with our own reflectance data.
 */
export class MixboxMixer implements ColorMixer {
  mix(inputs: readonly MixInput[]): Lab {
    if (inputs.length === 0) {
      throw new Error('MixboxMixer.mix: at least one input is required');
    }

    // Collect normalised mixing weights.
    let totalWeight = 0;
    const weighted: { rgb: readonly [number, number, number]; w: number }[] = [];
    for (const input of inputs) {
      if (!Number.isFinite(input.grams) || input.grams < 0) {
        throw new Error(
          `MixboxMixer.mix: grams must be a non-negative finite number, got ${input.grams} for ${input.pigmentId}`,
        );
      }
      if (input.grams === 0) continue;
      const mapping = requireMixboxMapping(input.pigmentId);
      weighted.push({ rgb: mapping.rgb, w: input.grams });
      totalWeight += input.grams;
    }

    if (totalWeight === 0) {
      throw new Error('MixboxMixer.mix: total quantity must be greater than zero');
    }

    // Build a weighted-sum latent (the mixbox-documented multi-color recipe).
    const LATENT_SIZE: number = mixbox.LATENT_SIZE;
    const zMix = new Array<number>(LATENT_SIZE).fill(0);
    for (const { rgb, w } of weighted) {
      const t = w / totalWeight;
      const z = mixbox.rgbToLatent(rgb[0], rgb[1], rgb[2]) as number[];
      for (let i = 0; i < LATENT_SIZE; i++) {
        zMix[i] += t * z[i]!;
      }
    }

    const rgbArr = mixbox.latentToRgb(zMix) as [number, number, number];
    const rgb: RGB = { r: rgbArr[0], g: rgbArr[1], b: rgbArr[2] };
    return xyzToLab(linearToXyz(srgbToLinear(rgb)));
  }

  distance(a: Lab, b: Lab): number {
    return deltaE2000(a, b);
  }

  score(target: Lab, mixed: Lab): number {
    return scoreFn(target, mixed);
  }
}
