/*
 * Tests for the feature-flags module. Uses the in-memory backend so
 * the cases exercise defaults, override merge, schema versioning, and
 * corruption recovery without needing a native MMKV runtime.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { __setBackendForTesting } from '../backend';
import { DEFAULT_FLAGS, getFlags, resetFlagOverrides, setFlagOverride } from '../featureFlags';

beforeEach(() => {
  __setBackendForTesting(null);
});

afterEach(() => {
  __setBackendForTesting(null);
});

describe('featureFlags — defaults', () => {
  it('returns DEFAULT_FLAGS when nothing is stored', () => {
    expect(getFlags()).toEqual(DEFAULT_FLAGS);
  });

  it('photoMatch defaults to true (ships live in the journey port)', () => {
    expect(getFlags().photoMatch).toBe(true);
  });

  it('all other flags default to false', () => {
    const f = getFlags();
    expect(f.valueTuner).toBe(false);
    expect(f.personalizedStudio).toBe(false);
    expect(f.hueLesson).toBe(false);
    expect(f.temperatureLesson).toBe(false);
    expect(f.noBlackMode).toBe(false);
  });

  it('returned object is a fresh copy — mutating does not affect future reads', () => {
    const first = getFlags();
    first.valueTuner = true;
    const second = getFlags();
    expect(second.valueTuner).toBe(false);
  });
});

describe('featureFlags — setFlagOverride', () => {
  it('persists a single override that getFlags returns', () => {
    setFlagOverride('valueTuner', true);
    expect(getFlags().valueTuner).toBe(true);
  });

  it('does not touch other flags when one is overridden', () => {
    setFlagOverride('valueTuner', true);
    const f = getFlags();
    expect(f).toEqual({ ...DEFAULT_FLAGS, valueTuner: true });
  });

  it('can override photoMatch to false (kill-switch path)', () => {
    setFlagOverride('photoMatch', false);
    expect(getFlags().photoMatch).toBe(false);
  });

  it('multiple overrides accumulate', () => {
    setFlagOverride('valueTuner', true);
    setFlagOverride('hueLesson', true);
    const f = getFlags();
    expect(f.valueTuner).toBe(true);
    expect(f.hueLesson).toBe(true);
    expect(f.photoMatch).toBe(true);
    expect(f.temperatureLesson).toBe(false);
  });

  it('re-setting a flag updates the stored value', () => {
    setFlagOverride('valueTuner', true);
    setFlagOverride('valueTuner', false);
    expect(getFlags().valueTuner).toBe(false);
  });
});

describe('featureFlags — resetFlagOverrides', () => {
  it('clears every override; getFlags returns defaults', () => {
    setFlagOverride('valueTuner', true);
    setFlagOverride('hueLesson', true);
    resetFlagOverrides();
    expect(getFlags()).toEqual(DEFAULT_FLAGS);
  });
});

describe('featureFlags — corruption / version recovery', () => {
  it('returns defaults when the stored envelope has a wrong schema version', () => {
    const map = new Map<string, string>();
    map.set(
      'gameshell.featureFlags.overrides',
      JSON.stringify({ v: 99, overrides: { valueTuner: true } }),
    );
    __setBackendForTesting({
      getString: (k) => map.get(k),
      set: (k, v) => {
        map.set(k, v);
      },
      delete: (k) => {
        map.delete(k);
      },
    });
    expect(getFlags()).toEqual(DEFAULT_FLAGS);
  });

  it('returns defaults when the stored blob is malformed JSON', () => {
    const map = new Map<string, string>();
    map.set('gameshell.featureFlags.overrides', '{not json');
    __setBackendForTesting({
      getString: (k) => map.get(k),
      set: (k, v) => {
        map.set(k, v);
      },
      delete: (k) => {
        map.delete(k);
      },
    });
    expect(getFlags()).toEqual(DEFAULT_FLAGS);
  });

  it('ignores unknown override keys (forward-compat from a newer build)', () => {
    const map = new Map<string, string>();
    map.set(
      'gameshell.featureFlags.overrides',
      JSON.stringify({
        v: 1,
        overrides: { valueTuner: true, unknownFlag: true },
      }),
    );
    __setBackendForTesting({
      getString: (k) => map.get(k),
      set: (k, v) => {
        map.set(k, v);
      },
      delete: (k) => {
        map.delete(k);
      },
    });
    const f = getFlags();
    expect(f.valueTuner).toBe(true);
    expect((f as unknown as Record<string, unknown>).unknownFlag).toBeUndefined();
  });

  it('ignores non-boolean override values', () => {
    const map = new Map<string, string>();
    map.set(
      'gameshell.featureFlags.overrides',
      JSON.stringify({
        v: 1,
        overrides: { valueTuner: 'yes', hueLesson: 1 },
      }),
    );
    __setBackendForTesting({
      getString: (k) => map.get(k),
      set: (k, v) => {
        map.set(k, v);
      },
      delete: (k) => {
        map.delete(k);
      },
    });
    expect(getFlags()).toEqual(DEFAULT_FLAGS);
  });
});

describe('featureFlags — storage namespace', () => {
  it('uses a single namespaced key, isolated from mode and player state', () => {
    const map = new Map<string, string>();
    __setBackendForTesting({
      getString: (k) => map.get(k),
      set: (k, v) => {
        map.set(k, v);
      },
      delete: (k) => {
        map.delete(k);
      },
    });
    setFlagOverride('valueTuner', true);
    expect(map.has('gameshell.featureFlags.overrides')).toBe(true);
    const modeKeys = [...map.keys()].filter((k) => k.startsWith('gameshell.mode.'));
    const playerKeys = [...map.keys()].filter((k) => k.startsWith('gameshell.player.'));
    expect(modeKeys).toEqual([]);
    expect(playerKeys).toEqual([]);
  });
});
