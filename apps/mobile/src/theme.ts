/*
 * Design tokens — mirrors docs/design/designsystem.md. Source of truth for
 * journey-shell screens. Pigment colors live in @afa/paint-data; these
 * tokens are chrome only.
 */

export const colors = {
  ink: '#1A1A18',
  inkSoft: '#4B4842',
  inkQuiet: '#8A8479',
  paper: '#F1ECE0',
  paperWarm: '#E5DECF',
  accent: '#1E2D8F',
  accentDeep: '#13205F',
  warm: '#E5311D',
  line: '#D4CDB8',
  lineSoft: '#E2DBC8',
} as const;

export const space = {
  s1: 4,
  s2: 8,
  s3: 12,
  s4: 20,
  s5: 32,
  s6: 48,
} as const;

export const type = {
  displayL: 32,
  displayM: 24,
  displayS: 20,
  bodyL: 17,
  bodyM: 15,
  bodyS: 13,
  caption: 11,
  num: 14,
  numL: 22,
} as const;

export const radius = {
  swatchCard: 4,
  card: 12,
  pill: 999,
} as const;
