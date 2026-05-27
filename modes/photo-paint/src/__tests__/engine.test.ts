import { describe, expect, it } from 'vitest';
import { hexToLab } from '@afa/color-engine';

import { clusterImageElbow, kmeans } from '../engine/kmeans';
import { SAMPLE_PHOTOS } from '../engine/samplePhoto';
import {
  addCustomColorCard,
  autoMixRemaining,
  closePaywall,
  deleteSavedPainting,
  enterMixing,
  exitMixing,
  exitSavedPainting,
  initialPhotoPaintState,
  openPaywall,
  openSavedPainting,
  renamePainting,
  resumeSavedPainting,
  saveCurrentPainting,
  scorePhotoPaintState,
  simplifyRecipeForDisplay,
  skipActiveCard,
  startNewSession,
  startProcessing,
  submitActiveCard,
} from '../engine';

describe('kmeans', () => {
  it('separates three obvious clusters', () => {
    const pixels = [
      ...Array(50).fill(hexToLab('#FF0000')),
      ...Array(50).fill(hexToLab('#00FF00')),
      ...Array(50).fill(hexToLab('#0000FF')),
    ];
    const result = kmeans(pixels, 3, 42);
    expect(result.centroids).toHaveLength(3);
    const labels0 = new Set(result.labels.slice(0, 50));
    const labels1 = new Set(result.labels.slice(50, 100));
    const labels2 = new Set(result.labels.slice(100, 150));
    expect(labels0.size).toBe(1);
    expect(labels1.size).toBe(1);
    expect(labels2.size).toBe(1);
    expect(new Set([...labels0, ...labels1, ...labels2]).size).toBe(3);
  });

  it('converges within a few iterations on trivial inputs', () => {
    const pixels = [...Array(10).fill(hexToLab('#FF0000')), ...Array(10).fill(hexToLab('#0000FF'))];
    const result = kmeans(pixels, 2, 1);
    expect(result.iterations).toBeLessThan(15);
  });
});

describe('clusterImageElbow', () => {
  it('picks a k from the candidate set', () => {
    const photo = SAMPLE_PHOTOS[0];
    const result = clusterImageElbow(photo.pixels);
    expect([4, 6, 8, 10, 12]).toContain(result.k);
    expect(result.centroids).toHaveLength(result.k);
  });
});

describe('photo-paint state lifecycle', () => {
  it('initial state is choosing-photo with no cards', () => {
    const s = initialPhotoPaintState(0);
    expect(s.phase).toBe('choosing-photo');
    expect(s.photo).toBeNull();
    expect(s.cards).toEqual([]);
    expect(s.currentMixState).toBeNull();
    expect(s.savedPaintings).toEqual([]);
  });

  it('startProcessing produces cards sorted by area-fraction descending', () => {
    const photo = SAMPLE_PHOTOS[0];
    const s = startProcessing(initialPhotoPaintState(0), photo);
    expect(s.phase).toBe('playing');
    expect(s.photo).toBe(photo);
    expect(s.cards.length).toBeGreaterThan(0);
    for (let i = 1; i < s.cards.length; i++) {
      expect(s.cards[i].areaFraction).toBeLessThanOrEqual(s.cards[i - 1].areaFraction);
    }
  });

  it('each card has cluster center coordinates in [0, 1]', () => {
    const photo = SAMPLE_PHOTOS[1];
    const s = startProcessing(initialPhotoPaintState(0), photo);
    for (const card of s.cards) {
      expect(card.clusterCenterX).toBeGreaterThanOrEqual(0);
      expect(card.clusterCenterX).toBeLessThanOrEqual(1);
      expect(card.clusterCenterY).toBeGreaterThanOrEqual(0);
      expect(card.clusterCenterY).toBeLessThanOrEqual(1);
    }
  });

  it('enterMixing hydrates currentMixState with the active card target', () => {
    const photo = SAMPLE_PHOTOS[0];
    let s = startProcessing(initialPhotoPaintState(0), photo);
    s = enterMixing(s);
    expect(s.phase).toBe('mixing');
    expect(s.currentMixState).not.toBeNull();
    expect(s.currentMixState?.target.hex).toBe(s.cards[s.activeCardIndex].targetHex);
  });

  it('exitMixing preserves the in-progress mix (so re-entering keeps work)', () => {
    const photo = SAMPLE_PHOTOS[0];
    let s = startProcessing(initialPhotoPaintState(0), photo);
    s = enterMixing(s);
    const mixSnapshot = s.currentMixState;
    s = exitMixing(s);
    expect(s.phase).toBe('playing');
    expect(s.currentMixState).toBe(mixSnapshot);
  });

  it('submitActiveCard with no revealed mix routes to skip (no achievedHex)', () => {
    const photo = SAMPLE_PHOTOS[0];
    let s = startProcessing(initialPhotoPaintState(0), photo);
    s = enterMixing(s);
    s = submitActiveCard(s);
    expect(s.activeCardIndex).toBeGreaterThanOrEqual(1);
    expect(s.cards[0].achievedHex).toBeNull(); // empty mix → skip
    expect(s.cards[0].skipped).toBe(true);
    expect(s.currentMixState).toBeNull();
    expect(s.phase === 'playing' || s.phase === 'reward').toBe(true);
  });

  it('walking the whole deck (via skip) transitions to reward', () => {
    const photo = SAMPLE_PHOTOS[3];
    let s = startProcessing(initialPhotoPaintState(0), photo);
    const total = s.cards.length;
    for (let i = 0; i < total; i++) {
      s = enterMixing(s);
      s = skipActiveCard(s);
    }
    expect(s.phase).toBe('reward');
    // All cards skipped → no achievedHex, all skipped flag true.
    expect(s.cards.every((c) => c.skipped)).toBe(true);
    expect(s.cards.every((c) => c.achievedHex == null)).toBe(true);
  });

  it('startNewSession resets to choosing-photo and clears the mix sub-state', () => {
    const photo = SAMPLE_PHOTOS[0];
    let s = startProcessing(initialPhotoPaintState(0), photo);
    s = enterMixing(s);
    s = startNewSession(s);
    expect(s.phase).toBe('choosing-photo');
    expect(s.photo).toBeNull();
    expect(s.cards).toEqual([]);
    expect(s.currentMixState).toBeNull();
  });
});

describe('photo-paint saved paintings', () => {
  it('saveCurrentPainting only acts in reward phase', () => {
    const photo = SAMPLE_PHOTOS[0];
    const s = startProcessing(initialPhotoPaintState(0), photo);
    const next = saveCurrentPainting(s, 'A test palette.', []);
    expect(next.savedPaintings).toEqual([]);
  });

  it('saveCurrentPainting adds a painting in reward phase, with completed-only cards', () => {
    const photo = SAMPLE_PHOTOS[3];
    let s = startProcessing(initialPhotoPaintState(0), photo);
    const total = s.cards.length;
    for (let i = 0; i < total; i++) {
      s = enterMixing(s);
      s = skipActiveCard(s);
    }
    expect(s.phase).toBe('reward');
    s = saveCurrentPainting(s, 'A balanced palette.', []);
    expect(s.savedPaintings).toHaveLength(1);
    expect(s.savedPaintings[0].headline).toBe('A balanced palette.');
    // All cards were skipped → saved painting carries 0 cards.
    expect(s.savedPaintings[0].cards).toHaveLength(0);
  });

  it('saved painting uses the player-edited name', () => {
    const photo = SAMPLE_PHOTOS[3];
    let s = startProcessing(initialPhotoPaintState(0), photo);
    s = renamePainting(s, 'Garden afternoon');
    const total = s.cards.length;
    for (let i = 0; i < total; i++) {
      s = enterMixing(s);
      s = skipActiveCard(s);
    }
    s = saveCurrentPainting(s, 'A balanced palette.', []);
    expect(s.savedPaintings[0].title).toBe('Garden afternoon');
  });

  it('deleteSavedPainting removes the entry and exits viewing if active', () => {
    const photo = SAMPLE_PHOTOS[3];
    let s = startProcessing(initialPhotoPaintState(0), photo);
    const total = s.cards.length;
    for (let i = 0; i < total; i++) {
      s = enterMixing(s);
      s = skipActiveCard(s);
    }
    s = saveCurrentPainting(s, 'A balanced palette.', []);
    const id = s.savedPaintings[0].id;
    s = openSavedPainting(s, id);
    expect(s.phase).toBe('viewing-saved');
    s = deleteSavedPainting(s, id);
    expect(s.savedPaintings).toHaveLength(0);
    expect(s.phase).toBe('choosing-photo');
    expect(s.viewingSavedId).toBeNull();
  });

  it('deleteSavedPainting from outside viewing-saved keeps the current phase', () => {
    const photo = SAMPLE_PHOTOS[3];
    let s = startProcessing(initialPhotoPaintState(0), photo);
    const total = s.cards.length;
    for (let i = 0; i < total; i++) {
      s = enterMixing(s);
      s = skipActiveCard(s);
    }
    s = saveCurrentPainting(s, 'A balanced palette.', []);
    const id = s.savedPaintings[0].id;
    // Still in reward phase
    s = deleteSavedPainting(s, id);
    expect(s.savedPaintings).toHaveLength(0);
    expect(s.phase).toBe('reward');
  });

  it('openSavedPainting transitions to viewing-saved; exit returns', () => {
    const photo = SAMPLE_PHOTOS[3];
    let s = startProcessing(initialPhotoPaintState(0), photo);
    const total = s.cards.length;
    for (let i = 0; i < total; i++) {
      s = enterMixing(s);
      s = skipActiveCard(s);
    }
    s = saveCurrentPainting(s, 'A balanced palette.', []);
    const paintingId = s.savedPaintings[0].id;
    s = openSavedPainting(s, paintingId);
    expect(s.phase).toBe('viewing-saved');
    expect(s.viewingSavedId).toBe(paintingId);
    s = exitSavedPainting(s);
    expect(s.phase).toBe('choosing-photo');
    expect(s.viewingSavedId).toBeNull();
  });
});

describe('photo-paint custom color tap', () => {
  it('addCustomColorCard appends an isCustom card at the end of the deck', () => {
    const photo = SAMPLE_PHOTOS[0];
    let s = startProcessing(initialPhotoPaintState(0), photo);
    const beforeLen = s.cards.length;
    s = addCustomColorCard(s, 0.3, 0.6);
    expect(s.cards.length).toBe(beforeLen + 1);
    const newCard = s.cards[s.cards.length - 1];
    expect(newCard.isCustom).toBe(true);
    expect(newCard.areaFraction).toBe(0);
    expect(newCard.clusterCenterX).toBeCloseTo(0.3, 2);
    expect(newCard.clusterCenterY).toBeCloseTo(0.6, 2);
  });

  it('addCustomColorCard is a no-op outside playing phase', () => {
    const s = initialPhotoPaintState(0); // choosing-photo
    const next = addCustomColorCard(s, 0.5, 0.5);
    expect(next).toEqual(s);
  });
});

describe('photo-paint auto-mix', () => {
  it('autoMixRemaining fills pending cards with their target color and goes to reward', () => {
    const photo = SAMPLE_PHOTOS[3];
    let s = startProcessing(initialPhotoPaintState(0), photo);
    // Skip the first card so it isn't auto-mixed
    s = enterMixing(s);
    s = skipActiveCard(s);
    s = autoMixRemaining(s);
    expect(s.phase).toBe('reward');
    // Skipped cards stay skipped
    expect(s.cards[0].skipped).toBe(true);
    expect(s.cards[0].achievedHex).toBeNull();
    // All other cards filled with target color
    for (let i = 1; i < s.cards.length; i++) {
      expect(s.cards[i].achievedHex).toBe(s.cards[i].targetHex);
    }
  });

  it('autoMixRemaining is a no-op outside the playing phase', () => {
    const s = initialPhotoPaintState(0); // choosing-photo
    expect(autoMixRemaining(s)).toEqual(s);
  });
});

describe('photo-paint resume saved painting', () => {
  it('resumeSavedPainting loads cards and jumps to first pending card', () => {
    const photo = SAMPLE_PHOTOS[3];
    let s = startProcessing(initialPhotoPaintState(0), photo);
    // Auto-mix to populate the saved state then save
    s = autoMixRemaining(s);
    s = saveCurrentPainting(s, 'Test palette.', []);
    const savedId = s.savedPaintings[0].id;
    // Reset to a fresh state but keep the saved gallery
    const reset = startNewSession(s);
    const resumed = resumeSavedPainting(reset, savedId);
    expect(resumed.phase).toBe('playing');
    expect(resumed.photo).toBe(photo);
    expect(resumed.cards.length).toBeGreaterThan(0);
    expect(resumed.currentSavedId).toBe(savedId);
    // All cards completed → active index sits past the end
    expect(resumed.activeCardIndex).toBe(resumed.cards.length);
  });

  it('resumeSavedPainting → reward → save updates the existing entry in place', () => {
    const photo = SAMPLE_PHOTOS[3];
    let s = startProcessing(initialPhotoPaintState(0), photo);
    s = autoMixRemaining(s);
    s = saveCurrentPainting(s, 'Test palette.', []);
    const savedId = s.savedPaintings[0].id;
    expect(s.savedPaintings).toHaveLength(1);

    // Reset, resume, finish again, save
    s = startNewSession(s);
    s = resumeSavedPainting(s, savedId);
    // Already in reward state because all cards done? No — phase=playing
    expect(s.phase).toBe('playing');
    // Force reward by auto-mix (no-op since all done) — actually use a
    // direct re-save by transitioning manually. For the test, just simulate
    // a reward phase.
    s = { ...s, phase: 'reward' as const };
    s = saveCurrentPainting(s, 'Updated palette.', []);
    // Still exactly one saved entry, with the updated headline
    expect(s.savedPaintings).toHaveLength(1);
    expect(s.savedPaintings[0].id).toBe(savedId);
    expect(s.savedPaintings[0].headline).toBe('Updated palette.');
  });
});

describe('simplifyRecipeForDisplay', () => {
  it('returns empty for empty input', () => {
    expect(simplifyRecipeForDisplay([])).toEqual([]);
  });

  it('reduces to GCD ratios', () => {
    const r = simplifyRecipeForDisplay([
      { pigmentId: 'PB29', grams: 200 },
      { pigmentId: 'PW6', grams: 100 },
    ]);
    expect(r).toEqual([
      { pigmentId: 'PB29', grams: 2 },
      { pigmentId: 'PW6', grams: 1 },
    ]);
  });

  it('caps the largest part at 10', () => {
    const r = simplifyRecipeForDisplay([
      { pigmentId: 'PB29', grams: 250 },
      { pigmentId: 'PW6', grams: 11 },
    ]);
    // GCD of 250 and 11 is 1, so initially [250, 11]. Cap to max 10.
    const maxG = Math.max(...r.map((x) => x.grams));
    expect(maxG).toBeLessThanOrEqual(10);
    // Each part stays ≥ 1
    expect(r.every((x) => x.grams >= 1)).toBe(true);
  });

  it('every part stays ≥ 1', () => {
    const r = simplifyRecipeForDisplay([
      { pigmentId: 'PB29', grams: 1000 },
      { pigmentId: 'PW6', grams: 1 },
    ]);
    expect(r.every((x) => x.grams >= 1)).toBe(true);
  });
});

describe('photo-paint rename', () => {
  it('renamePainting trims and sets the name', () => {
    let s = startProcessing(initialPhotoPaintState(0), SAMPLE_PHOTOS[0]);
    s = renamePainting(s, '  Sunset over the bay  ');
    expect(s.paintingName).toBe('Sunset over the bay');
  });

  it('empty rename is a no-op', () => {
    let s = startProcessing(initialPhotoPaintState(0), SAMPLE_PHOTOS[0]);
    const before = s.paintingName;
    s = renamePainting(s, '   ');
    expect(s.paintingName).toBe(before);
  });
});

describe('photo-paint paywall', () => {
  it('openPaywall → closePaywall returns to choosing-photo', () => {
    let s = initialPhotoPaintState(0);
    s = openPaywall(s);
    expect(s.phase).toBe('paywall');
    s = closePaywall(s);
    expect(s.phase).toBe('choosing-photo');
  });
});

describe('scorePhotoPaintState', () => {
  it('returns a harmony headline + chips even with no completions', () => {
    const photo = SAMPLE_PHOTOS[0];
    const s = startProcessing(initialPhotoPaintState(0), photo);
    const score = scorePhotoPaintState(s);
    expect(typeof score.headline).toBe('string');
    expect(score.headline.length).toBeGreaterThan(0);
    expect(score.chips).toHaveLength(3);
  });
});
