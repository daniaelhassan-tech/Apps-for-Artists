/*
 * Photo loader — bridges the user's file picker to the photo-paint engine's
 * pixel-grid shape.
 *
 * On web: opens an `<input type="file" accept="image/*">`, which on mobile
 * browsers surfaces the native photo library and on desktop surfaces the
 * file open dialog. The chosen file is drawn into an HTMLCanvasElement at
 * a fixed cluster size, pixels are read out, sRGB → Lab.
 *
 * On native: not implemented in v1. The final mobile build will use
 * `expo-image-picker` here. This module gates on Platform.OS === 'web'
 * and returns null on native — fine for the prototype, which is shipped
 * as a web preview.
 */

import { hexToLab, type Lab } from '@afa/color-engine';
import { Platform } from 'react-native';

/** Pixels to sample for k-means clustering. 64×64 = 4096 pixels — plenty for clustering, fast. */
const CLUSTER_SIZE = 64;
/** Larger canvas for display rendering — drawn at this size, scaled in UI. */
const DISPLAY_SIZE = 320;

export interface LoadedPhoto {
  readonly id: string;
  readonly title: string;
  /** Lab pixels in row-major order, length CLUSTER_SIZE × CLUSTER_SIZE. */
  readonly pixels: readonly Lab[];
  readonly width: number;
  readonly height: number;
  /** Per-pixel hex for thumbnail rendering at cluster resolution. */
  readonly previewHex: readonly string[];
  /** Data-URI of the photo cropped to a square at DISPLAY_SIZE — for the reference image. */
  readonly displayDataUrl: string;
}

/**
 * Open the user's photo picker and return a LoadedPhoto when they choose
 * one, or `null` if they cancel.
 */
export function pickPhotoFromLibrary(): Promise<LoadedPhoto | null> {
  if (Platform.OS !== 'web') {
    // Native uses expo-image-picker; not implemented in this prototype.
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const w = typeof window === 'undefined' ? null : window;
    const d = typeof document === 'undefined' ? null : document;
    if (w == null || d == null) {
      resolve(null);
      return;
    }

    const input = d.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.style.display = 'none';
    d.body.appendChild(input);

    let settled = false;
    const settle = (value: LoadedPhoto | null) => {
      if (settled) return;
      settled = true;
      if (d.body.contains(input)) d.body.removeChild(input);
      resolve(value);
    };

    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (file == null) {
        settle(null);
        return;
      }
      loadFile(file)
        .then((photo) => settle(photo))
        .catch(() => settle(null));
    });

    // Cancel detection (best-effort — browsers don't fire a cancel event
    // reliably). If focus returns to the document without a 'change' event,
    // assume cancel and clean up the hidden input.
    setTimeout(() => {
      const onFocus = () => {
        setTimeout(() => {
          if (!settled) settle(null);
        }, 300);
        w.removeEventListener('focus', onFocus);
      };
      w.addEventListener('focus', onFocus);
    }, 0);

    input.click();
  });
}

async function loadFile(file: File): Promise<LoadedPhoto> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const photo = sampleImage(img, file.name);
    return photo;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Load a stock photo from a remote URL through the same downsample +
 * Lab-sample pipeline as the file picker. Used when the player taps a
 * stock or famous-painting tile.
 *
 * The image must permit anonymous CORS; Unsplash and Wikimedia both do.
 * If a fetch fails (offline / blocked), returns null and the UI surfaces
 * a soft error.
 */
export async function loadPhotoFromUrl(
  url: string,
  title: string,
  id?: string,
): Promise<LoadedPhoto | null> {
  if (Platform.OS !== 'web') return null;
  const w = typeof window === 'undefined' ? null : window;
  const d = typeof document === 'undefined' ? null : document;
  if (w == null || d == null) return null;
  try {
    const img = await loadImageCrossOrigin(url);
    const photo = sampleImage(img, title);
    return id != null ? { ...photo, id } : photo;
  } catch {
    return null;
  }
}

function loadImageCrossOrigin(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image load failed'));
    img.src = src;
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image load failed'));
    img.src = src;
  });
}

function sampleImage(img: HTMLImageElement, title: string): LoadedPhoto {
  const srcSide = Math.min(img.naturalWidth, img.naturalHeight);
  const sx = (img.naturalWidth - srcSide) / 2;
  const sy = (img.naturalHeight - srcSide) / 2;

  // Cluster canvas — used to read pixels for k-means.
  const clusterCanvas = document.createElement('canvas');
  clusterCanvas.width = CLUSTER_SIZE;
  clusterCanvas.height = CLUSTER_SIZE;
  const clusterCtx = clusterCanvas.getContext('2d', { willReadFrequently: true });
  if (clusterCtx == null) throw new Error('canvas 2d context not available');
  clusterCtx.drawImage(img, sx, sy, srcSide, srcSide, 0, 0, CLUSTER_SIZE, CLUSTER_SIZE);
  const imgData = clusterCtx.getImageData(0, 0, CLUSTER_SIZE, CLUSTER_SIZE);

  const pixels: Lab[] = [];
  const previewHex: string[] = [];
  for (let i = 0; i < imgData.data.length; i += 4) {
    const r = imgData.data[i];
    const g = imgData.data[i + 1];
    const b = imgData.data[i + 2];
    const hex =
      '#' +
      [r, g, b]
        .map((v) => v.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase();
    previewHex.push(hex);
    pixels.push(hexToLab(hex));
  }

  // Display canvas — square crop at higher resolution for the reference image.
  const displayCanvas = document.createElement('canvas');
  displayCanvas.width = DISPLAY_SIZE;
  displayCanvas.height = DISPLAY_SIZE;
  const displayCtx = displayCanvas.getContext('2d');
  if (displayCtx == null) throw new Error('display canvas 2d context not available');
  displayCtx.drawImage(img, sx, sy, srcSide, srcSide, 0, 0, DISPLAY_SIZE, DISPLAY_SIZE);
  const displayDataUrl = displayCanvas.toDataURL('image/jpeg', 0.85);

  return {
    id: 'user-' + Date.now(),
    title,
    pixels,
    width: CLUSTER_SIZE,
    height: CLUSTER_SIZE,
    previewHex,
    displayDataUrl,
  };
}
