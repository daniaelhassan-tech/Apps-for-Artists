import type { Lab } from './types';

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

/**
 * CIE ΔE2000 perceptual color difference.
 * Reference: Sharma, Wu, Dalal (2005). The CIEDE2000 Color-Difference Formula.
 *
 * Default parametric weighting factors kL = kC = kH = 1 (graphic-arts use case).
 */
export function deltaE2000(a: Lab, b: Lab): number {
  const L1 = a.L;
  const a1 = a.a;
  const b1 = a.b;
  const L2 = b.L;
  const a2 = b.a;
  const b2 = b.b;

  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cbar = (C1 + C2) / 2;

  const Cbar7 = Math.pow(Cbar, 7);
  const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + Math.pow(25, 7))));

  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;

  const C1p = Math.hypot(a1p, b1);
  const C2p = Math.hypot(a2p, b2);

  const h1p = normHue(Math.atan2(b1, a1p) * DEG);
  const h2p = normHue(Math.atan2(b2, a2p) * DEG);

  const dLp = L2 - L1;
  const dCp = C2p - C1p;

  let dhp = 0;
  if (C1p * C2p !== 0) {
    const diff = h2p - h1p;
    if (Math.abs(diff) <= 180) dhp = diff;
    else if (diff > 180) dhp = diff - 360;
    else dhp = diff + 360;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * RAD);

  const Lbarp = (L1 + L2) / 2;
  const Cbarp = (C1p + C2p) / 2;

  let hbarp = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) <= 180) hbarp = (h1p + h2p) / 2;
    else if (h1p + h2p < 360) hbarp = (h1p + h2p + 360) / 2;
    else hbarp = (h1p + h2p - 360) / 2;
  }

  const T =
    1 -
    0.17 * Math.cos((hbarp - 30) * RAD) +
    0.24 * Math.cos(2 * hbarp * RAD) +
    0.32 * Math.cos((3 * hbarp + 6) * RAD) -
    0.2 * Math.cos((4 * hbarp - 63) * RAD);

  const dTheta = 30 * Math.exp(-Math.pow((hbarp - 275) / 25, 2));

  const Cbarp7 = Math.pow(Cbarp, 7);
  const Rc = 2 * Math.sqrt(Cbarp7 / (Cbarp7 + Math.pow(25, 7)));

  const Sl = 1 + (0.015 * Math.pow(Lbarp - 50, 2)) / Math.sqrt(20 + Math.pow(Lbarp - 50, 2));
  const Sc = 1 + 0.045 * Cbarp;
  const Sh = 1 + 0.015 * Cbarp * T;

  const Rt = -Math.sin(2 * dTheta * RAD) * Rc;

  return Math.sqrt(
    Math.pow(dLp / Sl, 2) +
      Math.pow(dCp / Sc, 2) +
      Math.pow(dHp / Sh, 2) +
      Rt * (dCp / Sc) * (dHp / Sh),
  );
}

function normHue(deg: number): number {
  return deg < 0 ? deg + 360 : deg;
}

/**
 * Map ΔE → 0..100 game score. Exponential decay: forgiving for small errors,
 * harsh for large ones.
 *
 * Decay constant k = 35 (loosened from 25 after early-player feedback that
 * the curve felt too stringent — a visually-close mix at ΔE 5–6 was reading
 * as score ~79, which felt punitive for what was clearly a good attempt).
 * Updated breakpoints:
 *   ΔE=0  → 100        ΔE=2.2 → 94 (zen)
 *   ΔE=3  → 92         ΔE=5.7 → 85 (praise)
 *   ΔE=10 → 75         ΔE=12.5 → 70 (polish)
 *   ΔE=25 → 49         ΔE=24.3 → 50 (direct cutoff)
 */
export function scoreFromDeltaE(deltaE: number): number {
  if (!Number.isFinite(deltaE) || deltaE < 0) {
    throw new Error(`scoreFromDeltaE expected a non-negative finite number, got ${deltaE}`);
  }
  return 100 * Math.exp(-deltaE / 35);
}

/** Convenience: score(target, mixed) returns a 0..100 closeness score. */
export function score(target: Lab, mixed: Lab): number {
  return scoreFromDeltaE(deltaE2000(target, mixed));
}

/**
 * Per-axis painter-vocabulary scores for a target/mix pair, each 0..100.
 *
 *   value       = how close the lightness is        (|ΔL*|)
 *   hue         = how close the color-wheel position is (Δhue°)
 *   temperature = how close the warm/cool reading is (|Δb*|)
 *
 * The intent: replace the opaque single ΔE number with the three
 * dimensions painters actually think in, so the player can see at a
 * glance "I nailed value and hue but my mix is too warm." Tone (chroma)
 * is omitted from the headline — it's covered by the existing feedback
 * hints when relevant.
 *
 * Curves (exponential decay, tuned for painter intuition):
 *
 *   Value       k=12   |ΔL|=2  → 85   |ΔL|=5  → 66   |ΔL|=10 → 43
 *   Hue         k=18   Δhue=5° → 76   Δhue=10°→ 57   Δhue=20°→ 33
 *   Temperature k=10   |Δb|=2  → 82   |Δb|=5  → 61   |Δb|=10 → 37
 *
 * Hue uses CIE Lab hue angle (atan2(b*, a*)). For near-neutral targets
 * (chroma < 3) the hue axis is ill-defined; we report 100 to avoid
 * penalizing a player whose neutral mix happens to land at a different
 * tiny hue angle from a likewise-neutral target.
 */
export interface AxisScores {
  readonly value: number;
  readonly hue: number;
  readonly temperature: number;
}

const NEAR_NEUTRAL_CHROMA = 3;

export function axisScores(target: Lab, mixed: Lab): AxisScores {
  const dL = Math.abs(target.L - mixed.L);
  const value = 100 * Math.exp(-dL / 12);

  const tChroma = Math.hypot(target.a, target.b);
  const mChroma = Math.hypot(mixed.a, mixed.b);
  let hue: number;
  if (tChroma < NEAR_NEUTRAL_CHROMA && mChroma < NEAR_NEUTRAL_CHROMA) {
    hue = 100;
  } else {
    const tHue = (Math.atan2(target.b, target.a) * DEG + 360) % 360;
    const mHue = (Math.atan2(mixed.b, mixed.a) * DEG + 360) % 360;
    let dHue = Math.abs(tHue - mHue);
    if (dHue > 180) dHue = 360 - dHue;
    hue = 100 * Math.exp(-dHue / 18);
  }

  const dB = Math.abs(target.b - mixed.b);
  const temperature = 100 * Math.exp(-dB / 10);

  return { value, hue, temperature };
}
