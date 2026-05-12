import { useEffect, useRef, useState } from 'react';
import { lightenHex, darkenHex, mulberry32 } from './colors';

const CANVAS_BG = '#FCFBF7';
const FIBER_RGB = '140,115,75';

const WOOD_HANDLE = '#8E6B3D';
const WOOD_HANDLE_DARK = '#6B4F2C';
const METAL_FERRULE = '#7A7A7A';
const METAL_FERRULE_DARK = '#4F4F4F';
const BRISTLES_LIGHT = '#F2E3C2';
const BRISTLES_DARK = '#C9AE7E';

// ---- low-level paint helpers (used by hooks below) ----

function paintTexturedSurface(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  seed: number,
): void {
  ctx.fillStyle = CANVAS_BG;
  ctx.fillRect(0, 0, width, height);

  const rng = mulberry32(seed * 4096 + width * 31 + height);
  const count = Math.floor((width * height) / 450);
  ctx.lineWidth = 0.6;
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const x = rng() * width;
    const y = rng() * height;
    const len = 2 + rng() * 4;
    const horizontal = rng() < 0.5;
    const jitter = (rng() - 0.5) * 0.45;
    const angle = horizontal ? jitter : Math.PI / 2 + jitter;
    const alpha = (0.06 + rng() * 0.08).toFixed(2);
    ctx.strokeStyle = `rgba(${FIBER_RGB},${alpha})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }
}

function paintPaintBlob(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  hex: string,
): void {
  const light = lightenHex(hex, 0.42);
  const dark = darkenHex(hex, 0.32);

  ctx.fillStyle = 'rgba(70,46,20,0.30)';
  ctx.beginPath();
  ctx.arc(cx + 1, cy + radius * 0.18, radius * 0.94, 0, Math.PI * 2);
  ctx.fill();

  const grad = ctx.createRadialGradient(
    cx - radius * 0.3,
    cy - radius * 0.35,
    0,
    cx - radius * 0.3,
    cy - radius * 0.35,
    radius * 1.8,
  );
  grad.addColorStop(0, light);
  grad.addColorStop(0.5, hex);
  grad.addColorStop(1, dark);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.arc(cx - radius * 0.32, cy - radius * 0.38, radius * 0.22, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.arc(cx - radius * 0.4, cy - radius * 0.44, radius * 0.075, 0, Math.PI * 2);
  ctx.fill();
}

// ---- PNG tint port of PAINT_TINT_SKSL from apps/mobile ----

/**
 * Port of the SkSL `PAINT_TINT_SKSL` shader from apps/mobile/App.tsx.
 *
 * The mobile shader takes the brush-stroke PNG, chroma-keys the white
 * background to transparent, and modulates the target color's brightness
 * by the image luminance so the bristle highlights/shadows baked into
 * the PNG come through as bright/dark variants of the target hue.
 *
 * Canvas2D ImageData uses non-premultiplied alpha, so we output the
 * unmultiplied RGB and the computed alpha — same visual result as the
 * shader's premultiplied output.
 *
 * Identical math to the shader; not a re-interpretation. If you change
 * one, change the other.
 */
function tintBrushPng(
  src: HTMLImageElement,
  hex: string,
  outWidth: number,
  outHeight: number,
): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = outWidth;
  off.height = outHeight;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  ctx.drawImage(src, 0, 0, outWidth, outHeight);
  const imageData = ctx.getImageData(0, 0, outWidth, outHeight);
  const data = imageData.data;

  const n = parseInt(hex.slice(1), 16);
  const tr = ((n >> 16) & 0xff) / 255;
  const tg = ((n >> 8) & 0xff) / 255;
  const tb = (n & 0xff) / 255;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] / 255;
    const g = data[i + 1] / 255;
    const b = data[i + 2] / 255;
    const a = data[i + 3] / 255;
    const lum = r * 0.299 + g * 0.587 + b * 0.114;

    // smoothstep(0.93, 0.99, lum) — same threshold as the SkSL shader.
    const t = Math.min(1, Math.max(0, (lum - 0.93) / 0.06));
    const sm = t * t * (3 - 2 * t);
    const keyed = 1 - sm;
    const outA = keyed * a;

    // Brightness from image luminance — same 0.45..1.0 range as the shader.
    const brightness = Math.max(0.45, Math.min(1.0, 0.45 + (lum / 0.92) * 0.55));

    data[i] = Math.round(tr * brightness * 255);
    data[i + 1] = Math.round(tg * brightness * 255);
    data[i + 2] = Math.round(tb * brightness * 255);
    data[i + 3] = Math.round(outA * 255);
  }
  ctx.putImageData(imageData, 0, 0);
  return off;
}

// ---- image loader hook ----

function useImage(src: string): HTMLImageElement | null {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    let cancelled = false;
    const im = new Image();
    im.onload = () => {
      if (!cancelled) setImg(im);
    };
    im.src = src;
    return () => {
      cancelled = true;
    };
  }, [src]);
  return img;
}

// ---- exported components ----

interface TexturedSurfaceProps {
  width: number;
  height: number;
  seed?: number;
  borderRadius?: number;
}

export function TexturedSurface({
  width,
  height,
  seed = 42,
  borderRadius = 0,
}: TexturedSurfaceProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    paintTexturedSurface(ctx, width, height, seed);
  }, [width, height, seed]);

  return <canvas ref={ref} style={{ width, height, display: 'block', borderRadius }} />;
}

interface PaintBlobProps {
  hex: string;
  radius: number;
}

export function PaintBlob({ hex, radius }: PaintBlobProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const size = (radius + 6) * 2;
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size, size);
    paintPaintBlob(ctx, size / 2, size / 2, radius, hex);
  }, [hex, radius, size]);

  return <canvas ref={ref} style={{ width: size, height: size, display: 'block' }} />;
}

interface BrushStrokePairProps {
  width: number;
  height: number;
  targetHex: string;
  swatchHex: string | null;
}

export function BrushStrokePair({ width, height, targetHex, swatchHex }: BrushStrokePairProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const brushImg = useImage('/brushstroke-transparent2.png');
  const knifeImg = useImage('/PaletteKnife.png');

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    paintTexturedSurface(ctx, width, height, 17);

    // Brush PNG native aspect ~3.48:1. We render at ~46% of card width,
    // matching the mobile rendering's ~48.5%.
    const strokeAspect = brushImg ? brushImg.width / brushImg.height : 3.48;
    const strokeW = width * 0.46;
    const strokeH = strokeW / strokeAspect;
    const strokeY = (height - strokeH) / 2;

    if (brushImg) {
      const tinted = tintBrushPng(brushImg, targetHex, strokeW, strokeH);
      ctx.drawImage(tinted, width * 0.0, strokeY);
    }

    if (swatchHex && knifeImg) {
      const knifeAspect = knifeImg.width / knifeImg.height;
      const knifeW = width * 0.46;
      const knifeH = knifeW / knifeAspect;
      const knifeY = (height - knifeH) / 2;
      const tinted = tintBrushPng(knifeImg, swatchHex, knifeW, knifeH);
      ctx.drawImage(tinted, width * 0.52, knifeY);
    }
  }, [width, height, targetHex, swatchHex, brushImg, knifeImg]);

  return <canvas ref={ref} style={{ width, height, display: 'block' }} />;
}

// ---- procedural brush + palette knife tool icons (port of apps/mobile) ----

const TOOL_W = 200;
const TOOL_H = 34;

function paintBrushTool(ctx: CanvasRenderingContext2D): void {
  // Shadow under the handle (slightly offset, fading).
  ctx.fillStyle = 'rgba(70,46,20,0.20)';
  ctx.beginPath();
  ctx.moveTo(8, 25);
  ctx.quadraticCurveTo(18, 23, 50, 23);
  ctx.lineTo(188, 26);
  ctx.quadraticCurveTo(188, 31, 168, 32);
  ctx.lineTo(50, 32);
  ctx.quadraticCurveTo(18, 31, 8, 25);
  ctx.closePath();
  ctx.fill();

  // Bristles — golden ellipsoid shape.
  ctx.beginPath();
  ctx.moveTo(4, 17);
  ctx.quadraticCurveTo(10, 8, 40, 6);
  ctx.lineTo(50, 12);
  ctx.lineTo(50, 22);
  ctx.lineTo(40, 28);
  ctx.quadraticCurveTo(10, 26, 4, 17);
  ctx.closePath();
  const bristleGrad = ctx.createRadialGradient(22, 13, 0, 22, 13, 36);
  bristleGrad.addColorStop(0, BRISTLES_LIGHT);
  bristleGrad.addColorStop(1, BRISTLES_DARK);
  ctx.fillStyle = bristleGrad;
  ctx.fill();

  // Bristle hint lines.
  ctx.strokeStyle = 'rgba(120,90,50,0.30)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(10, 13);
  ctx.quadraticCurveTo(26, 11, 42, 12);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(10, 21);
  ctx.quadraticCurveTo(26, 23, 42, 22);
  ctx.stroke();

  // Metal ferrule.
  roundedRect(ctx, 50, 7, 20, 20, 3, METAL_FERRULE);
  // ferrule shadow inset hint
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(50, 26, 20, 1);
  // highlight band
  roundedRect(ctx, 52, 9, 16, 4, 1.5, 'rgba(255,255,255,0.35)');

  // Wooden handle.
  const handleGrad = ctx.createRadialGradient(110, 12, 0, 110, 12, 90);
  handleGrad.addColorStop(0, lightenHex(WOOD_HANDLE, 0.25));
  handleGrad.addColorStop(0.5, WOOD_HANDLE);
  handleGrad.addColorStop(1, WOOD_HANDLE_DARK);
  roundedRect(ctx, 68, 10, 128, 14, 6, handleGrad);
  roundedRect(ctx, 74, 12, 114, 1.6, 0.8, 'rgba(255,255,255,0.32)');
}

function paintKnifeTool(ctx: CanvasRenderingContext2D): void {
  // Shadow under the blade.
  ctx.fillStyle = 'rgba(70,46,20,0.20)';
  ctx.beginPath();
  ctx.moveTo(8, 24);
  ctx.lineTo(100, 24);
  ctx.lineTo(188, 26);
  ctx.lineTo(188, 31);
  ctx.lineTo(100, 31);
  ctx.lineTo(8, 29);
  ctx.closePath();
  ctx.fill();

  // Blade.
  ctx.beginPath();
  ctx.moveTo(4, 17);
  ctx.quadraticCurveTo(10, 11, 22, 9);
  ctx.lineTo(100, 13);
  ctx.quadraticCurveTo(104, 17, 100, 21);
  ctx.lineTo(22, 25);
  ctx.quadraticCurveTo(10, 23, 4, 17);
  ctx.closePath();
  const bladeGrad = ctx.createRadialGradient(24, 13, 0, 24, 13, 70);
  bladeGrad.addColorStop(0, lightenHex(METAL_FERRULE, 0.35));
  bladeGrad.addColorStop(0.5, METAL_FERRULE);
  bladeGrad.addColorStop(1, METAL_FERRULE_DARK);
  ctx.fillStyle = bladeGrad;
  ctx.fill();

  // Blade highlight.
  ctx.strokeStyle = 'rgba(255,255,255,0.50)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(14, 15);
  ctx.quadraticCurveTo(50, 13, 92, 15);
  ctx.stroke();

  // Ferrule.
  roundedRect(ctx, 100, 11, 8, 12, 2, METAL_FERRULE_DARK);

  // Handle.
  const handleGrad = ctx.createRadialGradient(140, 12, 0, 140, 12, 70);
  handleGrad.addColorStop(0, lightenHex(WOOD_HANDLE, 0.25));
  handleGrad.addColorStop(0.5, WOOD_HANDLE);
  handleGrad.addColorStop(1, WOOD_HANDLE_DARK);
  roundedRect(ctx, 106, 9, 90, 16, 7, handleGrad);
  roundedRect(ctx, 114, 11, 76, 1.6, 0.8, 'rgba(255,255,255,0.32)');
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function BrushTool() {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = TOOL_W * dpr;
    canvas.height = TOOL_H * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, TOOL_W, TOOL_H);
    paintBrushTool(ctx);
  }, []);
  return <canvas ref={ref} style={{ width: TOOL_W, height: TOOL_H, display: 'block' }} />;
}

interface KnifeToolProps {
  enabled: boolean;
}

export function KnifeTool({ enabled }: KnifeToolProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = TOOL_W * dpr;
    canvas.height = TOOL_H * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, TOOL_W, TOOL_H);
    ctx.globalAlpha = enabled ? 1 : 0.45;
    paintKnifeTool(ctx);
    ctx.globalAlpha = 1;
  }, [enabled]);
  return <canvas ref={ref} style={{ width: TOOL_W, height: TOOL_H, display: 'block' }} />;
}
