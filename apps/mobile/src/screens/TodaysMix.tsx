/*
 * Today's Mix — wraps ColorMatchScreen with the lock-in attempt model.
 *
 * Injects:
 *   - Today's curated target (date-keyed via dailyTargets.ts).
 *   - Attempt tracking (up to 6).
 *   - Auto-clear when ΔE ≤ 4 OR attempts === 6.
 *
 * On clear: writes journeyState.cleared[iso], bumps streak (if the
 * previous day was also cleared or this is the first clear ever), then
 * navigates back to Home so the inline cleared card surfaces.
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
const AUTO_CLEAR_DELTAE = 4;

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
  const [cleared, setCleared] = useState<boolean>(() => existingCleared != null);

  const lastRevealedHexRef = useState<{ hex: string | null }>({ hex: null })[0];

  // Watch state transitions — every time a new finalizeMix lands, capture.
  useEffect(() => {
    if (state.phase !== 'revealed') return;
    if (state.swatchedHex == null) return;
    if (state.swatchedHex === lastRevealedHexRef.hex) return;
    lastRevealedHexRef.hex = state.swatchedHex;

    // After cleared the daily is recorded, but the player can still
    // mix to improve — each subsequent attempt counts toward the cap
    // and can promote a new "best." We only stop accepting once the
    // hard 6-attempt ceiling is hit.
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

    const shouldClear = score.deltaE <= AUTO_CLEAR_DELTAE || nextAttempts.length >= MAX_ATTEMPTS;
    if (shouldClear) {
      const clearedDay: ClearedDay = {
        bestDeltaE: nextBestDeltaE ?? score.deltaE,
        bestHex: nextBestHex ?? state.swatchedHex,
        attempts: nextAttempts,
      };
      const nextJourney = patchJourneyState({
        cleared: { ...loadJourneyState().cleared, [iso]: clearedDay },
      });
      patchJourneyState({ streak: computeStreak(nextJourney.cleared, iso) });
      setCleared(true);
    }
  }, [state, attempts, bestDeltaE, bestHex, cleared, iso, lastRevealedHexRef]);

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
              caption={cleared ? 'cleared' : 'your best'}
              hint={cleared ? null : state.hint}
            />
          ) : (
            <ScoreCard
              mixHex={bestHex}
              targetHex={target.hex}
              targetName={target.name}
              caption={cleared ? 'cleared' : 'your best'}
              recipe={bestRecipe}
              hint={cleared ? null : state.hint}
            />
          )}
        </View>
      )}
      {/* House button: appears once cleared. Sits just below the in-canvas
          ↺ reset (top: 18, right: 14) at top: 70 so it doesn't cover the
          palette dock. This eventually moves into the radial menu — see
          the docs/plans roadmap. */}
      {cleared && (
        <Pressable
          onPress={handleBackToHome}
          accessibilityRole="button"
          accessibilityLabel="Back to home"
          style={({ pressed }) => [styles.homeBtn, pressed && { opacity: 0.6 }]}
        >
          <Text style={styles.homeBtnGlyph}>⌂</Text>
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
    top: 70,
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
