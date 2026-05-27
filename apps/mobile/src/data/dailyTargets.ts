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
 * Each target carries an approximate Carder-mix recipe (pigmentId → grams)
 * that shows on the target chip card so the player has a proportional
 * reference for what to aim at. The hex stays the source of truth for
 * scoring; the recipe is a teaching aid.
 *
 * If/when the player swaps to a richer set (Golden, Daniel Smith, Old
 * Masters), these targets are still inside any superset's gamut.
 *
 * The list cycles via `targetForDate(iso)` using a fixed epoch — same date
 * always returns the same target. New entries can be appended; existing
 * entries should not be reordered (a player who cleared "lavender" on day
 * 7 should still see day 7 == lavender forever).
 */

import { todayIso } from '../lib/date';

export interface DailyTargetRecipePart {
  pigmentId: string;
  grams: number;
}

export interface DailyTarget {
  name: string;
  hex: string;
  recipe: ReadonlyArray<DailyTargetRecipePart>;
}

// Pigment ids in the Carder set (paint-data ids).
const W = 'PW6'; // Titanium White
const Y = 'PY175'; // Cadmium Yellow
const R = 'PR112'; // Cadmium Red Light
const U = 'PB15:0'; // Ultramarine (PB15:0 stands in for PB29 until PB29 is added)

export const DAILY_TARGETS: DailyTarget[] = [
  // Carder-mixable, hand-picked. Order is frozen.
  {
    name: 'Ultramarine tint',
    hex: '#9DA9D6',
    recipe: [
      { pigmentId: W, grams: 5 },
      { pigmentId: U, grams: 1 },
    ],
  },
  {
    name: 'Warm cream',
    hex: '#F2E1B7',
    recipe: [
      { pigmentId: W, grams: 6 },
      { pigmentId: Y, grams: 1 },
    ],
  },
  {
    name: 'Salmon pink',
    hex: '#E4A99C',
    recipe: [
      { pigmentId: W, grams: 4 },
      { pigmentId: R, grams: 1 },
    ],
  },
  {
    name: 'Olive',
    hex: '#7B7A4E',
    recipe: [
      { pigmentId: Y, grams: 3 },
      { pigmentId: U, grams: 1 },
    ],
  },
  {
    name: 'Brick',
    hex: '#A04A35',
    recipe: [
      { pigmentId: R, grams: 2 },
      { pigmentId: Y, grams: 1 },
    ],
  },
  {
    name: 'Lavender',
    hex: '#A89AC4',
    recipe: [
      { pigmentId: W, grams: 4 },
      { pigmentId: U, grams: 1 },
      { pigmentId: R, grams: 1 },
    ],
  },
  {
    name: 'Burnt sienna',
    hex: '#9A5A38',
    recipe: [
      { pigmentId: R, grams: 2 },
      { pigmentId: Y, grams: 1 },
      { pigmentId: U, grams: 1 },
    ],
  },
  {
    name: 'Sky',
    hex: '#B8C5DD',
    recipe: [
      { pigmentId: W, grams: 5 },
      { pigmentId: U, grams: 1 },
    ],
  },
  {
    name: 'Mustard',
    hex: '#C7973E',
    recipe: [
      { pigmentId: Y, grams: 2 },
      { pigmentId: R, grams: 1 },
    ],
  },
  {
    name: 'Slate',
    hex: '#5E6478',
    recipe: [
      { pigmentId: U, grams: 1 },
      { pigmentId: R, grams: 1 },
      { pigmentId: Y, grams: 1 },
    ],
  },
  {
    name: 'Peach',
    hex: '#F0C4A0',
    recipe: [
      { pigmentId: W, grams: 3 },
      { pigmentId: R, grams: 1 },
      { pigmentId: Y, grams: 1 },
    ],
  },
  {
    name: 'Periwinkle',
    hex: '#9CA6CF',
    recipe: [
      { pigmentId: W, grams: 4 },
      { pigmentId: U, grams: 1 },
    ],
  },
  {
    name: 'Terracotta',
    hex: '#BE7858',
    recipe: [
      { pigmentId: R, grams: 2 },
      { pigmentId: Y, grams: 1 },
      { pigmentId: W, grams: 1 },
    ],
  },
  {
    name: 'Forest dim',
    hex: '#5F6B45',
    recipe: [
      { pigmentId: Y, grams: 2 },
      { pigmentId: U, grams: 2 },
    ],
  },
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
