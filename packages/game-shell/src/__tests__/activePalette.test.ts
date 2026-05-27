/*
 * Tests for the player-state active palette. Uses the in-memory backend
 * fallback (vitest has no native module) so the cases exercise
 * envelope handling, schema versioning, default fallback, and addPigment
 * idempotence.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { STARTER_DOCK_IDS } from '@afa/paint-data';

import { __setBackendForTesting } from '../backend';
import {
  addPigment,
  clearActivePalette,
  getActivePalette,
  setActivePalette,
} from '../activePalette';

beforeEach(() => {
  __setBackendForTesting(null);
});

afterEach(() => {
  __setBackendForTesting(null);
});

describe('activePalette — default fallback', () => {
  it('returns STARTER_DOCK_IDS when nothing is stored', () => {
    expect(getActivePalette()).toEqual([...STARTER_DOCK_IDS]);
  });

  it('returned array is a fresh copy — mutating it does not affect future reads', () => {
    const first = getActivePalette();
    first.push('PB29');
    const second = getActivePalette();
    expect(second).toEqual([...STARTER_DOCK_IDS]);
    expect(second).not.toContain('PB29');
  });
});

describe('activePalette — set / get round-trip', () => {
  it('setActivePalette → getActivePalette returns the same ids in order', () => {
    const ids = ['PB29', 'PBk7', 'PW6'];
    setActivePalette(ids);
    expect(getActivePalette()).toEqual(ids);
  });

  it('preserves order across calls (the stored order is canonical)', () => {
    const ids = ['PW6', 'PB29', 'PG7', 'PR122', 'PY175'];
    setActivePalette(ids);
    expect(getActivePalette()).toEqual(ids);
  });

  it('rejects empty palettes — the dock must never be empty', () => {
    expect(() => setActivePalette([])).toThrow(/non-empty/);
  });
});

describe('activePalette — addPigment', () => {
  it('appends a new pigment to the end of the palette', () => {
    setActivePalette(['PB29', 'PW6']);
    addPigment('PR108');
    expect(getActivePalette()).toEqual(['PB29', 'PW6', 'PR108']);
  });

  it('is idempotent — adding an already-present pigment is a no-op', () => {
    setActivePalette(['PB29', 'PW6', 'PR108']);
    addPigment('PW6');
    expect(getActivePalette()).toEqual(['PB29', 'PW6', 'PR108']);
  });

  it('idempotence is exact — no reorder when re-adding a pigment', () => {
    setActivePalette(['PB29', 'PW6', 'PR108']);
    addPigment('PB29'); // already first
    addPigment('PR108'); // already last
    expect(getActivePalette()).toEqual(['PB29', 'PW6', 'PR108']);
  });

  it('appending to a default palette uses STARTER_DOCK_IDS as the base', () => {
    addPigment('PR108');
    const result = getActivePalette();
    expect(result).toEqual([...STARTER_DOCK_IDS, 'PR108']);
  });

  it('appending a pigment already in STARTER_DOCK_IDS is a no-op even with no prior write', () => {
    const existingId = STARTER_DOCK_IDS[0];
    addPigment(existingId);
    expect(getActivePalette()).toEqual([...STARTER_DOCK_IDS]);
  });
});

describe('activePalette — clear', () => {
  it('clearActivePalette resets to the default', () => {
    setActivePalette(['PB29', 'PW6']);
    clearActivePalette();
    expect(getActivePalette()).toEqual([...STARTER_DOCK_IDS]);
  });
});

describe('activePalette — schema versioning / corruption recovery', () => {
  it('returns STARTER_DOCK_IDS when the stored envelope has a wrong schema version', () => {
    const map = new Map<string, string>();
    map.set('gameshell.player.activePalette', JSON.stringify({ v: 99, ids: ['PB29', 'PW6'] }));
    __setBackendForTesting({
      getString: (k) => map.get(k),
      set: (k, v) => {
        map.set(k, v);
      },
      delete: (k) => {
        map.delete(k);
      },
    });
    expect(getActivePalette()).toEqual([...STARTER_DOCK_IDS]);
  });

  it('returns STARTER_DOCK_IDS when the stored blob is malformed JSON', () => {
    const map = new Map<string, string>();
    map.set('gameshell.player.activePalette', '{not json');
    __setBackendForTesting({
      getString: (k) => map.get(k),
      set: (k, v) => {
        map.set(k, v);
      },
      delete: (k) => {
        map.delete(k);
      },
    });
    expect(getActivePalette()).toEqual([...STARTER_DOCK_IDS]);
  });

  it('returns STARTER_DOCK_IDS when the stored envelope has non-string ids', () => {
    const map = new Map<string, string>();
    map.set('gameshell.player.activePalette', JSON.stringify({ v: 1, ids: ['PB29', 42, null] }));
    __setBackendForTesting({
      getString: (k) => map.get(k),
      set: (k, v) => {
        map.set(k, v);
      },
      delete: (k) => {
        map.delete(k);
      },
    });
    expect(getActivePalette()).toEqual([...STARTER_DOCK_IDS]);
  });
});

describe('activePalette — namespace isolation from mode persistence', () => {
  it('uses a player-scoped key (gameshell.player.*) not a mode-scoped key (gameshell.mode.*)', () => {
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
    setActivePalette(['PB29', 'PW6']);
    expect(map.has('gameshell.player.activePalette')).toBe(true);
    // No mode keys should have been written.
    const modeKeys = [...map.keys()].filter((k) => k.startsWith('gameshell.mode.'));
    expect(modeKeys).toEqual([]);
  });
});
