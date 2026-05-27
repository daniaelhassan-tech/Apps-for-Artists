/*
 * Photo loader — bridges photo input to the photo-paint engine's pixel
 * grid shape. Two platforms, one API:
 *
 *   pickPhotoFromLibrary(): Promise<LoadedPhoto | null>
 *   loadStockPhoto(entry):  Promise<LoadedPhoto | null>
 *
 * Native (iOS / Android): uses expo-image-picker to surface the OS
 * photo library, expo-image-manipulator to downsample, and jpeg-js to
 * decode the JPEG bytes into raw RGBA. The resulting RGB is converted
 * to Lab via @afa/color-engine. Stock photos use expo-asset to resolve
 * the bundled file URI and run through the same downsample-decode path.
 *
 * Web: HTML canvas does all of it. <input type="file"> for the picker,
 * <img> for stock URLs, ctx.drawImage + getImageData for pixels.
 *
 * The Lab pixel grid is sampled at CLUSTER_SIZE (64×64 = 4096 pixels) —
 * plenty of color for k-means, fast on every device.
 */

import { hexToLab, type Lab } from '@afa/color-engine';
import jpegJs from 'jpeg-js';
import { Platform, type ImageSourcePropType } from 'react-native';

// expo-asset, expo-image-picker, expo-image-manipulator are imported lazily
// via `require()` inside the native code paths. Top-level imports broke the
// web bundle — some lib in their init chain throws on first load even
// though Expo claims web shims. Lazy requires sidestep the problem entirely
// since web never hits these paths.

/** Pixels to sample for k-means clustering. */
const CLUSTER_SIZE = 64;
/** Larger canvas for the reference image rendering. */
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
  /**
   * Display rendering of the source photo, square-cropped. Web: a
   * data URI from the canvas. Native: the original asset's URI (the
   * image at native resolution, scaled by the React Native Image
   * component to whatever size the UI requests).
   */
  readonly displayUri: string;
}

// ─── Picker entry points ────────────────────────────────────────────────────

/**
 * Open the OS photo library and return the player's chosen photo,
 * sampled to the engine's pixel grid. Returns null on cancel or denied
 * permission.
 */
export function pickPhotoFromLibrary(): Promise<LoadedPhoto | null> {
  return Platform.OS === 'web' ? pickFromLibraryWeb() : pickFromLibraryNative();
}

/**
 * Load a stock photo (bundled asset) and return the sampled photo.
 * Same pipeline as user uploads — the engine consumes both
 * indistinguishably.
 */
export function loadStockPhoto(
  asset: ImageSourcePropType,
  title: string,
  id: string,
): Promise<LoadedPhoto | null> {
  return Platform.OS === 'web' ? loadStockWeb(asset, title, id) : loadStockNative(asset, title, id);
}

// ─── Web implementation ────────────────────────────────────────────────────

function pickFromLibraryWeb(): Promise<LoadedPhoto | null> {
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

async function loadStockWeb(
  asset: ImageSourcePropType,
  title: string,
  id: string,
): Promise<LoadedPhoto | null> {
  // On web, asset modules become a { uri, width, height } object. The
  // require'd JPEG is served by Metro's dev server / inlined as data URI
  // by the staging build.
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
    // Be permissive about cross-origin so canvas reads work for both
    // file:// + http(s):// thumbnails.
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

  return {
    id,
    title,
    pixels,
    width: CLUSTER_SIZE,
    height: CLUSTER_SIZE,
    previewHex,
    displayUri,
  };
}

function resolveAssetUri(asset: ImageSourcePropType): string | null {
  if (typeof asset === 'number') {
    // Asset module — resolve via expo-asset. Lazy-require so a top-level
    // import doesn't break the bundle on web.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Asset } = require('expo-asset') as typeof import('expo-asset');
    const resolved = Asset.fromModule(asset);
    return resolved.uri ?? resolved.localUri ?? null;
  }
  if (typeof asset === 'string') return asset;
  if (asset != null && typeof asset === 'object' && 'uri' in asset) {
    return (asset as { uri: string }).uri;
  }
  return null;
}

// ─── Native implementation ─────────────────────────────────────────────────

async function pickFromLibraryNative(): Promise<LoadedPhoto | null> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ImagePicker = require('expo-image-picker') as typeof import('expo-image-picker');
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return null;
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.9,
  });
  if (result.canceled || result.assets.length === 0) return null;
  const picked = result.assets[0];
  return sampleNativeImage(picked.uri, picked.fileName ?? 'photo', 'user-' + Date.now());
}

async function loadStockNative(
  asset: ImageSourcePropType,
  title: string,
  id: string,
): Promise<LoadedPhoto | null> {
  if (typeof asset !== 'number') return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Asset } = require('expo-asset') as typeof import('expo-asset');
  const resolved = Asset.fromModule(asset);
  await resolved.downloadAsync();
  const uri = resolved.localUri ?? resolved.uri;
  if (uri == null) return null;
  return sampleNativeImage(uri, title, id);
}

async function sampleNativeImage(
  uri: string,
  title: string,
  id: string,
): Promise<LoadedPhoto | null> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ImageManipulator =
      require('expo-image-manipulator') as typeof import('expo-image-manipulator');
    // Center-crop + downsample to CLUSTER_SIZE × CLUSTER_SIZE JPEG;
    // base64 so we can decode the bytes in-process.
    const small = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: CLUSTER_SIZE, height: CLUSTER_SIZE } }],
      {
        compress: 1,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      },
    );
    if (small.base64 == null) return null;
    const bytes = base64ToUint8Array(small.base64);
    const decoded = jpegJs.decode(bytes, { useTArray: true });
    const data = decoded.data; // RGBA, length = w*h*4
    const w = decoded.width;
    const h = decoded.height;
    // jpeg-js may return a slightly different size if dimensions weren't
    // a clean multiple — accept what it gives us, sample what we can.
    const pixels: Lab[] = [];
    const previewHex: string[] = [];
    for (let i = 0; i < data.length; i += 4) {
      const hex = rgbToHex(data[i], data[i + 1], data[i + 2]);
      previewHex.push(hex);
      pixels.push(hexToLab(hex));
    }

    return {
      id,
      title,
      pixels,
      width: w,
      height: h,
      previewHex,
      // Native: pass the raw URI through. React Native's Image component
      // will load and scale it for display, no data-URI needed.
      displayUri: uri,
    };
  } catch {
    return null;
  }
}

function base64ToUint8Array(b64: string): Uint8Array {
  // Strip data URI prefix if present.
  const raw = b64.startsWith('data:') ? b64.slice(b64.indexOf(',') + 1) : b64;
  if (typeof atob === 'function') {
    const bin = atob(raw);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  // Fallback: react-native's global Buffer (if polyfilled) — not the
  // common path but doesn't hurt.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const G = globalThis as any;
  if (G.Buffer != null) return new Uint8Array(G.Buffer.from(raw, 'base64'));
  throw new Error('no base64 decoder available');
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
