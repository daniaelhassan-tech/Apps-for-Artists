/*
 * Today's Mix — wraps ColorMatchScreen with the attempt model.
 *
 * Injects:
 *   - Today's curated target (date-keyed via dailyTargets.ts).
 *   - Attempt tracking (up to 6).
 *   - Finish at attempt 6, regardless of how close the player got.
 *
 * Per Dania 2026-05-29 the previous early-finish on ΔE ≤ 4 is gone —
 * any score (bad or excellent) earns the same "final" treatment after
 * the player uses their attempts. No "cleared" framing surfaces in UI.
 *
 * On finish: writes journeyState.cleared[iso] (data-model name retained
 * for backwards-compat; surface label is "final"), bumps streak, then
 * navigates back to Home.
 *
 * The mix dock is the player's currently-active palette (per
 * @afa/game-shell's activePalette slot). v2.0.3: swapping sets in
 * SwapSet actually limits the dock the player sees here.
 */

import { getActivePalette, getFlags } from '@afa/game-shell';
import {
  ColorMatchScreen,
  colorMatchStateForTarget,
  scoreColorMatchState,
  type ColorMatchState,
} from '@afa/mode-color-match';
import { PIGMENTS } from '@afa/paint-data';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MixFeedback } from '../components/MixFeedback';
import { ScoreCard, type ScoreCardRecipePart } from '../components/ScoreCard';
import { targetForDate } from '../data/dailyTargets';
import { todayIso } from '../lib/date';
import { type ClearedDay, loadJourneyState, patchJourneyState } from '../lib/journeyState';
import { colors, radius, space, type as typeTokens } from '../theme';

const MAX_ATTEMPTS = 6;

function dollopsToRecipe(
  dollops: ReadonlyArray<{ pigmentId: string; stamps: number }>,
): ScoreCardRecipePart[] {
  return dollops
    .filter((d) => d.stamps > 0)
    .map((d) => {
      const p = PIGMENTS.find((x) => x.id === d.pigmentId);
      if (p == null) return null;
      return { name: p.name, stamps: d.stamps, hex: p.masstoneHex };
    })
    .filter((p): p is ScoreCardRecipePart => p != null);
}

interface TodaysMixProps {
  onOpenDrawer: () => void;
  onCleared: () => void;
}

export function TodaysMix({ onOpenDrawer, onCleared }: TodaysMixProps) {
  const newScoreUi = useMemo(() => getFlags().newScoreUi, []);
  const iso = todayIso();
  const target = useMemo(() => targetForDate(iso), [iso]);
  // Pass the curated recipe through so the target chip card surfaces the
  // proportions the player should aim for. The hex is the source of truth
  // for scoring; the recipe is a teaching aid.
  const externalTarget = useMemo(
    () => ({
      hex: target.hex,
      recipe: target.recipe.map((p) => ({ pigmentId: p.pigmentId, grams: p.grams })),
      name: target.name,
    }),
    [target.hex, target.recipe, target.name],
  );
  const activePaletteIds = useMemo(() => getActivePalette(), []);

  const journey = loadJourneyState();
  const existingCleared = journey.cleared[iso];

  const [state, setState] = useState<ColorMatchState>(() =>
    colorMatchStateForTarget(externalTarget),
  );

  // Attempt log: hex of every finalized mix this session. Seeded from
  // any prior attempts if the player re-opens TodaysMix mid-day.
  const [attempts, setAttempts] = useState<string[]>(() => existingCleared?.attempts ?? []);
  const [bestDeltaE, setBestDeltaE] = useState<number | null>(
    () => existingCleared?.bestDeltaE ?? null,
  );
  const [bestHex, setBestHex] = useState<string | null>(() => existingCleared?.bestHex ?? null);
  const [bestRecipe, setBestRecipe] = useState<ScoreCardRecipePart[]>([]);
  // `done` = the session ended (6 attempts used). Surface label is
  // "final", never "cleared" (Dania 2026-05-29). Backing journeyState
  // field is still named `cleared` for data-model continuity.
  const [done, setDone] = useState<boolean>(() => existingCleared != null);

  const lastRevealedHexRef = useState<{ hex: string | null }>({ hex: null })[0];

  // Watch state transitions — every time a new finalizeMix lands, capture.
  useEffect(() => {
    if (state.phase !== 'revealed') return;
    if (state.swatchedHex == null) return;
    if (state.swatchedHex === lastRevealedHexRef.hex) return;
    lastRevealedHexRef.hex = state.swatchedHex;

    // After the attempts cap fills the daily is locked, but the player
    // can still mix to improve — each subsequent attempt counts toward
    // the cap and can promote a new "best." We only stop accepting once
    // the hard 6-attempt ceiling is hit.
    if (attempts.length >= MAX_ATTEMPTS) return;

    const score = scoreColorMatchState(state);
    const nextAttempts = [...attempts, state.swatchedHex];
    setAttempts(nextAttempts);

    const isBest = bestDeltaE == null || score.deltaE < bestDeltaE;
    const nextBestDeltaE = isBest ? score.deltaE : bestDeltaE;
    const nextBestHex = isBest ? state.swatchedHex : bestHex;
    if (isBest) {
      setBestDeltaE(nextBestDeltaE);
      setBestHex(nextBestHex);
      setBestRecipe(dollopsToRecipe(state.dollops));
    }

    // Lock-in is automatic now: every revealed attempt writes a partial
    // ClearedDay to journey state so the player can exit at any moment
    // and keep their result. Dania 2026-05-30 — previous behavior only
    // saved at the 6-attempt cap, so nailing the mix at attempt 2 and
    // leaving lost the session. Streak is recomputed each save so it
    // tracks correctly even on a partial session.
    const clearedDay: ClearedDay = {
      bestDeltaE: nextBestDeltaE ?? score.deltaE,
      bestHex: nextBestHex ?? state.swatchedHex,
      attempts: nextAttempts,
    };
    const nextJourney = patchJourneyState({
      cleared: { ...loadJourneyState().cleared, [iso]: clearedDay },
    });
    patchJourneyState({ streak: computeStreak(nextJourney.cleared, iso) });

    // `done` flips at the attempt cap so the MixFeedback caption can
    // read "final" rather than "your best." Pre-cap the player gets
    // the running best caption and the always-on ✓ exit button.
    if (nextAttempts.length >= MAX_ATTEMPTS) {
      setDone(true);
    }
  }, [state, attempts, bestDeltaE, bestHex, done, iso, lastRevealedHexRef]);

  const handleBackToHome = useCallback(() => {
    onCleared();
  }, [onCleared]);

  return (
    <View style={styles.root}>
      <View style={styles.topChrome}>
        <Pressable
          onPress={onOpenDrawer}
          accessibilityRole="button"
          accessibilityLabel="Open menu"
          style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.6 }]}
        >
          <Text style={styles.iconGlyph}>☰</Text>
        </Pressable>
        <View style={styles.attemptDots}>
          {Array.from({ length: MAX_ATTEMPTS }).map((_, i) => {
            const hex = attempts[i];
            return (
              <View
                key={i}
                style={[
                  styles.attemptDot,
                  hex
                    ? { backgroundColor: hex, borderColor: 'transparent' }
                    : { backgroundColor: 'transparent', borderColor: colors.line },
                ]}
              />
            );
          })}
        </View>
      </View>
      <View style={styles.mixSurface}>
        <ColorMatchScreen
          state={state}
          onStateChange={setState}
          onComplete={() => {
            /* Lock-in clear is handled by the attempts-watcher effect. */
          }}
          externalTarget={externalTarget}
          paletteSubsetIds={activePaletteIds}
          allowNewTarget={false}
          hideInternalScoreBadge
        />
      </View>
      {bestHex != null && bestDeltaE != null && (
        // pointerEvents="none" so the bottom-anchored panel doesn't
        // intercept taps on the underlying palette dock.
        //
        // newScoreUi (default ON): slim MixFeedback — big aggregate score
        //   + V/H/T bars + optional hint. No swatches, no recipe (those
        //   live on the chip cards above the canvas, no need to repeat).
        // legacy: the old Pantone-style ScoreCard with swatches + recipe.
        <View style={styles.bestWrap} pointerEvents="none">
          {newScoreUi ? (
            <MixFeedback
              targetHex={target.hex}
              mixHex={bestHex}
              caption={done ? 'final' : 'your best'}
              hint={done ? null : state.hint}
            />
          ) : (
            <ScoreCard
              mixHex={bestHex}
              targetHex={target.hex}
              targetName={target.name}
              caption={done ? 'final' : 'your best'}
              recipe={bestRecipe}
              hint={done ? null : state.hint}
            />
          )}
        </View>
      )}
      {/* Lock-in button: shows the moment the player has a best mix
          (auto-saved per reveal). Tap to head back to Home with the
          current best persisted. Lives well below the in-canvas ↺ reset
          button — at top: 70 it visually overlapped (the canvas's own
          ResetButton sits at top: 18 inside the canvas, ≈ top: 68 in
          root coords once the topChrome is accounted for). Bumped to
          top: 130 so the two icons read as distinct controls. Glyph is
          ✓ ("lock in & leave") rather than ⌂ — clearer intent.
          This eventually moves into the radial menu (docs/plans roadmap). */}
      {bestHex != null && (
        <Pressable
          onPress={handleBackToHome}
          accessibilityRole="button"
          accessibilityLabel={done ? 'Back to home' : 'Lock in and leave'}
          style={({ pressed }) => [styles.homeBtn, pressed && { opacity: 0.6 }]}
        >
          <Text style={styles.homeBtnGlyph}>✓</Text>
        </Pressable>
      )}
    </View>
  );
}

/**
 * Compute the consecutive-day streak ending at `iso`. Walks backwards from
 * iso while the prior day is in `cleared`.
 */
function computeStreak(cleared: Record<string, ClearedDay>, iso: string): number {
  let streak = 0;
  const cursor = new Date(`${iso}T00:00:00`);
  while (true) {
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(
      2,
      '0',
    )}-${String(cursor.getDate()).padStart(2, '0')}`;
    if (cleared[key] == null) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
  topChrome: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.s4,
    paddingTop: space.s3,
    paddingBottom: space.s2,
    backgroundColor: colors.paper,
  },
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  iconGlyph: {
    fontSize: 22,
    color: colors.ink,
    fontWeight: '600',
  },
  attemptDots: {
    flexDirection: 'row',
    gap: 6,
  },
  attemptDot: {
    width: 14,
    height: 14,
    borderRadius: 999,
    borderWidth: 1,
  },
  mixSurface: { flex: 1 },
  bestWrap: {
    position: 'absolute',
    left: space.s4,
    right: space.s4,
    // Sits ABOVE the color-match palette dock (3 rows × 44px swatches
    // + 2 × 8px gaps + label + padding ≈ 180px). Earlier we floated it
    // at `bottom: s4` so it visually covered the palette — even with
    // pointerEvents="none", the swatches were occluded. Lift it clear.
    bottom: 200,
  },
  homeBtn: {
    position: 'absolute',
    top: 130,
    right: 14,
    width: 36,
    height: 36,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  homeBtnGlyph: {
    fontSize: 20,
    color: colors.ink,
    fontWeight: '600',
    lineHeight: 24,
  },
  bannerCta: {
    backgroundColor: colors.accent,
    paddingHorizontal: space.s4,
    paddingVertical: space.s2,
    borderRadius: 999,
  },
  bannerCtaText: {
    color: colors.paper,
    fontWeight: '700',
    fontSize: typeTokens.bodyM,
  },
});
