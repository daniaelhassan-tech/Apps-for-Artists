/*
 * Photo-paint game engine — state shape, lifecycle helpers, and the
 * color-extraction pipeline. Pure TypeScript; no React. The screen calls
 * these transitions; persistence is owned by the game-shell ModeHost.
 *
 * Phases:
 *
 *   choosing-photo   Player picks a stock photo, uploads from their library,
 *                    taps a famous painting (Studio Pass paywall), or opens
 *                    a previously-saved painting from the gallery.
 *   processing       K-means in Lab + snap-near-mix against the active
 *                    palette. Brief — animation/affordance for feel only.
 *   playing          Deck view. Reference photo with white circles marking
 *                    each cluster's pixel-centroid, active card highlight,
 *                    up-next stack, painting palette growing.
 *   mixing           Full-screen mix surface hosted by ColorMatchScreen
 *                    (the real fluid-engine + dollop mechanic). Photo-paint
 *                    owns the sub-state and the chrome around it.
 *   reward           Harmony headline + chips + painting palette + recipes.
 *                    Player can save to the gallery or start a new painting.
 *   viewing-saved    Read-only view of a previously-saved painting. Opens
 *                    the reward shape; no mixing.
 *   paywall          Studio Pass upsell modal (entered when player taps a
 *                    famous-painting tile). Closes back to choosing-photo.
 */

import { PIGMENTS, STARTER_DOCK_IDS, type Pigment } from '@afa/paint-data';
import {
  deltaE2000,
  describePaletteHarmony,
  hexToLab,
  labToHex,
  snapNearMix,
  SubtractiveMixer,
  type Lab,
  type MixInput,
  type PaletteHarmony,
} from '@afa/color-engine';
// Subpath import bypasses the screen — engine helpers only, so vitest can
// load this module without dragging in expo-gl's JSX-in-.js bundle.
import {
  colorMatchStateForTarget,
  mixInputsFromDollops as colorMatchMixInputsFromDollops,
  type ColorMatchState,
} from '@afa/mode-color-match/engine';

import { clusterImageElbow } from './kmeans';
import type { SourcePhoto } from './samplePhoto';

const MIXER = new SubtractiveMixer();

// ─── Types ──────────────────────────────────────────────────────────────────

export type PhotoPaintPhase =
  | 'choosing-photo'
  | 'processing'
  | 'playing'
  | 'mixing'
  | 'reward'
  | 'viewing-saved'
  | 'paywall';

export interface PhotoPaintCard {
  readonly index: number;
  /** Snapped target hex. */
  readonly targetHex: string;
  /** Target color in Lab — kept alongside hex to avoid re-conversion. */
  readonly targetLab: Lab;
  /** Pigment recipe that produces the snapped target. */
  readonly targetRecipe: readonly MixInput[];
  /** Fraction of the source photo's pixels in this cluster (0..1). 0 for user-tapped custom colors. */
  readonly areaFraction: number;
  /**
   * Centroid of this cluster's pixels in image-space, normalized to [0, 1].
   * Used to draw the white indicator circle over the reference photo —
   * shows the player roughly where each color lives in the painting.
   */
  readonly clusterCenterX: number;
  readonly clusterCenterY: number;
  /**
   * `true` when the player tapped the reference photo to add this card
   * (vs. produced by the initial k-means clustering). Renders with a
   * different marker style and reads as "extra" in the deck.
   */
  readonly isCustom: boolean;
  /** Set once the player submits the card. Null for skipped or pending cards. */
  readonly achievedHex: string | null;
  /** Recipe the player used to achieve it. */
  readonly achievedRecipe: readonly MixInput[] | null;
  /**
   * `true` when the player explicitly skipped this card. Skipped cards
   * are NOT included in the painting palette — only completed cards
   * (achievedHex != null && !skipped) contribute.
   */
  readonly skipped: boolean;
}

/** A finished session, saved to the gallery for later viewing. */
export interface SavedPainting {
  readonly id: string;
  readonly title: string;
  /** Created-at as an ISO string. */
  readonly createdAt: string;
  /** Reference photo at the time of saving. */
  readonly photo: SourcePhoto;
  /** Cards captured at save time (achievedHex + achievedRecipe per card). */
  readonly cards: readonly PhotoPaintCard[];
  /** Harmony score snapshot. */
  readonly headline: string;
  readonly chips: PaletteHarmony['chips'];
}

export interface PhotoPaintState {
  readonly phase: PhotoPaintPhase;
  readonly photo: SourcePhoto | null;
  /** Player-editable name for the painting. Defaults to the photo title; tapped to rename. */
  readonly paintingName: string;
  /** Active palette this session draws from. Initialized from STARTER_DOCK_IDS. */
  readonly palette: readonly string[];
  readonly cards: readonly PhotoPaintCard[];
  readonly activeCardIndex: number;
  /**
   * The hosted color-match sub-state for the currently-mixing card. Null
   * when not in 'mixing'. Held in PhotoPaintState (not local React state)
   * so the mix survives backing out to the deck and returning.
   */
  readonly currentMixState: ColorMatchState | null;
  /** Completed paintings, oldest first. */
  readonly savedPaintings: readonly SavedPainting[];
  /** When phase === 'viewing-saved', which painting from the gallery. */
  readonly viewingSavedId: string | null;
  /**
   * Set when the current in-progress session originated from a resumed
   * saved painting (via `resumeSavedPainting`). On reward / auto-save,
   * `saveCurrentPainting` writes back to this entry instead of creating
   * a new one. Null for fresh sessions.
   */
  readonly currentSavedId: string | null;
}

export interface PhotoPaintScore {
  /** "A warm, harmonious palette." */
  readonly headline: string;
  /** Three chips in hue → value → chroma order. */
  readonly chips: PaletteHarmony['chips'];
  /** Mean ΔE2000 across cards. */
  readonly meanAccuracyDeltaE: number;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

/**
 * Reduce a recipe's grams to small integer ratios suitable for human
 * reading. `findRecipeFor` / `snapNearMix`'s local-search refinement can
 * produce arbitrary gram counts (200+, 47, etc.) that are accurate to
 * the math but useless at the easel. This collapses to a small ratio
 * where every part is between 1 and 10.
 *
 * Algorithm: divide every gram by the GCD across the recipe. If the max
 * is still > 10, scale linearly so the largest part is 10. Always
 * clamps each part to ≥ 1 so a real ingredient never reads as "0×".
 */
export function simplifyRecipeForDisplay(recipe: readonly MixInput[]): MixInput[] {
  if (recipe.length === 0) return [];
  const positives = recipe.filter((r) => r.grams > 0);
  if (positives.length === 0) return recipe.map((r) => ({ ...r }));
  const g = positives.reduce((acc, r) => gcd(acc, r.grams), positives[0].grams);
  let simplified = positives.map((r) => ({
    pigmentId: r.pigmentId,
    grams: Math.max(1, Math.round(r.grams / g)),
  }));
  const maxG = Math.max(...simplified.map((s) => s.grams));
  if (maxG > 10) {
    const factor = maxG / 10;
    simplified = simplified.map((s) => ({
      pigmentId: s.pigmentId,
      grams: Math.max(1, Math.round(s.grams / factor)),
    }));
  }
  return simplified;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.floor(a));
  let y = Math.abs(Math.floor(b));
  while (y !== 0) {
    [x, y] = [y, x % y];
  }
  return x || 1;
}

function lookupPigments(ids: readonly string[]): Pigment[] {
  const byId = new Map(PIGMENTS.map((p) => [p.id, p] as const));
  const out: Pigment[] = [];
  for (const id of ids) {
    const p = byId.get(id);
    if (p != null) out.push(p);
  }
  return out;
}

// ─── Lifecycle ──────────────────────────────────────────────────────────────

export function initialPhotoPaintState(_seed: number): PhotoPaintState {
  return {
    phase: 'choosing-photo',
    photo: null,
    paintingName: '',
    palette: [...STARTER_DOCK_IDS],
    cards: [],
    activeCardIndex: 0,
    currentMixState: null,
    savedPaintings: [],
    viewingSavedId: null,
    currentSavedId: null,
  };
}

/**
 * Merge a partial / unknown state shape with initial defaults. Defensive
 * hydrator used at the top of the screen so older persisted blobs (from
 * earlier prototype iterations) don't crash render with undefined-field
 * access. Idempotent and cheap.
 */
export function normalizePhotoPaintState(raw: unknown): PhotoPaintState {
  const s = (raw ?? {}) as Partial<PhotoPaintState>;
  const defaults = initialPhotoPaintState(0);
  const phase: PhotoPaintPhase =
    s.phase != null && isKnownPhase(s.phase) ? s.phase : 'choosing-photo';
  return {
    phase,
    photo: s.photo ?? null,
    paintingName: typeof s.paintingName === 'string' ? s.paintingName : '',
    palette: Array.isArray(s.palette) && s.palette.length > 0 ? s.palette : defaults.palette,
    cards: Array.isArray(s.cards) ? s.cards.map(normalizeCard) : [],
    activeCardIndex: typeof s.activeCardIndex === 'number' ? s.activeCardIndex : 0,
    currentMixState: s.currentMixState ?? null,
    savedPaintings: Array.isArray(s.savedPaintings) ? s.savedPaintings : [],
    viewingSavedId: s.viewingSavedId ?? null,
    currentSavedId: s.currentSavedId ?? null,
  };
}

/** Fill in defaults for older card shapes (e.g. before isCustom / skipped existed). */
function normalizeCard(c: Partial<PhotoPaintCard>): PhotoPaintCard {
  return {
    index: c.index ?? 0,
    targetHex: c.targetHex ?? '#000000',
    targetLab: c.targetLab ?? { L: 0, a: 0, b: 0 },
    targetRecipe: c.targetRecipe ?? [],
    areaFraction: c.areaFraction ?? 0,
    clusterCenterX: c.clusterCenterX ?? 0.5,
    clusterCenterY: c.clusterCenterY ?? 0.5,
    isCustom: c.isCustom ?? false,
    achievedHex: c.achievedHex ?? null,
    achievedRecipe: c.achievedRecipe ?? null,
    skipped: c.skipped ?? false,
  };
}

function isKnownPhase(p: unknown): p is PhotoPaintPhase {
  return (
    p === 'choosing-photo' ||
    p === 'processing' ||
    p === 'playing' ||
    p === 'mixing' ||
    p === 'reward' ||
    p === 'viewing-saved' ||
    p === 'paywall'
  );
}

export function startProcessing(state: PhotoPaintState, photo: SourcePhoto): PhotoPaintState {
  const palettePigments = lookupPigments(state.palette);
  const { centroids, labels, k } = clusterImageElbow(photo.pixels);

  // Per-cluster: count + spatial centroid in image-space.
  const counts = new Uint32Array(k);
  const sumX = new Float64Array(k);
  const sumY = new Float64Array(k);
  for (let i = 0; i < labels.length; i++) {
    const c = labels[i];
    counts[c]++;
    const x = i % photo.width;
    const y = Math.floor(i / photo.width);
    sumX[c] += x;
    sumY[c] += y;
  }

  type ProtoCard = Omit<PhotoPaintCard, 'index'>;
  const rawCards: ProtoCard[] = centroids.map((centroid, ci) => {
    const cx = counts[ci] > 0 ? sumX[ci] / counts[ci] / (photo.width - 1) : 0.5;
    const cy = counts[ci] > 0 ? sumY[ci] / counts[ci] / (photo.height - 1) : 0.5;
    const snapped = snapNearMix(centroid, {
      mixer: MIXER,
      pigments: palettePigments,
      maxDeltaE: 25,
    });
    if (snapped != null) {
      return {
        targetHex: labToHex(snapped.snapped),
        targetLab: snapped.snapped,
        targetRecipe: snapped.recipe,
        areaFraction: counts[ci] / labels.length,
        clusterCenterX: cx,
        clusterCenterY: cy,
        isCustom: false,
        achievedHex: null,
        achievedRecipe: null,
        skipped: false,
      };
    }
    return {
      targetHex: labToHex(centroid),
      targetLab: centroid,
      targetRecipe: [],
      areaFraction: counts[ci] / labels.length,
      clusterCenterX: cx,
      clusterCenterY: cy,
      isCustom: false,
      achievedHex: null,
      achievedRecipe: null,
      skipped: false,
    };
  });

  rawCards.sort((a, b) => b.areaFraction - a.areaFraction);
  const cards: PhotoPaintCard[] = rawCards.map((c, i) => ({ ...c, index: i }));

  return {
    ...state,
    phase: 'playing',
    photo,
    paintingName: state.paintingName !== '' ? state.paintingName : photo.title,
    cards,
    activeCardIndex: 0,
    currentMixState: null,
    currentSavedId: null, // fresh session; no link to any saved entry yet
  };
}

/**
 * Open the full-screen mixing UI for the current active card. Hydrates the
 * sub-color-match state from the target so the embedded ColorMatchScreen
 * mounts on the correct color. If a mix is already in progress on this
 * card (player backed out and is returning), the existing sub-state is
 * preserved.
 */
export function enterMixing(state: PhotoPaintState): PhotoPaintState {
  if (state.phase !== 'playing') return state;
  const card = state.cards[state.activeCardIndex];
  if (card == null) return state;

  const next: ColorMatchState =
    state.currentMixState ??
    colorMatchStateForTarget({ hex: card.targetHex, recipe: card.targetRecipe });

  return {
    ...state,
    phase: 'mixing',
    currentMixState: next,
  };
}

/** Back out of mixing without submitting. Mix sub-state is preserved. */
export function exitMixing(state: PhotoPaintState): PhotoPaintState {
  if (state.phase !== 'mixing') return state;
  return {
    ...state,
    phase: 'playing',
  };
}

/** Update the hosted color-match sub-state. Called by ColorMatchScreen.onStateChange. */
export function setMixState(state: PhotoPaintState, next: ColorMatchState): PhotoPaintState {
  if (state.phase !== 'mixing') return state;
  return { ...state, currentMixState: next };
}

/**
 * Submit the active card with the player's mixed color. Reads the achieved
 * color out of the hosted sub-state. Requires the mix to be revealed —
 * callers should branch to `skipActiveCard` when there's no real mix.
 *
 * If submit is called with no revealed mix, the card is treated as
 * skipped (achievedHex stays null) — this is the safe path; the UI
 * should generally avoid this and call skipActiveCard explicitly.
 */
export function submitActiveCard(state: PhotoPaintState): PhotoPaintState {
  const idx = state.activeCardIndex;
  if (idx >= state.cards.length) return state;
  const card = state.cards[idx];
  if (card == null) return state;

  const mix = state.currentMixState;
  const isRevealed = mix != null && mix.phase === 'revealed' && mix.swatchedHex != null;

  // No revealed mix → treat as skip.
  if (!isRevealed) return skipActiveCard(state);

  const achievedHex = mix?.swatchedHex ?? card.targetHex;
  const achievedRecipe =
    mix != null && mix.dollops.length > 0
      ? colorMatchMixInputsFromDollops(mix.dollops)
      : card.targetRecipe;

  const nextCards = state.cards.map((c, i) =>
    i === idx ? { ...c, achievedHex, achievedRecipe, skipped: false } : c,
  );
  const isLast = idx === state.cards.length - 1;

  return {
    ...state,
    cards: nextCards,
    activeCardIndex: isLast ? idx : idx + 1,
    phase: isLast ? 'reward' : 'playing',
    currentMixState: null,
  };
}

/**
 * Skip a card by index. Marks it as skipped (achievedHex stays null;
 * `skipped` becomes true) without touching the active index. Used when
 * the player removes a marker directly from the photo (the marker's X)
 * without entering the mixing surface.
 *
 * If the skipped card IS the active one, the active index advances
 * (same behavior as `skipActiveCard`) so the deck doesn't stall.
 *
 * Skipped cards are NOT added to the painting palette — the up-next row,
 * cluster markers, harmony scoring, and the final saved-painting cards
 * array all filter them out.
 */
export function skipCardByIndex(state: PhotoPaintState, cardIndex: number): PhotoPaintState {
  if (cardIndex < 0 || cardIndex >= state.cards.length) return state;
  const nextCards = state.cards.map((c, i) =>
    i === cardIndex ? { ...c, skipped: true, achievedHex: null, achievedRecipe: null } : c,
  );

  // Advance active index past any newly-skipped or already-skipped cards.
  let nextActive = state.activeCardIndex;
  if (cardIndex === nextActive) {
    nextActive = nextActive + 1;
  }
  while (nextActive < nextCards.length && nextCards[nextActive].skipped) {
    nextActive++;
  }
  const allDone = nextActive >= nextCards.length;

  return {
    ...state,
    cards: nextCards,
    activeCardIndex: allDone ? Math.max(0, nextCards.length - 1) : nextActive,
    phase: allDone ? 'reward' : 'playing',
    currentMixState: null,
  };
}

/**
 * Skip the active card — convenience wrapper around `skipCardByIndex`
 * for the most common case (skip from the mixing surface or the deck's
 * active-card actions).
 */
export function skipActiveCard(state: PhotoPaintState): PhotoPaintState {
  return skipCardByIndex(state, state.activeCardIndex);
}

/**
 * Add a user-tapped custom color card. Samples the photo's Lab pixel at
 * normalized (nx, ny), snaps to the active palette, and appends as a
 * new card at the end of the deck.
 *
 * Discoverability: the UI shows a brief affordance on first touch of the
 * reference photo. Subsequent taps drop additional dots.
 */
export function addCustomColorCard(
  state: PhotoPaintState,
  nx: number,
  ny: number,
): PhotoPaintState {
  if (state.phase !== 'playing' || state.photo == null) return state;
  const photo = state.photo;

  const clampedNX = Math.max(0, Math.min(0.9999, nx));
  const clampedNY = Math.max(0, Math.min(0.9999, ny));
  const px = Math.floor(clampedNX * photo.width);
  const py = Math.floor(clampedNY * photo.height);
  const pixelLab = photo.pixels[py * photo.width + px];
  if (pixelLab == null) return state;

  const palettePigments = lookupPigments(state.palette);
  const snapped = snapNearMix(pixelLab, {
    mixer: MIXER,
    pigments: palettePigments,
    maxDeltaE: 25,
  });
  const targetHex = snapped != null ? labToHex(snapped.snapped) : labToHex(pixelLab);
  const targetLab = snapped != null ? snapped.snapped : pixelLab;
  const targetRecipe = snapped != null ? snapped.recipe : [];

  const newCard: PhotoPaintCard = {
    index: state.cards.length,
    targetHex,
    targetLab,
    targetRecipe,
    areaFraction: 0,
    clusterCenterX: clampedNX,
    clusterCenterY: clampedNY,
    isCustom: true,
    achievedHex: null,
    achievedRecipe: null,
    skipped: false,
  };

  return {
    ...state,
    cards: [...state.cards, newCard],
  };
}

/** Set the player-editable painting name. Trimmed; rejects empty. */
export function renamePainting(state: PhotoPaintState, name: string): PhotoPaintState {
  const trimmed = name.trim();
  if (trimmed === '') return state;
  return { ...state, paintingName: trimmed };
}

export function startNewSession(state: PhotoPaintState): PhotoPaintState {
  return {
    ...state,
    phase: 'choosing-photo',
    photo: null,
    paintingName: '',
    cards: [],
    activeCardIndex: 0,
    currentMixState: null,
    viewingSavedId: null,
    currentSavedId: null,
  };
}

/**
 * Resume a saved painting — load its photo and cards into the active
 * session and drop into the deck. The session is linked back to the
 * saved entry via `currentSavedId`; on reward / auto-save, the saved
 * entry is updated (not duplicated).
 *
 * The active index jumps to the first still-pending card (no
 * achievedHex and not skipped). If all cards are done, the index sits
 * past the end so the deck shows no "now mixing" panel — the player
 * can still tap the photo to add more colors.
 */
export function resumeSavedPainting(state: PhotoPaintState, paintingId: string): PhotoPaintState {
  const painting = state.savedPaintings.find((p) => p.id === paintingId);
  if (painting == null) return state;
  const firstPending = painting.cards.findIndex((c) => c.achievedHex == null && !c.skipped);
  return {
    ...state,
    phase: 'playing',
    photo: painting.photo,
    paintingName: painting.title,
    cards: painting.cards,
    activeCardIndex: firstPending >= 0 ? firstPending : painting.cards.length,
    currentMixState: null,
    viewingSavedId: null,
    currentSavedId: paintingId,
  };
}

/**
 * "Do it for me" — fill every pending card with its snapped target as
 * the achieved color. Skipped cards remain skipped. Transitions to
 * reward immediately so the user lands on the palette artifact.
 */
export function autoMixRemaining(state: PhotoPaintState): PhotoPaintState {
  if (state.phase !== 'playing') return state;
  const nextCards = state.cards.map((c) => {
    if (c.skipped) return c;
    if (c.achievedHex != null) return c;
    return {
      ...c,
      achievedHex: c.targetHex,
      achievedRecipe: c.targetRecipe,
    };
  });
  return {
    ...state,
    cards: nextCards,
    activeCardIndex: nextCards.length,
    phase: 'reward',
    currentMixState: null,
  };
}

/**
 * Save the current reward-state painting to the gallery. No-op if not in
 * 'reward' phase or if there's no photo/cards.
 */
export function saveCurrentPainting(
  state: PhotoPaintState,
  scoreHeadline: string,
  scoreChips: PaletteHarmony['chips'],
): PhotoPaintState {
  if (state.phase !== 'reward' || state.photo == null) return state;
  const photo = state.photo;
  // Skipped cards aren't in the painting — only the colors the painter
  // actually committed go on the artifact they take to the easel.
  const completedCards = state.cards.filter((c) => !c.skipped);

  // If this session resumed from a saved entry, update that entry in
  // place. Otherwise create a new one and link the session to it via
  // `currentSavedId` so a subsequent save updates instead of duplicating.
  if (state.currentSavedId != null) {
    const id = state.currentSavedId;
    const exists = state.savedPaintings.some((p) => p.id === id);
    if (!exists) {
      // Stale link (deleted?) — fall through to insert.
    } else {
      const next = state.savedPaintings.map((p) =>
        p.id === id
          ? {
              ...p,
              title: state.paintingName !== '' ? state.paintingName : photo.title,
              photo,
              cards: completedCards,
              headline: scoreHeadline,
              chips: scoreChips,
            }
          : p,
      );
      return { ...state, savedPaintings: next };
    }
  }

  const id = paintingIdForPhoto(photo);
  const painting: SavedPainting = {
    id,
    title: state.paintingName !== '' ? state.paintingName : photo.title,
    createdAt: new Date().toISOString(),
    photo,
    cards: completedCards,
    headline: scoreHeadline,
    chips: scoreChips,
  };
  return {
    ...state,
    savedPaintings: [...state.savedPaintings, painting],
    currentSavedId: id,
  };
}

function paintingIdForPhoto(photo: SourcePhoto): string {
  // Combine photo id + timestamp so re-running the same photo creates a new
  // saved entry. Salt with the photo id for stability when called twice
  // within the same tick.
  return `${photo.id}-${Date.now()}`;
}

export function openSavedPainting(state: PhotoPaintState, paintingId: string): PhotoPaintState {
  const painting = state.savedPaintings.find((p) => p.id === paintingId);
  if (painting == null) return state;
  return {
    ...state,
    phase: 'viewing-saved',
    viewingSavedId: paintingId,
  };
}

export function exitSavedPainting(state: PhotoPaintState): PhotoPaintState {
  if (state.phase !== 'viewing-saved') return state;
  return {
    ...state,
    phase: 'choosing-photo',
    viewingSavedId: null,
  };
}

/**
 * Delete a saved painting from the gallery. If the currently-viewed
 * painting is the one being deleted, exits back to choosing-photo.
 */
export function deleteSavedPainting(state: PhotoPaintState, paintingId: string): PhotoPaintState {
  const next = state.savedPaintings.filter((p) => p.id !== paintingId);
  if (next.length === state.savedPaintings.length) return state;
  const wasViewing = state.viewingSavedId === paintingId;
  return {
    ...state,
    savedPaintings: next,
    phase: wasViewing ? 'choosing-photo' : state.phase,
    viewingSavedId: wasViewing ? null : state.viewingSavedId,
  };
}

export function openPaywall(state: PhotoPaintState): PhotoPaintState {
  return { ...state, phase: 'paywall' };
}

export function closePaywall(state: PhotoPaintState): PhotoPaintState {
  if (state.phase !== 'paywall') return state;
  return { ...state, phase: 'choosing-photo' };
}

// ─── Scoring ────────────────────────────────────────────────────────────────

export function scorePhotoPaintState(state: PhotoPaintState): PhotoPaintScore {
  // Score the palette the player actually built: skipped cards don't
  // belong in the harmony evaluation. Cards without an achievedHex (still
  // pending) project from their target so mid-session scores stay coherent.
  const eligible = state.cards.filter((c) => !c.skipped);
  const labs: Lab[] = eligible.map((c) =>
    c.achievedHex != null ? hexToLab(c.achievedHex) : c.targetLab,
  );
  const harmony =
    labs.length > 0
      ? describePaletteHarmony(labs)
      : { headline: 'No palette yet.', chips: [] as PaletteHarmony['chips'] };

  let totalDelta = 0;
  let scored = 0;
  for (const c of eligible) {
    if (c.achievedHex == null) continue;
    const targetLab = c.targetLab;
    const achievedLab = hexToLab(c.achievedHex);
    totalDelta += deltaE2000(targetLab, achievedLab);
    scored++;
  }
  const meanAccuracyDeltaE = scored > 0 ? totalDelta / scored : 0;

  return {
    headline: harmony.headline,
    chips: harmony.chips,
    meanAccuracyDeltaE,
  };
}
