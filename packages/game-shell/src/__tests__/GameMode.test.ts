import { describe, expect, it } from 'vitest';
import type { GameMode } from '../GameMode';

describe('GameMode contract', () => {
  it('a minimal mode can be constructed that conforms to the type', () => {
    interface FakeState {
      value: number;
    }

    const fakeMode: GameMode<FakeState, number> = {
      id: 'fake',
      manifest: {
        title: 'Fake',
        shortDescription: 'Used only for type-contract tests.',
        iapSku: null,
      },
      initialState: (seed) => ({ value: seed }),
      score: (state) => state.value,
      Component: () => null,
    };

    expect(fakeMode.id).toBe('fake');
    expect(fakeMode.manifest.iapSku).toBeNull();
    expect(fakeMode.initialState(42)).toEqual({ value: 42 });
    expect(fakeMode.score({ value: 5 })).toBe(5);
  });

  it('initialState is deterministic for a given seed', () => {
    interface State {
      v: number;
    }
    const mode: GameMode<State, number> = {
      id: 'det',
      manifest: { title: 'Det', shortDescription: '', iapSku: null },
      initialState: (seed) => ({ v: seed * 2 }),
      score: (state) => state.v,
      Component: () => null,
    };
    expect(mode.initialState(7)).toEqual(mode.initialState(7));
  });
});
