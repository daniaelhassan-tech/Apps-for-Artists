/*
 * ShareArtifact — the visual rendered into the share PNG.
 *
 * Layout (per Dania 2026-05-29 — single-target version):
 *   ┌──────────────────────────────────────────────┐
 *   │                                              │
 *   │              ULTRAMARINE                     │ <- wordmark in accent blue
 *   │                                              │
 *   │                  94                          │ <- big proud score
 *   │            V 95 · H 97 · T 91                │ <- axis tally
 *   │                                              │
 *   │            ┌─────────────┐                   │
 *   │            │             │                   │ <- single target swatch
 *   │            │  (target)   │                   │
 *   │            └─────────────┘                   │
 *   │                Sky                           │ <- target name
 *   │   5× Titanium White · 1× Phthalo Blue        │ <- target recipe (inline)
 *   │                                              │
 *   │  my swatches  ▢ ▢ ▢ ▢ ▢ ▢                    │ <- 6 attempts
 *   │  ████████░░░░░░░░░ 14 day streak             │ <- streak smear (inside)
 *   │                                              │
 *   │  2026-05-29 · play.ultramarine               │
 *   └──────────────────────────────────────────────┘
 *
 * Designed at ~360px wide; scales up via view-shot to the final PNG.
 */

import { axisScores, deltaE2000, hexToLab, scoreFromDeltaE } from '@afa/color-engine';
import { PIGMENTS } from '@afa/paint-data';
import { forwardRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { StreakSmear } from './StreakSmear';
import { colors, radius, space, type } from '../theme';

interface ShareArtifactProps {
  dateLabel: string;
  streak: number;
  target: {
    name: string;
    hex: string;
    /** Curated recipe as pigmentId + grams (from dailyTargets). */
    recipe: ReadonlyArray<{ pigmentId: string; grams: number }>;
  };
  /** All up-to-six attempt hexes, oldest first. */
  attempts: readonly string[];
  /** Hex of the player's best mix (highlighted in the strip). */
  bestHex: string;
}

function recipeInline(recipe: ReadonlyArray<{ pigmentId: string; grams: number }>): string {
  return recipe
    .map((part) => {
      const p = PIGMENTS.find((x) => x.id === part.pigmentId);
      if (p == null) return null;
      return `${part.grams}× ${p.name}`;
    })
    .filter((s): s is string => s != null)
    .join(' · ');
}

export const ShareArtifact = forwardRef<View, ShareArtifactProps>(function ShareArtifact(
  { dateLabel, streak, target, attempts, bestHex },
  ref,
) {
  const targetLab = hexToLab(target.hex);
  const mixLab = hexToLab(bestHex);
  const overall = Math.round(scoreFromDeltaE(deltaE2000(targetLab, mixLab)));
  const axes = axisScores(targetLab, mixLab);
  const recipeText = recipeInline(target.recipe);

  return (
    <View ref={ref} collapsable={false} style={styles.card}>
      <View style={styles.brandRow}>
        <Text style={styles.brand}>Ultramarine</Text>
      </View>

      <View style={styles.scoreBlock}>
        <Text style={styles.scoreNumber}>{overall}</Text>
        <Text style={styles.scoreCaption}>
          V {Math.round(axes.value)} · H {Math.round(axes.hue)} · T {Math.round(axes.temperature)}
        </Text>
      </View>

      <View style={styles.targetBlock}>
        <View style={[styles.targetSwatch, { backgroundColor: target.hex }]} />
        <Text style={styles.targetName}>{target.name}</Text>
        {recipeText.length > 0 && <Text style={styles.targetRecipe}>{recipeText}</Text>}
      </View>

      <View style={styles.stripWrap}>
        <Text style={styles.stripLabel}>my swatches</Text>
        <View style={styles.strip}>
          {Array.from({ length: 6 }).map((_, i) => {
            const hex = attempts[i];
            const isBest = hex != null && hex === bestHex;
            return (
              <View
                key={i}
                style={[
                  styles.stripSlot,
                  hex
                    ? { backgroundColor: hex, borderColor: 'transparent' }
                    : { backgroundColor: colors.paperWarm, borderColor: colors.line },
                  isBest && styles.stripSlotBest,
                ]}
              />
            );
          })}
        </View>
      </View>

      <View style={styles.streakWrap}>
        <StreakSmear streak={streak} height={8} />
      </View>

      <Text style={styles.footer}>{dateLabel} · play.ultramarine</Text>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    width: 360,
    backgroundColor: colors.paper,
    padding: space.s5,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.line,
    gap: space.s4,
  },
  brandRow: {
    alignItems: 'center',
  },
  brand: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    color: colors.accent,
  },
  scoreBlock: {
    alignItems: 'center',
  },
  scoreNumber: {
    fontSize: 88,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -2,
    lineHeight: 92,
  },
  scoreCaption: {
    fontSize: type.caption,
    fontWeight: '700',
    color: colors.inkQuiet,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginTop: 2,
  },
  targetBlock: {
    alignItems: 'center',
    gap: space.s2,
  },
  targetSwatch: {
    width: 200,
    height: 200,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.08)',
  },
  targetName: {
    fontSize: 17,
    fontWeight: '700',
    fontStyle: 'italic',
    color: colors.ink,
    marginTop: space.s1,
  },
  targetRecipe: {
    fontSize: type.bodyS,
    color: colors.inkSoft,
    textAlign: 'center',
  },
  stripWrap: {
    gap: space.s2,
  },
  stripLabel: {
    fontSize: type.caption,
    fontWeight: '700',
    color: colors.inkQuiet,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  strip: {
    flexDirection: 'row',
    gap: space.s2,
  },
  stripSlot: {
    flex: 1,
    height: 36,
    borderRadius: radius.swatchCard,
    borderWidth: 1,
  },
  stripSlotBest: {
    borderColor: colors.accent,
    borderWidth: 2,
  },
  streakWrap: {
    marginTop: space.s1,
  },
  footer: {
    fontSize: type.caption,
    color: colors.inkQuiet,
    textAlign: 'center',
    letterSpacing: 0.5,
  },
});
