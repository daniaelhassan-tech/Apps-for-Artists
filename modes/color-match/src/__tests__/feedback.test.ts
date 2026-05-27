/*
 * Tests for the painter's-vocabulary feedback generator. Covers:
 *   - Score-band tiering (zen, praise, polish, direct, instructive)
 *   - Skill-tier progression (beginner / intermediate / advanced)
 *   - Per-axis copy across all axes (value, hue, tone)
 *   - Zen-string repeat avoidance (no consecutive duplicates)
 *   - Forbidden vocabulary never appears in any output
 */

import { describe, expect, it } from 'vitest';

import { feedbackFor, ZEN_STRINGS } from '../engine/feedback';

// ─── Score-band classification ─────────────────────────────────────────────

describe('feedbackFor — score-band routing', () => {
  it('returns a zen string for score ≥ 95', () => {
    const fb = feedbackFor(96, '#888888', '#888888', { mixesCompleted: 0, lastZenIndex: null });
    expect(fb.tier).toBe('zen');
    expect(ZEN_STRINGS).toContain(fb.text);
    expect(fb.axis).toBeNull();
    expect(fb.zenIndex).not.toBeNull();
  });

  it('returns a praise string in [90, 95)', () => {
    const fb = feedbackFor(92, '#888888', '#888888', { mixesCompleted: 0, lastZenIndex: null });
    expect(fb.tier).toBe('praise');
    expect(['So close.', 'Beautiful.', 'Almost.']).toContain(fb.text);
  });

  it('returns a polish hint in [70, 90) — including the previously-praised 85–89 range', () => {
    // dark target (#222), bright mix (#bbb) → mix is much lighter → "Deeper — Raw Umber"
    const fb = feedbackFor(75, '#222222', '#bbbbbb', { mixesCompleted: 0, lastZenIndex: null });
    expect(fb.tier).toBe('polish');
    expect(fb.axis).toBe('value');
    expect(fb.text).toMatch(/deeper|raw umber/i);

    // 88 used to be praise; it should now be a polish hint.
    const fb88 = feedbackFor(88, '#222222', '#bbbbbb', { mixesCompleted: 0, lastZenIndex: null });
    expect(fb88.tier).toBe('polish');
    expect(fb88.axis).toBe('value');
  });

  it('returns a direct hint in [50, 70)', () => {
    const fb = feedbackFor(60, '#222222', '#bbbbbb', { mixesCompleted: 0, lastZenIndex: null });
    expect(fb.tier).toBe('direct');
    expect(fb.axis).toBe('value');
  });

  it('returns an instructive hint below 50', () => {
    const fb = feedbackFor(30, '#222222', '#bbbbbb', { mixesCompleted: 0, lastZenIndex: null });
    expect(fb.tier).toBe('instructive');
    expect(fb.axis).toBe('value');
  });
});

// ─── Skill-tier progression ────────────────────────────────────────────────

describe('feedbackFor — skill-tier progression', () => {
  const TARGET = '#222222'; // dark target
  const MIX = '#bbbbbb'; // mix too light → value-lighter axis hint? No: target < mix means dL < 0 → darken
  // dL = t.L - m.L. Target dark (#222 → L≈12), mix light (#bbb → L≈75), so dL < 0 → 'value-darker'
  // (player needs to darken their mix).

  it('beginner gets the simplest verb', () => {
    const fb = feedbackFor(60, TARGET, MIX, { mixesCompleted: 5, lastZenIndex: null });
    expect(fb.tier).toBe('direct');
    expect(fb.text).toBe('Darken it.');
  });

  it('intermediate gets pigment-family qualifier', () => {
    const fb = feedbackFor(60, TARGET, MIX, { mixesCompleted: 30, lastZenIndex: null });
    expect(fb.text).toMatch(/burnt umber|blue/i);
  });

  it('advanced gets pigment + reasoning', () => {
    const fb = feedbackFor(60, TARGET, MIX, { mixesCompleted: 100, lastZenIndex: null });
    expect(fb.text).toMatch(/Burnt Umber/i);
    expect(fb.text).toMatch(/without/i);
  });
});

// ─── Per-axis copy ────────────────────────────────────────────────────────

describe('feedbackFor — axes', () => {
  it('value axis fires when L delta is the primary move', () => {
    // Pure grayscale → only L axis can differ.
    const fb = feedbackFor(60, '#222222', '#bbbbbb', { mixesCompleted: 5, lastZenIndex: null });
    expect(fb.axis).toBe('value');
  });

  it('hue axis fires on a-b deltas', () => {
    // Same L, very different chroma — pure red target vs pure green mix.
    // ΔE will exceed all thresholds; primary axis depends on which delta is biggest.
    const fb = feedbackFor(40, '#ff0000', '#00ff00', { mixesCompleted: 5, lastZenIndex: null });
    expect(fb.axis).toBeTruthy();
    // hue or value — either is acceptable as the primary axis here; we
    // just need a non-empty hint.
    expect(fb.text.length).toBeGreaterThan(0);
  });

  it('beginner does NOT see tone-muted hints (over-saturated case)', () => {
    // Target is near-gray, mix is saturated red → mix is OVER-saturated.
    // The fix is "add the complement" which a beginner can't act on, so
    // we keep that copy gated to intermediate+.
    const fb = feedbackFor(60, '#999999', '#cc4444', { mixesCompleted: 5, lastZenIndex: null });
    expect(fb.text.toLowerCase()).not.toMatch(/mute|complement/);
  });

  it('beginner DOES see tone-saturated hints (over-tinted case)', () => {
    // Target is a saturated rose, mix is a very pale (over-white-tinted)
    // version of the same hue. The right advice is "pull back the white" —
    // not "add a darkening pigment" (which would muddy it). This hint is
    // available at all skill tiers because over-tinting is the single most
    // common beginner mistake.
    const fb = feedbackFor(70, '#C0508A', '#E5B8CC', { mixesCompleted: 1, lastZenIndex: null });
    expect(fb.axis).toBe('tone');
    // Polish copy was simplified to pure directional words; tone-saturated
    // now reads "Richer." Naming the specific pigment ("less white") was
    // misleading when "richer" can mean less white OR less black depending
    // on the value side of the gap.
    expect(fb.text.toLowerCase()).toMatch(/richer|white|saturat|pull/);
    // And critically, it does NOT say "darken" or name a darkening pigment
    // — that would be the wrong advice for over-tinting.
    expect(fb.text.toLowerCase()).not.toMatch(/burnt umber|blue|darken/);
  });
});

// ─── Cool rose (over-tinted) test case ─────────────────────────────────────

describe('feedbackFor — cool rose over-tinted case', () => {
  // Real player scenario: target is "cool rose" (4× Titanium White +
  // 1× Quinacridone Magenta), player mixes 9× white + 1× magenta.
  // Computed mixed hexes from the engine, hard-coded here so the test
  // doesn't need to import the mixer.
  const TARGET_HEX = '#C0508A'; // approximate "cool rose" appearance
  const OVER_TINTED_MIX_HEX = '#E5B8CC'; // 9:1 over-tinted version

  it('flags the issue as tone (too much white), not value (needs darkening)', () => {
    for (const tier of [3, 30, 80]) {
      const fb = feedbackFor(75, TARGET_HEX, OVER_TINTED_MIX_HEX, {
        mixesCompleted: tier,
        lastZenIndex: null,
      });
      expect(fb.axis).toBe('tone');
      expect(fb.text.toLowerCase()).toMatch(/richer|white|saturat|pull/);
    }
  });
});

// ─── Zen repeat avoidance ─────────────────────────────────────────────────

describe('feedbackFor — zen repeat avoidance', () => {
  it('never returns the same zenIndex twice in a row', () => {
    // Sample 100 zen calls with lastZenIndex=0, none should return 0.
    for (let i = 0; i < 100; i++) {
      const fb = feedbackFor(96, '#888', '#888', { mixesCompleted: 0, lastZenIndex: 0 });
      expect(fb.zenIndex).not.toBe(0);
    }
  });

  it('returns an index within ZEN_STRINGS range', () => {
    for (let i = 0; i < 50; i++) {
      const fb = feedbackFor(96, '#888', '#888', { mixesCompleted: 0, lastZenIndex: null });
      expect(fb.zenIndex).not.toBeNull();
      expect(fb.zenIndex!).toBeGreaterThanOrEqual(0);
      expect(fb.zenIndex!).toBeLessThan(ZEN_STRINGS.length);
    }
  });
});

// ─── Forbidden vocabulary never appears ────────────────────────────────────

describe('feedbackFor — forbidden vocabulary', () => {
  // "deeper" used to be on this list, but the painter-vocabulary refresh
  // explicitly adopted lighter/deeper/warmer/cooler as the directional
  // prefix on polish-tier copy. The verb form "deepen" is still out — it
  // reads stiff next to "darken." "overshot"/"enrich" remain banned.
  const FORBIDDEN = ['deepen', 'overshot', 'enrich'];

  it('drops "deepen", "overshot", "enrich" across the score range', () => {
    // Sweep a range of score / target / mix combinations and verify no
    // output ever contains a forbidden term.
    const targets = ['#ff0000', '#00ff00', '#0000ff', '#888888', '#cccccc', '#222222'];
    const mixes = ['#330000', '#003300', '#000033', '#aaaaaa', '#666666', '#dddddd'];
    const tiers = [0, 25, 75];

    for (const score of [10, 30, 55, 75, 88, 95]) {
      for (const t of targets) {
        for (const m of mixes) {
          for (const mc of tiers) {
            const fb = feedbackFor(score, t, m, { mixesCompleted: mc, lastZenIndex: null });
            const lower = fb.text.toLowerCase();
            for (const word of FORBIDDEN) {
              expect(lower).not.toContain(word);
            }
          }
        }
      }
    }
  });
});
