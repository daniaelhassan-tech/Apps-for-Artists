import { describe, expect, it } from 'vitest';

import {
  accumulate,
  reduceRecipeToParts,
  toDisplayRecipe,
  toMixInput,
  type Weights,
} from '../weights';

function make(entries: Array<[string, number]>): Weights {
  const w: Weights = new Map();
  for (const [id, n] of entries) w.set(id, n);
  return w;
}

describe('weights', () => {
  it('accumulate adds segment length to the existing weight', () => {
    const w: Weights = new Map();
    accumulate(w, 'PR112', 0.1);
    accumulate(w, 'PR112', 0.2);
    accumulate(w, 'PB15:0', 0.05);
    expect(w.get('PR112')).toBeCloseTo(0.3, 8);
    expect(w.get('PB15:0')).toBeCloseTo(0.05, 8);
  });

  it('accumulate ignores zero / negative / NaN segment lengths', () => {
    const w: Weights = new Map();
    accumulate(w, 'PR112', 0);
    accumulate(w, 'PR112', -0.1);
    accumulate(w, 'PR112', NaN);
    expect(w.size).toBe(0);
  });

  it('toMixInput returns empty for empty weights', () => {
    expect(toMixInput(new Map())).toEqual([]);
  });

  it('toMixInput emits one MixInput per pigment with raw grams', () => {
    const inputs = toMixInput(
      make([
        ['PR112', 0.4],
        ['PB15:0', 0.15],
      ]),
    );
    expect(inputs).toHaveLength(2);
    expect(inputs.find((i) => i.pigmentId === 'PR112')?.grams).toBeCloseTo(0.4, 8);
    expect(inputs.find((i) => i.pigmentId === 'PB15:0')?.grams).toBeCloseTo(0.15, 8);
  });

  it('toMixInput keeps below-threshold pigments so the score reflects them', () => {
    // PB15:0 is < 5% of total — still appears in the mix input.
    const inputs = toMixInput(
      make([
        ['PR112', 1.0],
        ['PB15:0', 0.01],
      ]),
    );
    expect(inputs.map((i) => i.pigmentId).sort()).toEqual(['PB15:0', 'PR112']);
  });

  it('toDisplayRecipe returns empty for empty weights', () => {
    expect(toDisplayRecipe(new Map())).toEqual([]);
  });

  it('toDisplayRecipe yields a single 1-part entry for one pigment', () => {
    const recipe = toDisplayRecipe(make([['PR112', 0.42]]));
    expect(recipe).toEqual([{ pigmentId: 'PR112', parts: 1 }]);
  });

  it('toDisplayRecipe reduces 0.10 / 0.30 / 0.60 to 6 / 3 / 1 parts (sorted desc)', () => {
    const recipe = toDisplayRecipe(
      make([
        ['A', 0.1],
        ['B', 0.3],
        ['C', 0.6],
      ]),
    );
    expect(recipe).toEqual([
      { pigmentId: 'C', parts: 6 },
      { pigmentId: 'B', parts: 3 },
      { pigmentId: 'A', parts: 1 },
    ]);
  });

  it('toDisplayRecipe surfaces every pigment the player touched, even tiny dabs', () => {
    // Threshold was deliberately set to 0 (see RECIPE_THRESHOLD in
    // weights.ts) so YOUR MIX honestly reflects every stroke. A 1%
    // contribution still appears in the recipe.
    const recipe = toDisplayRecipe(
      make([
        ['A', 1.0],
        ['B', 0.5],
        ['C', 0.01],
      ]),
    );
    const ids = recipe.map((p) => p.pigmentId);
    expect(ids).toContain('A');
    expect(ids).toContain('B');
    expect(ids).toContain('C');
  });

  it('toDisplayRecipe scales parts down so the sum never exceeds maxParts', () => {
    const recipe = toDisplayRecipe(
      make([
        ['A', 0.07],
        ['B', 0.31],
        ['C', 0.62],
      ]),
      { maxParts: 10 },
    );
    const sum = recipe.reduce((s, p) => s + p.parts, 0);
    expect(sum).toBeLessThanOrEqual(10);
    expect(recipe.every((p) => p.parts >= 1)).toBe(true);
  });

  it('reduceRecipeToParts handles an explicit target recipe the same way', () => {
    const parts = reduceRecipeToParts([
      { pigmentId: 'PR112', grams: 2 },
      { pigmentId: 'PB15:0', grams: 4 },
    ]);
    expect(parts).toEqual([
      { pigmentId: 'PB15:0', parts: 2 },
      { pigmentId: 'PR112', parts: 1 },
    ]);
  });
});
