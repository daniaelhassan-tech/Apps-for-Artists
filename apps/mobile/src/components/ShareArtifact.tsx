/*
 * ShareArtifact — the visual rendered into the share PNG.
 *
 * Layout:
 *   ┌────────────────────────────────────────────┐
 *   │ Ultramarine        ●●●●●● 14 day streak    │
 *   │                                            │
 *   │           ┌────┐ ┌────┐                    │ <- big proud score
 *   │           │ 92 │                           │
 *   │           └────┘                           │
 *   │  ── ── ──  V 94 · H 92 · T 88  ── ── ──    │ <- axis tally
 *   │                                            │
 *   │  ┌──────────────┐   ┌──────────────┐       │ <- two paint-store cards
 *   │  │              │   │              │       │
 *   │  │  Sky         │   │  Cool Slate  │       │
 *   │  └──────────────┘   └──────────────┘       │
 *   │  ● 5× Titanium      ● 6× Titanium White    │
 *   │  ● 1× Phthalo Blue  ● 1× Phthalo Blue      │
 *   │                                            │
 *   │  my swatches  ▢ ▢ ▢ ▢ ▢ ▢                  │ <- 6 attempts
 *   │  play.ultramarine                          │
 *   └────────────────────────────────────────────┘
 *
 * Per Dania 2026-05-29: hex codes removed, "target / your mix" labels
 * removed, "Sky · cleared" caption removed. Named-color match is the
 * label under each swatch — target uses the curated daily-target name;
 * mix uses nameForHex against the catalog (blank if no match within ΔE).
 *
 * Each card shows ITS OWN recipe — the target's curated recipe on the
 * left, the player's actual recipe on the right. The previous version
 * mixed both under a single block, which Dania flagged as confusing.
 *
 * Designed at ~360px wide; scales up via view-shot to the final PNG.
 */

import { axisScores, deltaE2000, hexToLab, nameForHex, scoreFromDeltaE } from '@afa/color-engine';
import { PIGMENTS } from '@afa/paint-data';
import { forwardRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, space, type } from '../theme';

export interface ShareRecipePart {
  /** Display name (e.g. "Titanium White"). */
  name: string;
  /** Integer count — stamps for the player's mix, grams for the curated target. */
  stamps: number;
  /** Pigment masstone hex — drives the bullet color. */
  hex: string;
}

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
  /** Hex of the player's best mix (the one promoted to the share artifact). */
  bestHex: string;
  /**
   * The recipe behind `bestHex`. Optional — if a player re-opens the
   * cleared modal on a day they cleared in a previous session, we may
   * not have the recipe locally; the right card just shows its swatch
   * + (optional) named match in that case.
   */
  bestRecipe?: ReadonlyArray<ShareRecipePart>;
}

// Catalog ΔE under which a hex is allowed to claim a real paint name.
// Tighter than the in-canvas chip threshold (2.5) so the share card
// only stamps a name when it's genuinely the named color.
const NAME_THRESHOLD = 3;

function targetRecipeParts(
  recipe: ReadonlyArray<{ pigmentId: string; grams: number }>,
): ShareRecipePart[] {
  return recipe
    .map((part) => {
      const p = PIGMENTS.find((x) => x.id === part.pigmentId);
      if (p == null) return null;
      return { name: p.name, stamps: part.grams, hex: p.masstoneHex };
    })
    .filter((p): p is ShareRecipePart => p != null);
}

function nameForMixHex(hex: string): string {
  const match = nameForHex(hex, { maxDeltaE: NAME_THRESHOLD });
  return match ?? '';
}

export const ShareArtifact = forwardRef<View, ShareArtifactProps>(function ShareArtifact(
  { dateLabel, streak, target, attempts, bestHex, bestRecipe },
  ref,
) {
  const targetLab = hexToLab(target.hex);
  const mixLab = hexToLab(bestHex);
  const overall = Math.round(scoreFromDeltaE(deltaE2000(targetLab, mixLab)));
  const axes = axisScores(targetLab, mixLab);

  const mixName = nameForMixHex(bestHex);
  const targetParts = targetRecipeParts(target.recipe);

  return (
    <View ref={ref} collapsable={false} style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.brand}>Ultramarine</Text>
        <Text style={styles.streakLabel}>
          {streak} day{streak === 1 ? '' : 's'}
        </Text>
      </View>

      <View style={styles.scoreBlock}>
        <Text style={styles.scoreNumber}>{overall}</Text>
        <Text style={styles.scoreCaption}>
          V {Math.round(axes.value)} · H {Math.round(axes.hue)} · T {Math.round(axes.temperature)}
        </Text>
      </View>

      <View style={styles.cardRow}>
        {/* Target card */}
        <View style={styles.swatchCard}>
          <View style={[styles.swatch, { backgroundColor: target.hex }]} />
          <Text style={styles.swatchName}>{target.name}</Text>
          <View style={styles.recipeList}>
            {targetParts.map((part, i) => (
              <View key={`t-${i}`} style={styles.recipeRow}>
                <View style={[styles.recipeBullet, { backgroundColor: part.hex }]} />
                <Text style={styles.recipeText}>
                  {part.stamps}× {part.name}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* Your mix card */}
        <View style={styles.swatchCard}>
          <View style={[styles.swatch, { backgroundColor: bestHex }]} />
          {mixName.length > 0 && <Text style={styles.swatchName}>{mixName}</Text>}
          <View style={styles.recipeList}>
            {(bestRecipe ?? []).map((part, i) => (
              <View key={`m-${i}`} style={styles.recipeRow}>
                <View style={[styles.recipeBullet, { backgroundColor: part.hex }]} />
                <Text style={styles.recipeText}>
                  {part.stamps}× {part.name}
                </Text>
              </View>
            ))}
          </View>
        </View>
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

      <Text style={styles.footer}>{dateLabel} · play.ultramarine</Text>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    width: 360,
    backgroundColor: colors.paper,
    padding: space.s4,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.line,
    gap: space.s3,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  brand: {
    fontSize: type.displayS,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.3,
  },
  streakLabel: {
    fontSize: type.caption,
    fontWeight: '700',
    color: colors.inkQuiet,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  scoreBlock: {
    alignItems: 'center',
    paddingVertical: space.s2,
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
  cardRow: {
    flexDirection: 'row',
    gap: space.s3,
  },
  swatchCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 4,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.s2,
    gap: space.s2,
  },
  swatch: {
    width: '100%',
    height: 80,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.08)',
  },
  swatchName: {
    fontSize: type.bodyM,
    fontWeight: '700',
    color: colors.ink,
    fontStyle: 'italic',
  },
  recipeList: {
    gap: 2,
  },
  recipeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s2,
  },
  recipeBullet: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.15)',
  },
  recipeText: {
    fontSize: type.bodyS,
    color: colors.inkSoft,
  },
  stripWrap: {
    marginTop: space.s2,
  },
  stripLabel: {
    fontSize: type.caption,
    fontWeight: '700',
    color: colors.inkQuiet,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: space.s2,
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
  footer: {
    fontSize: type.caption,
    color: colors.inkQuiet,
    textAlign: 'center',
    letterSpacing: 0.5,
    marginTop: space.s1,
  },
});
