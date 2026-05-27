/*
 * Curated daily targets — a deterministic cycle, same target on the same
 * date for every player.
 *
 * Carder palette constraint: every target here is hand-picked to be
 * achievable in real-life from the four Carder pigments (Titanium White
 * PW6, Cadmium Yellow PY175, Cadmium Red Light PR112, Ultramarine Blue
 * PB15:0). The mixes are intentionally muted — Carder is an oil-painter's
 * portrait set, so saturated chroma is gently out of reach by design.
 *
 * If/when the player swaps to a richer set (Golden, Daniel Smith, Old
 * Masters), these targets are still inside any superset's gamut. No
 * fully-saturated greens, no pure black-rich darks here.
 *
 * The list cycles via `targetForDate(iso)` using a fixed epoch — same date
 * always returns the same target. New entries can be appended; existing
 * entries should not be reordered (a player who cleared "lavender" on day
 * 7 should still see day 7 == lavender forever).
 */

import { todayIso } from '../lib/date';

export interface DailyTarget {
  name: string;
  hex: string;
}

export const DAILY_TARGETS: DailyTarget[] = [
  // Carder-mixable, hand-picked. Order is frozen.
  { name: 'Ultramarine tint', hex: '#9DA9D6' }, // UM + W
  { name: 'Warm cream', hex: '#F2E1B7' }, // Y + W (light)
  { name: 'Salmon pink', hex: '#E4A99C' }, // R + W
  { name: 'Olive', hex: '#7B7A4E' }, // Y + UM (no green pigment)
  { name: 'Brick', hex: '#A04A35' }, // R + Y
  { name: 'Lavender', hex: '#A89AC4' }, // UM + R + W
  { name: 'Burnt sienna', hex: '#9A5A38' }, // R + Y + small UM
  { name: 'Sky', hex: '#B8C5DD' }, // UM + R + lots W
  { name: 'Mustard', hex: '#C7973E' }, // Y + R
  { name: 'Slate', hex: '#5E6478' }, // UM + R + Y, low W
  { name: 'Peach', hex: '#F0C4A0' }, // R + Y + W
  { name: 'Periwinkle', hex: '#9CA6CF' }, // UM + W + tiny R
  { name: 'Terracotta', hex: '#BE7858' }, // R + Y + W
  { name: 'Forest dim', hex: '#5F6B45' }, // Y + UM, low W
];

/**
 * Pick today's target deterministically — same date always returns the
 * same target. Cycles the list once exhausted.
 */
export function targetForDate(iso: string = todayIso()): DailyTarget {
  const epoch = new Date('2026-01-01T00:00:00').getTime();
  const day = Math.floor((new Date(`${iso}T00:00:00`).getTime() - epoch) / 86_400_000);
  const i = ((day % DAILY_TARGETS.length) + DAILY_TARGETS.length) % DAILY_TARGETS.length;
  return DAILY_TARGETS[i];
}
