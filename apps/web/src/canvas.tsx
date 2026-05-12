import { useEffect, useRef } from 'react';
import { lightenHex, darkenHex, mulberry32 } from './colors';

const CANVAS_BG = '#FCFBF7';
const FIBER_RGB = '140,115,75';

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

  // Drop shadow under the blob.
  ctx.fillStyle = 'rgba(70,46,20,0.30)';
  ctx.beginPath();
  ctx.arc(cx + 1, cy + radius * 0.18, radius * 0.94, 0, Math.PI * 2);
  ctx.fill();

  // Body with off-center radial gradient (light → base → dark).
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

  // Wet-paint highlight.
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.arc(cx - radius * 0.32, cy - radius * 0.38, radius * 0.22, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.arc(cx - radius * 0.4, cy - radius * 0.44, radius * 0.075, 0, Math.PI * 2);
  ctx.fill();
}

function paintBrushStroke(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  hex: string,
  seed: number,
): void {
  // Tapered ellipse body — a single brush sweep, mostly opaque, slight bristle
  // texture along the length. Reads as a heavy-body paint stroke without
  // the cost of SkSL shaders. The mobile app has a fancier rendering; this
  // is the web-appropriate approximation.
  const rng = mulberry32(seed);
  const cx = x + width / 2;
  const cy = y + height / 2;
  const rx = width / 2;
  const ry = height / 2;

  ctx.save();
  // Body shape.
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();

  // Base body.
  const grad = ctx.createLinearGradient(x, cy, x + width, cy);
  grad.addColorStop(0, darkenHex(hex, 0.08));
  grad.addColorStop(0.5, hex);
  grad.addColorStop(1, darkenHex(hex, 0.04));
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, width, height);

  // Bristle streaks along the stroke length.
  const streaks = Math.max(8, Math.floor(width / 12));
  for (let i = 0; i < streaks; i++) {
    const sy = y + rng() * height;
    const sxStart = x + rng() * width * 0.15;
    const sxEnd = x + width - rng() * width * 0.15;
    const alpha = (0.04 + rng() * 0.08).toFixed(2);
    const lighter = rng() < 0.5;
    ctx.strokeStyle = lighter
      ? `rgba(255,255,255,${alpha})`
      : `rgba(0,0,0,${(parseFloat(alpha) * 0.7).toFixed(2)})`;
    ctx.lineWidth = 0.8 + rng() * 0.6;
    ctx.beginPath();
    ctx.moveTo(sxStart, sy);
    ctx.lineTo(sxEnd, sy + (rng() - 0.5) * 2);
    ctx.stroke();
  }

  // Edge pooling — darker rim around the stroke boundary.
  ctx.lineWidth = 2;
  ctx.strokeStyle = `rgba(0,0,0,0.18)`;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx - 1, ry - 1, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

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

  return (
    <canvas
      ref={ref}
      style={{
        width,
        height,
        display: 'block',
        borderRadius,
      }}
    />
  );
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

    // Target stroke (left half).
    const strokeW = width * 0.46;
    const strokeH = height * 0.7;
    const targetX = width * 0.02;
    const targetY = (height - strokeH) / 2;
    paintBrushStroke(ctx, targetX, targetY, strokeW, strokeH, targetHex, 101);

    // Player swatch (right half) — only if committed.
    if (swatchHex) {
      const swatchX = width * 0.52;
      const swatchY = (height - strokeH) / 2;
      paintBrushStroke(ctx, swatchX, swatchY, strokeW, strokeH, swatchHex, 202);
    }
  }, [width, height, targetHex, swatchHex]);

  return <canvas ref={ref} style={{ width, height, display: 'block' }} />;
}
