/*
 * Tests for the MMKV-backed persistence layer. Uses the in-memory
 * fallback (no native module available in vitest) so the test cases
 * exercise the envelope handling, schema versioning, and namespace keys.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { __setBackendForTesting, clearState, loadState, saveState } from '../persistence';

interface FakeState {
  value: number;
  label: string;
}

beforeEach(() => {
  // Reset the backend before each test so module-level state from one
  // test doesn't leak into the next. Passing null re-triggers the lazy
  // require → in-memory fallback path.
  __setBackendForTesting(null);
});

afterEach(() => {
  __setBackendForTesting(null);
});

describe('persistence — round-trip', () => {
  it('save → load returns the original state', () => {
    const state: FakeState = { value: 42, label: 'hello' };
    saveState('test-mode', state);
    expect(loadState<FakeState>('test-mode')).toEqual(state);
  });

  it('loadState returns null when nothing is saved', () => {
    expect(loadState<FakeState>('never-saved')).toBeNull();
  });

  it('clearState removes the saved state', () => {
    saveState('test-mode', { value: 1, label: 'a' });
    clearState('test-mode');
    expect(loadState('test-mode')).toBeNull();
  });

  it('different modes have isolated namespaces', () => {
    saveState('mode-a', { value: 1, label: 'a' });
    saveState('mode-b', { value: 2, label: 'b' });
    expect(loadState<FakeState>('mode-a')).toEqual({ value: 1, label: 'a' });
    expect(loadState<FakeState>('mode-b')).toEqual({ value: 2, label: 'b' });
    clearState('mode-a');
    expect(loadState('mode-a')).toBeNull();
    expect(loadState<FakeState>('mode-b')).toEqual({ value: 2, label: 'b' });
  });
});

describe('persistence — schema versioning', () => {
  it('rejects a stored blob with a different schema version', () => {
    // Inject a custom backend with a manually-written older envelope.
    const map = new Map<string, string>();
    map.set('gameshell.mode.legacy', JSON.stringify({ v: 0, data: { value: 99 } }));
    __setBackendForTesting({
      getString: (k) => map.get(k),
      set: (k, v) => {
        map.set(k, v);
      },
      delete: (k) => {
        map.delete(k);
      },
    });
    expect(loadState('legacy')).toBeNull();
  });

  it('rejects a malformed JSON blob', () => {
    const map = new Map<string, string>();
    map.set('gameshell.mode.broken', '{not json');
    __setBackendForTesting({
      getString: (k) => map.get(k),
      set: (k, v) => {
        map.set(k, v);
      },
      delete: (k) => {
        map.delete(k);
      },
    });
    expect(loadState('broken')).toBeNull();
  });

  it('rejects an envelope missing the version field', () => {
    const map = new Map<string, string>();
    map.set('gameshell.mode.naked', JSON.stringify({ data: { value: 1 } }));
    __setBackendForTesting({
      getString: (k) => map.get(k),
      set: (k, v) => {
        map.set(k, v);
      },
      delete: (k) => {
        map.delete(k);
      },
    });
    expect(loadState('naked')).toBeNull();
  });
});

describe('persistence — overwrites', () => {
  it('subsequent saves overwrite the previous value', () => {
    saveState('mode', { value: 1, label: 'first' });
    saveState('mode', { value: 2, label: 'second' });
    expect(loadState<FakeState>('mode')).toEqual({ value: 2, label: 'second' });
  });
});
