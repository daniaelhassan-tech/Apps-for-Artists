import type { Lab, LinearRGB, RGB, XYZ } from './types';

/** Parse a #RRGGBB hex string into an sRGB color. Throws on invalid input. */
export function hexToRgb(hex: string): RGB {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`Invalid hex color: ${hex}`);
  const n = parseInt(m[1]!, 16);
  return {
    r: (n >> 16) & 0xff,
    g: (n >> 8) & 0xff,
    b: n & 0xff,
  };
}

/** sRGB (0..255) → linear-light RGB (0..1). Standard sRGB transfer function. */
export function srgbToLinear(rgb: RGB): LinearRGB {
  const f = (c8: number): number => {
    const c = c8 / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return { r: f(rgb.r), g: f(rgb.g), b: f(rgb.b) };
}

/** Linear-light RGB (0..1) → sRGB (0..255), clamped. */
export function linearToSrgb(lin: LinearRGB): RGB {
  const f = (c: number): number => {
    const clamped = Math.max(0, Math.min(1, c));
    const enc = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
    return Math.round(enc * 255);
  };
  return { r: f(lin.r), g: f(lin.g), b: f(lin.b) };
}

/** Linear RGB → CIE XYZ (D65). sRGB primaries. */
export function linearToXyz(lin: LinearRGB): XYZ {
  return {
    x: lin.r * 0.4124564 + lin.g * 0.3575761 + lin.b * 0.1804375,
    y: lin.r * 0.2126729 + lin.g * 0.7151522 + lin.b * 0.072175,
    z: lin.r * 0.0193339 + lin.g * 0.119192 + lin.b * 0.9503041,
  };
}

// D65 reference white tristimulus (relative).
const XN = 0.95047;
const YN = 1.0;
const ZN = 1.08883;

// δ from CIE Lab: 6/29
const DELTA = 6 / 29;
const DELTA3 = DELTA * DELTA * DELTA;

function labF(t: number): number {
  return t > DELTA3 ? Math.cbrt(t) : t / (3 * DELTA * DELTA) + 4 / 29;
}

/** CIE XYZ (D65) → CIE Lab (D65). */
export function xyzToLab(xyz: XYZ): Lab {
  const fx = labF(xyz.x / XN);
  const fy = labF(xyz.y / YN);
  const fz = labF(xyz.z / ZN);
  return {
    L: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

/** Convenience: hex → Lab in one call. */
export function hexToLab(hex: string): Lab {
  return xyzToLab(linearToXyz(srgbToLinear(hexToRgb(hex))));
}
