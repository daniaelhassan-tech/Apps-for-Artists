/*
 * Adaptive performance tiering.
 *
 * Boot-time classification of the device into low / mid / high based on
 * `expo-device`'s deviceYearClass. The fluid engine is GPU-bound; on older
 * devices we drop SIM_RESOLUTION, DYE_RESOLUTION, MAX_PARTICLES, and the
 * per-splat particle counts so add-pigment doesn't tank framerate.
 *
 * Init-time knobs (SIM_RESOLUTION, DYE_RESOLUTION, MAX_PARTICLES) must be
 * passed to <FluidCanvas config={...}> at mount — setConfig won't reallocate
 * the FBOs.
 */

import type { FluidConfig } from '@afa/fluid-engine';
import * as Device from 'expo-device';

export type PerfTier = 'low' | 'mid' | 'high';

export function detectPerfTier(): PerfTier {
  // Device.deviceYearClass is null on simulator and on iOS. Fall through
  // to 'high' there — the simulator handles the GPU load fine.
  const year = Device.deviceYearClass ?? 0;
  if (year > 0 && year < 2019) return 'low';
  if (year > 0 && year < 2022) return 'mid';
  return 'high';
}

// Per-tier engine overrides. MAX_PARTICLES MUST be a perfect square — the
// particle-state texture is allocated as sqrt(MAX_PARTICLES) on a side.
//   256² = 65536    (low)
//   384² = 147456   (mid)
//   512² = 262144   (high — engine default)
export const PERF_OVERRIDES: Record<PerfTier, Partial<FluidConfig>> = {
  low: {
    SIM_RESOLUTION: 256,
    DYE_RESOLUTION: 512,
    MAX_PARTICLES: 65536,
    PARTICLES_PER_SPLAT: 96,
    SEGMENT_PARTICLES_PER_SUBSAMPLE: 96,
    SPRITE_PX: 18, // step down from GAME_CONFIG's 24 to keep fillrate sane
  },
  mid: {
    SIM_RESOLUTION: 384,
    DYE_RESOLUTION: 768,
    MAX_PARTICLES: 147456,
    PARTICLES_PER_SPLAT: 160,
    SEGMENT_PARTICLES_PER_SUBSAMPLE: 192,
  },
  high: {
    // empty — use GAME_CONFIG as authored
  },
};
