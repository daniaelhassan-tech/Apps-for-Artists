/*
 * Tests for the color-match reducer state machine. Focus on:
 *   - The standard placing → mixing → revealed flow
 *   - The new re-mix path: revealed → mixing → revealed (PR 2 Fix #5)
 *   - addDollopStamp accepts revealed phase (the continue-mixing fix)
 *   - mixesCompleted increments only on finalizeMix
 *   - lastZenIndex updates only when a zen-band reveal happens
 */

import { describe, expect, it } from 'vitest';

import {
  addDollopStamp,
  beginMix,
  clearDollops,
  finalizeMix,
  initialColorMatchState,
  tryAgain,
} from '../engine';

const SEED = 42;

describe('reducer — basic placing → mixing → revealed', () => {
  it('initialColorMatchState yields a placing-phase state with 0 mixesCompleted', () => {
    const s = initialColorMatchState(SEED);
    expect(s.phase).toBe('placing');
    expect(s.dollops).toEqual([]);
    expect(s.mixesCompleted).toBe(0);
    expect(s.lastZenIndex).toBeNull();
    expect(s.swatchedHex).toBeNull();
  });

  it('addDollopStamp adds stamps in placing phase', () => {
    const s0 = initialColorMatchState(SEED);
    const s1 = addDollopStamp(s0, 'PW6');
    const s2 = addDollopStamp(s1, 'PW6');
    const s3 = addDollopStamp(s2, 'PB15:0');
    expect(s3.dollops).toHaveLength(2);
    expect(s3.dollops.find((d) => d.pigmentId === 'PW6')?.stamps).toBe(2);
    expect(s3.dollops.find((d) => d.pigmentId === 'PB15:0')?.stamps).toBe(1);
  });

  it('beginMix → finalizeMix transitions placing → mixing → revealed', () => {
    let s = initialColorMatchState(SEED);
    s = addDollopStamp(s, 'PW6');
    s = beginMix(s);
    expect(s.phase).toBe('mixing');
    s = finalizeMix(s);
    expect(s.phase).toBe('revealed');
    expect(s.swatchedHex).not.toBeNull();
    expect(s.swatchedScore).not.toBeNull();
    expect(s.hint).not.toBeNull();
    expect(s.mixesCompleted).toBe(1);
  });

  it('beginMix is a no-op with no dollops', () => {
    const s0 = initialColorMatchState(SEED);
    const s1 = beginMix(s0);
    expect(s1.phase).toBe('placing');
    expect(s1).toBe(s0);
  });
});

// The new re-mix path: after a reveal, the player can continue painting
// and re-press the swirl. This was the bug fix in PR 2 Fix #5.
describe('reducer — re-mix from revealed phase', () => {
  function revealedState() {
    let s = initialColorMatchState(SEED);
    s = addDollopStamp(s, 'PW6');
    s = beginMix(s);
    s = finalizeMix(s);
    return s;
  }

  it('addDollopStamp accepts revealed phase (no-op pre-PR 2; should now add)', () => {
    const revealed = revealedState();
    expect(revealed.phase).toBe('revealed');
    const after = addDollopStamp(revealed, 'PB15:0');
    expect(after.dollops.length).toBe(2);
    expect(after.dollops.find((d) => d.pigmentId === 'PB15:0')?.stamps).toBe(1);
  });

  it('beginMix accepts revealed phase (the re-mix start)', () => {
    const revealed = revealedState();
    const remixing = beginMix(revealed);
    expect(remixing.phase).toBe('mixing');
  });

  it('full re-mix cycle: revealed → mixing → revealed bumps mixesCompleted', () => {
    const r1 = revealedState();
    expect(r1.mixesCompleted).toBe(1);
    let s = addDollopStamp(r1, 'PB15:0');
    s = beginMix(s);
    s = finalizeMix(s);
    expect(s.phase).toBe('revealed');
    expect(s.mixesCompleted).toBe(2);
  });

  it('addDollopStamp is blocked only during the mixing stir animation', () => {
    let s = initialColorMatchState(SEED);
    s = addDollopStamp(s, 'PW6');
    s = beginMix(s);
    expect(s.phase).toBe('mixing');
    const after = addDollopStamp(s, 'PB15:0');
    // No change — mixing phase is the only blocked one.
    expect(after).toBe(s);
  });
});

describe('reducer — reset surfaces', () => {
  it('tryAgain preserves mixesCompleted', () => {
    let s = initialColorMatchState(SEED);
    s = addDollopStamp(s, 'PW6');
    s = beginMix(s);
    s = finalizeMix(s);
    const after = tryAgain(s);
    expect(after.phase).toBe('placing');
    expect(after.dollops).toEqual([]);
    expect(after.mixesCompleted).toBe(1); // preserved
  });

  it('clearDollops can be called from revealed phase (was placing-only before)', () => {
    let s = initialColorMatchState(SEED);
    s = addDollopStamp(s, 'PW6');
    s = beginMix(s);
    s = finalizeMix(s);
    expect(s.phase).toBe('revealed');
    const cleared = clearDollops(s);
    expect(cleared.phase).toBe('placing');
    expect(cleared.dollops).toEqual([]);
  });
});
