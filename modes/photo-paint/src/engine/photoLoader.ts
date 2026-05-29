/*
 * Photo loader — native bundle variant (iOS + Android via Metro).
 *
 * Uses expo-image-picker for the OS library picker, expo-image-manipulator
 * to downsample, jpeg-js to decode bytes → raw RGBA, and @afa/color-engine
 * to convert to Lab. Same contract as photoLoader.web.ts so consumers don't
 * branch on platform.
 *
 * Web has its own file (photoLoader.web.ts) because importing
 * expo-image-picker on web triggers expo-modules-core's PermissionsHook
 * init and breaks the web bundle with "createPermissionHook is not a
 * function." See ADR-style note in photoLoader.web.ts.
 */

import { hexToLab, type Lab } from '@afa/color-engine';
import { Asset } from 'expo-asset';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import jpegJs from 'jpeg-js';
import { type ImageSourcePropType } from 'react-native';

/** Pixels to sample for k-means clustering. */
const CLUSTER_SIZE = 64;

export interface LoadedPhoto {
  readonly id: string;
  readonly title: string;
  readonly pixels: readonly Lab[];
  readonly width: number;
  readonly height: number;
  readonly previewHex: readonly string[];
  readonly displayUri: string;
}

export async function pickPhotoFromLibrary(): Promise<LoadedPhoto | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return null;
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.9,
  });
  if (result.canceled || result.assets.length === 0) return null;
  const picked = result.assets[0];
  return sampleNativeImage(picked.uri, picked.fileName ?? 'photo', 'user-' + Date.now());
}

export async function loadStockPhoto(
  asset: ImageSourcePropType,
  title: string,
  id: string,
): Promise<LoadedPhoto | null> {
  if (typeof asset !== 'number') return null;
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
    const data = decoded.data;
    const w = decoded.width;
    const h = decoded.height;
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
      displayUri: uri,
    };
  } catch {
    return null;
  }
}

function base64ToUint8Array(b64: string): Uint8Array {
  const raw = b64.startsWith('data:') ? b64.slice(b64.indexOf(',') + 1) : b64;
  if (typeof atob === 'function') {
    const bin = atob(raw);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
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
