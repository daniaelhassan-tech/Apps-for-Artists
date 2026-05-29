/*
 * Photo loader — web bundle variant.
 *
 * Same contract as photoLoader.ts (native) but uses only browser APIs
 * (<input type="file">, <img>, canvas getImageData) — no expo-image-picker,
 * no expo-image-manipulator. Importing those on web triggers
 * expo-modules-core's PermissionsHook init which blows up the bundle with
 * "createPermissionHook is not a function" before the app can mount. By
 * splitting the file, the web bundler picks this `.web.ts` first and never
 * pulls native modules into the web bundle.
 *
 * The native variant (photoLoader.ts) is the source of truth — keep this
 * file's exported API identical, or photo-paint mode behaves differently
 * across platforms in ways tests don't catch.
 */

import { hexToLab, type Lab } from '@afa/color-engine';
import { Asset } from 'expo-asset';
import { type ImageSourcePropType } from 'react-native';

/** Pixels to sample for k-means clustering. */
const CLUSTER_SIZE = 64;
/** Larger canvas for the reference image rendering. */
const DISPLAY_SIZE = 320;

export interface LoadedPhoto {
  readonly id: string;
  readonly title: string;
  readonly pixels: readonly Lab[];
  readonly width: number;
  readonly height: number;
  readonly previewHex: readonly string[];
  readonly displayUri: string;
}

export function pickPhotoFromLibrary(): Promise<LoadedPhoto | null> {
  const w = typeof window === 'undefined' ? null : window;
  const d = typeof document === 'undefined' ? null : document;
  if (w == null || d == null) return Promise.resolve(null);

  return new Promise((resolve) => {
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
      const url = URL.createObjectURL(file);
      loadImageElement(url)
        .then((img) => {
          const photo = sampleHtmlImage(img, file.name, 'user-' + Date.now());
          URL.revokeObjectURL(url);
          settle(photo);
        })
        .catch(() => {
          URL.revokeObjectURL(url);
          settle(null);
        });
    });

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

export async function loadStockPhoto(
  asset: ImageSourcePropType,
  title: string,
  id: string,
): Promise<LoadedPhoto | null> {
  const src = resolveAssetUri(asset);
  if (src == null) return null;
  try {
    const img = await loadImageElement(src);
    return sampleHtmlImage(img, title, id);
  } catch {
    return null;
  }
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image load failed'));
    img.src = src;
  });
}

function sampleHtmlImage(img: HTMLImageElement, title: string, id: string): LoadedPhoto {
  const srcSide = Math.min(img.naturalWidth, img.naturalHeight);
  const sx = (img.naturalWidth - srcSide) / 2;
  const sy = (img.naturalHeight - srcSide) / 2;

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
    const hex = rgbToHex(imgData.data[i], imgData.data[i + 1], imgData.data[i + 2]);
    previewHex.push(hex);
    pixels.push(hexToLab(hex));
  }

  const displayCanvas = document.createElement('canvas');
  displayCanvas.width = DISPLAY_SIZE;
  displayCanvas.height = DISPLAY_SIZE;
  const displayCtx = displayCanvas.getContext('2d');
  if (displayCtx == null) throw new Error('display canvas 2d context not available');
  displayCtx.drawImage(img, sx, sy, srcSide, srcSide, 0, 0, DISPLAY_SIZE, DISPLAY_SIZE);
  const displayUri = displayCanvas.toDataURL('image/jpeg', 0.85);

  return { id, title, pixels, width: CLUSTER_SIZE, height: CLUSTER_SIZE, previewHex, displayUri };
}

function resolveAssetUri(asset: ImageSourcePropType): string | null {
  if (typeof asset === 'number') {
    const resolved = Asset.fromModule(asset);
    return resolved.uri ?? resolved.localUri ?? null;
  }
  if (typeof asset === 'string') return asset;
  if (asset != null && typeof asset === 'object' && 'uri' in asset) {
    return (asset as { uri: string }).uri;
  }
  return null;
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}
