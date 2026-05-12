import { describe, test, expect } from 'vitest';
import { NAMED_RECIPES, getRecipeByName } from '../namedRecipes';
import { PIGMENTS } from '../pigments';

describe('NAMED_RECIPES', () => {
  const validIds = new Set(PIGMENTS.map((p) => p.id));

  test('every recipe references valid pigment ids', () => {
    for (const r of NAMED_RECIPES) {
      for (const part of r.recipe) {
        expect(validIds.has(part.pigmentId)).toBe(true);
      }
    }
  });

  test('every recipe has at least one part', () => {
    for (const r of NAMED_RECIPES) {
      expect(r.recipe.length).toBeGreaterThan(0);
    }
  });

  test('every part has a positive finite weight', () => {
    for (const r of NAMED_RECIPES) {
      for (const part of r.recipe) {
        expect(part.parts).toBeGreaterThan(0);
        expect(Number.isFinite(part.parts)).toBe(true);
      }
    }
  });

  test('recipe names are unique', () => {
    const names = NAMED_RECIPES.map((r) => r.name);
    expect(new Set(names).size).toBe(names.length);
  });

  test('within a recipe, no pigment id repeats', () => {
    for (const r of NAMED_RECIPES) {
      const ids = r.recipe.map((p) => p.pigmentId);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  test('getRecipeByName returns the recipe for a known name', () => {
    expect(getRecipeByName('Payne’s Grey')?.name).toBe('Payne’s Grey');
  });

  test('getRecipeByName returns undefined for an unknown name', () => {
    expect(getRecipeByName('Not a Real Color')).toBeUndefined();
  });
});
