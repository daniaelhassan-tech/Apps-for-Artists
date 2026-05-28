/*
 * ScoreCard — the unified score-display visual used wherever a mix gets
 * scored: TodaysMix (running best across attempts, becomes the shareable
 * artifact on clear), ValueLesson (per-round value-only score).
 *
 * Composition: target+mix swatches side by side, big numeric score, ΔE
 * (or "ΔL" for value-only) caption, optional sub-line. Lays out tight so
 * it fits as a bottom card without crowding the canvas above.
 */

import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, space, type } from '../theme';

export interface ScoreCardRecipePart {
  /** Pigment display name (e.g. "Titanium White"). */
  name: string;
  /** Number of dollops (stamps) of this pigment in the mix. */
  stamps: number;
  /** Pigment masstone hex — drives the bullet color. */
  hex: string;
}

export interface ScoreCardProps {
  /** 0-100 numeric score. */
  score: number;
  /** Distance label — "ΔE" for full color matching, "ΔL" for value-only. */
  deltaLabel?: string;
  /** Distance numeric value to render under the score. */
  deltaValue?: number;
  /** Optional sub-headline ("your best", "almost", "round 2 of 3"…). */
  caption?: string;
  /** Hex of the player's current best mix (right swatch). */
  mixHex: string;
  /** Hex of the target color (left swatch). */
  targetHex: string;
  /**
   * Optional recipe of the player's *best* mix — rendered as a small
   * pigment-by-pigment list so the player can replicate it after a worse
   * re-mix overwrites the chip card above. Omitting it hides the list.
   */
  recipe?: ReadonlyArray<ScoreCardRecipePart>;
  /**
   * Optional directional hint for the next attempt — "Try warmer",
   * "Add a touch more white", etc. Surfaced under the score so the
   * player has a recipe-side note while iterating.
   */
  hint?: string | null;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/**
 * Reduce raw stamp counts to a minimal-integer ratio so the recipe reads
 * as "1× / 1×" not "10× / 10×". Mirrors the reduction logic on the target
 * chip card so the player's recipe and the target recipe display in the
 * same units.
 *
 *   1. Round to ints (defensive; stamps are integers, but the type is loose).
 *   2. Divide by the GCD across all parts.
 *   3. If any part still exceeds 9, scale down and round.
 */
function reduceRecipeParts(parts: ReadonlyArray<ScoreCardRecipePart>): ScoreCardRecipePart[] {
  if (parts.length === 0) return [];
  const ints = parts.map((p) => Math.max(1, Math.round(p.stamps)));
  const g = ints.reduce((acc, n) => gcd(acc, n), ints[0]!);
  let reduced = ints.map((n) => Math.max(1, Math.round(n / g)));
  const maxPart = Math.max(...reduced);
  if (maxPart > 9) {
    const scale = 9 / maxPart;
    reduced = reduced.map((p) => Math.max(1, Math.round(p * scale)));
  }
  return parts.map((p, i) => ({ ...p, stamps: reduced[i]! }));
}

export function ScoreCard({
  score,
  deltaLabel = 'ΔE',
  deltaValue,
  caption,
  mixHex,
  targetHex,
  recipe,
  hint,
}: ScoreCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={styles.swatchPair}>
          <View
            style={[styles.swatch, { backgroundColor: targetHex }]}
            accessibilityLabel="target"
          />
          <View
            style={[styles.swatch, { backgroundColor: mixHex }]}
            accessibilityLabel="your best"
          />
        </View>
        <View style={styles.numbers}>
          {caption != null && <Text style={styles.caption}>{caption}</Text>}
          <Text style={styles.scoreNumber}>{Math.round(score)}</Text>
          {deltaValue != null && (
            <Text style={styles.deltaText}>
              {deltaLabel} {deltaValue.toFixed(1)}
            </Text>
          )}
        </View>
      </View>
      {hint != null && hint.length > 0 && <Text style={styles.hintText}>{hint}</Text>}
      {recipe != null && recipe.length > 0 && (
        <View style={styles.recipeList}>
          {reduceRecipeParts(recipe).map((part, i) => (
            <View key={`${part.name}-${i}`} style={styles.recipeRow}>
              <View style={[styles.recipeBullet, { backgroundColor: part.hex }]} />
              <Text style={styles.recipeText}>
                {part.stamps}× {part.name}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    padding: space.s3,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.line,
    gap: space.s2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s3,
  },
  recipeList: {
    gap: 2,
    paddingTop: space.s2,
    borderTopWidth: 1,
    borderTopColor: colors.lineSoft,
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
  swatchPair: {
    flexDirection: 'row',
    gap: 4,
  },
  swatch: {
    width: 44,
    height: 44,
    borderRadius: radius.swatchCard,
    borderWidth: 1,
    borderColor: colors.line,
  },
  numbers: {
    flex: 1,
  },
  caption: {
    fontSize: type.caption,
    fontWeight: '700',
    color: colors.inkQuiet,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  scoreNumber: {
    fontSize: type.displayM,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.3,
    lineHeight: type.displayM,
  },
  deltaText: {
    fontSize: type.bodyS,
    color: colors.inkQuiet,
    marginTop: 2,
  },
  hintText: {
    fontSize: type.bodyS,
    fontStyle: 'italic',
    color: colors.inkSoft,
    lineHeight: type.bodyS * 1.4,
  },
});
