/*
 * Procedurally-generated sample photos for the photo-paint prototype.
 * Real photo input (expo-image-picker → downsample → Lab pixels) is a
 * later phase. For the prototype we ship a small library of sample
 * scenes so the user can click through the flow without taking a photo.
 *
 * Each scene is a 32x32 pixel array — small enough that k-means runs
 * instantly on every device, large enough to produce meaningful clusters.
 */

import { hexToLab } from '@afa/color-engine';
import type { Lab } from '@afa/color-engine';

/**
 * Common shape for a photo that photo-paint can process. Used by:
 *   - SAMPLE_PHOTOS: procedurally-generated stock scenes for quick demos.
 *   - LoadedPhoto: a user-uploaded image, sampled via canvas.
 *
 * `displayDataUrl` is optional — sample photos don't carry one, they render
 * from the previewHex grid. User uploads carry a higher-resolution JPEG
 * data URI for the reference rendering inside the deck.
 */
export interface SourcePhoto {
  readonly id: string;
  readonly title: string;
  /** Pixel grid in row-major order. Lab triples. */
  readonly pixels: readonly Lab[];
  readonly width: number;
  readonly height: number;
  /** Hex-RGB rendering of the source pixels — for thumbnail / fallback. */
  readonly previewHex: readonly string[];
  /**
   * Optional URI for high-fidelity reference rendering. On web this is
   * a data: URI from the canvas; on native it's the local file URI
   * from expo-image-picker / expo-asset.
   */
  readonly displayUri?: string;
}

/** Back-compat alias for the procedural samples. New code uses SourcePhoto. */
export type SamplePhoto = SourcePhoto;

const SIZE = 32;

/**
 * Build a sample photo from a callback that returns a hex color for each
 * (x, y) coordinate. Converts to Lab on the way out.
 */
function buildSample(
  id: string,
  title: string,
  paint: (x: number, y: number) => string,
): SourcePhoto {
  const previewHex: string[] = [];
  const pixels: Lab[] = [];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const hex = paint(x, y);
      previewHex.push(hex);
      pixels.push(hexToLab(hex));
    }
  }
  return { id, title, pixels, width: SIZE, height: SIZE, previewHex };
}

function hexInterp(a: string, b: string, t: number): string {
  const ar = parseInt(a.slice(1, 3), 16);
  const ag = parseInt(a.slice(3, 5), 16);
  const ab = parseInt(a.slice(5, 7), 16);
  const br = parseInt(b.slice(1, 3), 16);
  const bg = parseInt(b.slice(3, 5), 16);
  const bb = parseInt(b.slice(5, 7), 16);
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bch = Math.round(ab + (bb - ab) * t);
  return '#' + [r, g, bch].map((v) => v.toString(16).padStart(2, '0')).join('');
}

// ─── Sample scenes ──────────────────────────────────────────────────────────

/** A landscape: sky gradient (top), green hills (middle), brown ground (bottom). */
const sunsetLandscape = buildSample('sunset-landscape', 'Sunset landscape', (x, y) => {
  const t = y / (SIZE - 1);
  if (t < 0.45) {
    // Sky: peach → warm blue gradient.
    const skyT = t / 0.45;
    return hexInterp('#FAD6A5', '#5B7BAE', skyT);
  }
  if (t < 0.7) {
    // Hills: olive → moss
    const hillT = (t - 0.45) / 0.25;
    return hexInterp('#7BA05B', '#556B2F', hillT);
  }
  // Foreground: brown → dark brown
  const groundT = (t - 0.7) / 0.3;
  // Tiny x-variation so it doesn't k-means into a single stripe.
  const wobble = (x % 8) / 32;
  const baseT = Math.min(1, groundT + wobble);
  return hexInterp('#8B6B4F', '#3D2B1F', baseT);
});

/** A still life: red apple on a blue plate on a white tablecloth. */
const stillLife = buildSample('still-life', 'Apple on blue plate', (x, y) => {
  const cx = SIZE / 2;
  const cy = SIZE / 2 + 2;
  const dx = x - cx;
  const dy = y - cy;
  const r = Math.sqrt(dx * dx + dy * dy);
  // Apple: red circle, smaller, slightly above center
  const appleR = 6;
  const appleCx = cx;
  const appleCy = cy - 2;
  const appleDist = Math.sqrt((x - appleCx) ** 2 + (y - appleCy) ** 2);
  if (appleDist < appleR) {
    // shaded apple — lighter on upper-left
    const shade = (appleDist + (x - appleCx) * 0.5 + (y - appleCy) * 0.5) / appleR;
    return hexInterp('#E0411F', '#7E2A1F', Math.max(0, Math.min(1, shade)));
  }
  // Plate: blue ring/circle, larger
  if (r < 11) {
    return hexInterp('#5A6BAB', '#2C3A86', r / 11);
  }
  // Background: warm cream / tablecloth
  return '#F1E9D2';
});

/** A portrait-like palette: skin tones, dark hair, soft pink lips, white background. */
const portrait = buildSample('portrait', 'Soft portrait', (x, y) => {
  const cx = SIZE / 2;
  const cy = SIZE / 2;
  const dx = x - cx;
  const dy = y - cy;
  const r = Math.sqrt(dx * dx + dy * dy);
  // Hair (top crescent)
  if (y < cy - 4 && r < 13) {
    return hexInterp('#3D2B1F', '#5E3D1F', y / cy);
  }
  // Face oval
  if (r < 10) {
    const skinT = (r + (y - cy) * 0.5) / 12;
    return hexInterp('#F4C9A5', '#C49776', Math.max(0, Math.min(1, skinT)));
  }
  // Lips spot
  if (Math.abs(x - cx) < 3 && Math.abs(y - (cy + 4)) < 1) {
    return '#C73671';
  }
  // Background: soft pink
  return '#F5E6E6';
});

/** A graphic abstract: bold complementary blocks (mostly to test bold-chroma classification). */
const blocks = buildSample('blocks', 'Color blocks', (x, y) => {
  if (x < SIZE / 2 && y < SIZE / 2) return '#C9302C'; // red
  if (x >= SIZE / 2 && y < SIZE / 2) return '#F8C95A'; // yellow
  if (x < SIZE / 2 && y >= SIZE / 2) return '#2563EB'; // blue
  return '#0F7D8C'; // teal
});

export const SAMPLE_PHOTOS: readonly SourcePhoto[] = [sunsetLandscape, stillLife, portrait, blocks];
