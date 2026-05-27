/*
 * Curated daily targets. Phase 3 lands a starter list; Phase 5 expands to
 * the full 30+ from the prototype. Days cycle the list once exhausted.
 *
 * Each target names a recognizable color a painter would want to mix on
 * the Carder palette (Ultramarine, Cad Yellow, Cad Red Light, Titanium
 * White, with Carbon Black available for the value lesson).
 */

import { todayIso } from '../lib/date';

export interface DailyTarget {
  name: string;
  hex: string;
}

export const DAILY_TARGETS: DailyTarget[] = [
  { name: 'Ultramarine tint', hex: '#9DA9D6' },
  { name: 'Warm cream', hex: '#F2E1B7' },
  { name: 'Sap green', hex: '#5A6F3A' },
  { name: 'Brick', hex: '#A04A35' },
  { name: 'Storm grey', hex: '#7E8590' },
  { name: 'Burnt sienna', hex: '#7C4A2B' },
  { name: 'Lavender', hex: '#A89AC4' },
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
