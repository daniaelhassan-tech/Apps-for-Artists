/*
 * K-means clustering in CIE Lab space — the core of photo-paint's color
 * extraction step. Takes a list of pixels (already converted to Lab) and
 * returns N centroids plus a label array assigning each pixel to its
 * nearest centroid. Deterministic given a seed.
 *
 * For photo-paint v1 we run k-means at k ∈ {4, 6, 8, 10, 12} and pick the
 * elbow by within-cluster sum-of-squares — the user gets a palette sized
 * to the photo's actual diversity, not a fixed count.
 *
 * Pure module — no I/O, no allocations beyond the cluster bookkeeping.
 */

import type { Lab } from '@afa/color-engine';

const MAX_ITERATIONS = 30;
/** Stop when no centroid moves more than this (in Lab units). */
const CONVERGENCE_THRESHOLD = 0.5;

export interface ClusterResult {
  /** Cluster centroids in Lab, in order. */
  readonly centroids: readonly Lab[];
  /** Cluster index assigned to each input pixel (same length as input). */
  readonly labels: Uint8Array;
  /** Within-cluster sum-of-squares — used by elbow selection. */
  readonly wcss: number;
  /** Number of iterations actually performed. */
  readonly iterations: number;
}

/**
 * Mulberry32 PRNG. Same algorithm as @afa/color-engine's `makeRng`. Keeps
 * this module dependency-light and lets tests pin behavior with a seed.
 */
function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function labDistanceSq(a: Lab, b: Lab): number {
  const dl = a.L - b.L;
  const da = a.a - b.a;
  const db = a.b - b.b;
  return dl * dl + da * da + db * db;
}

/**
 * K-means++ seeding — pick initial centroids spread across the data so
 * convergence is faster and more stable than purely random seeding.
 *
 * Algorithm:
 *   1. Pick the first centroid uniformly at random from the pixels.
 *   2. For each subsequent centroid: pick a pixel with probability
 *      proportional to its squared distance from the nearest existing
 *      centroid. Pixels far from all current centroids are heavily favored.
 */
function kmeansPlusPlusInit(pixels: readonly Lab[], k: number, rng: () => number): Lab[] {
  const centroids: Lab[] = [];
  // First centroid: uniform pick.
  centroids.push(pixels[Math.floor(rng() * pixels.length)]);

  while (centroids.length < k) {
    // Distance from each pixel to its nearest existing centroid.
    const distances = new Float64Array(pixels.length);
    let total = 0;
    for (let i = 0; i < pixels.length; i++) {
      let minD = Infinity;
      for (const c of centroids) {
        const d = labDistanceSq(pixels[i], c);
        if (d < minD) minD = d;
      }
      distances[i] = minD;
      total += minD;
    }
    if (total === 0) break; // pixels collapsed; degenerate
    // Weighted random pick.
    let target = rng() * total;
    let pickIdx = 0;
    for (let i = 0; i < pixels.length; i++) {
      target -= distances[i];
      if (target <= 0) {
        pickIdx = i;
        break;
      }
    }
    centroids.push(pixels[pickIdx]);
  }
  return centroids;
}

/**
 * Run k-means with k clusters on `pixels`. Returns centroids, per-pixel
 * labels, and within-cluster sum-of-squares.
 */
export function kmeans(pixels: readonly Lab[], k: number, seed = 1): ClusterResult {
  if (pixels.length < k) {
    throw new Error(`kmeans: need at least k=${k} pixels, got ${pixels.length}`);
  }
  const rng = makeRng(seed);
  let centroids = kmeansPlusPlusInit(pixels, k, rng);
  const labels = new Uint8Array(pixels.length);
  let iterations = 0;

  for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
    iterations = iter + 1;

    // Assignment step: each pixel to nearest centroid.
    for (let i = 0; i < pixels.length; i++) {
      let bestK = 0;
      let bestD = Infinity;
      for (let c = 0; c < centroids.length; c++) {
        const d = labDistanceSq(pixels[i], centroids[c]);
        if (d < bestD) {
          bestD = d;
          bestK = c;
        }
      }
      labels[i] = bestK;
    }

    // Update step: recompute centroids as mean of assigned pixels.
    const sumL = new Float64Array(k);
    const sumA = new Float64Array(k);
    const sumB = new Float64Array(k);
    const counts = new Uint32Array(k);
    for (let i = 0; i < pixels.length; i++) {
      const ci = labels[i];
      sumL[ci] += pixels[i].L;
      sumA[ci] += pixels[i].a;
      sumB[ci] += pixels[i].b;
      counts[ci]++;
    }
    const next: Lab[] = [];
    let maxShift = 0;
    for (let c = 0; c < k; c++) {
      if (counts[c] === 0) {
        // Empty cluster — keep the previous centroid (degenerate but stable).
        next.push(centroids[c]);
        continue;
      }
      const newCentroid: Lab = {
        L: sumL[c] / counts[c],
        a: sumA[c] / counts[c],
        b: sumB[c] / counts[c],
      };
      const shift = Math.sqrt(labDistanceSq(newCentroid, centroids[c]));
      if (shift > maxShift) maxShift = shift;
      next.push(newCentroid);
    }
    centroids = next;
    if (maxShift < CONVERGENCE_THRESHOLD) break;
  }

  // Compute final WCSS for elbow selection.
  let wcss = 0;
  for (let i = 0; i < pixels.length; i++) {
    wcss += labDistanceSq(pixels[i], centroids[labels[i]]);
  }

  return { centroids, labels, wcss, iterations };
}

/**
 * Run k-means at multiple k values and pick the elbow — the k where the
 * marginal WCSS improvement collapses. Uses the classic "kneedle" heuristic:
 * the k whose normalized (wcss vs. k) curve has the maximum perpendicular
 * distance from the line connecting first and last candidates.
 *
 * Returns the chosen ClusterResult plus the k that was picked.
 */
export interface ElbowResult extends ClusterResult {
  readonly k: number;
  /** WCSS at each candidate k, in order. */
  readonly candidateWcss: readonly number[];
}

export function clusterImageElbow(
  pixels: readonly Lab[],
  candidates: readonly number[] = [4, 6, 8, 10, 12],
  seed = 1,
): ElbowResult {
  if (candidates.length === 0) {
    throw new Error('clusterImageElbow: candidates must be non-empty');
  }
  const results = candidates.map((k) => kmeans(pixels, k, seed));
  const wcssValues = results.map((r) => r.wcss);

  // Normalize candidate k and wcss to [0, 1] for the perpendicular-distance test.
  const kMin = candidates[0];
  const kMax = candidates[candidates.length - 1];
  const wMin = Math.min(...wcssValues);
  const wMax = Math.max(...wcssValues);
  const kRange = kMax - kMin || 1;
  const wRange = wMax - wMin || 1;
  const normK = candidates.map((k) => (k - kMin) / kRange);
  const normW = wcssValues.map((w) => (w - wMin) / wRange);

  // Line from first to last in normalized space, find max perpendicular distance.
  const x1 = normK[0];
  const y1 = normW[0];
  const x2 = normK[normK.length - 1];
  const y2 = normW[normW.length - 1];
  // Line in form ax + by + c = 0
  const a = y2 - y1;
  const b = -(x2 - x1);
  const c = x2 * y1 - x1 * y2;
  const denom = Math.sqrt(a * a + b * b) || 1;

  let bestIdx = 0;
  let bestDist = -Infinity;
  for (let i = 0; i < candidates.length; i++) {
    const dist = Math.abs(a * normK[i] + b * normW[i] + c) / denom;
    if (dist > bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }

  return {
    ...results[bestIdx],
    k: candidates[bestIdx],
    candidateWcss: wcssValues,
  };
}
