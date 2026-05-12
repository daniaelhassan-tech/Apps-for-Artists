import type { Lab, MixInput } from './types';

/**
 * The mixing-engine interface. All implementations (NaiveRGBMixer in v0.1,
 * KubelkaMunkMixer when pigment reflectance data lands) implement this.
 * Consumers always depend on the interface, never on a concrete class.
 *
 * Pure: no React, no native modules, no I/O. Methods are referentially
 * transparent — same input always produces same output.
 */
export interface ColorMixer {
  /**
   * Mix the listed pigments at the given quantities. Returns the mixed
   * color in CIE Lab (D65). Implementations may interpret quantities
   * differently (linear weights vs spectral weighting) but the contract
   * is: order doesn't matter, scale doesn't matter (only ratios do),
   * and zero-quantity entries are ignored.
   *
   * Throws if inputs is empty, every quantity is zero, any quantity is
   * negative, or any pigmentId is unknown.
   */
  mix(inputs: readonly MixInput[]): Lab;

  /** ΔE2000 perceptual distance between two colors. */
  distance(a: Lab, b: Lab): number;

  /** 0..100 closeness score where 100 = identical. */
  score(target: Lab, mixed: Lab): number;
}
