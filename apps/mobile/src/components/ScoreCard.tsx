/*
 * ScoreCard — Pantone-style paint-store card for displaying a mix result.
 *
 * Layout:
 *
 *   ┌──────────────────────────────────────────────┐
 *   │ ╭───────────────╮   ╭───────────────╮         │ <- two paint-store swatch
 *   │ │   target      │   │   your mix    │         │    rectangles, code under each
 *   │ ╰───────────────╯   ╰───────────────╯         │
 *   │ #B8C5DD              #A8B2C8                  │
 *   │                                              │
 *   │ NAME · your best                              │ <- caption + display name
 *   │                                              │
 *   │ value        ████████░  87                    │ <- per-axis 0-100 bars
 *   │ hue          █████████░ 92                    │    (replaces the opaque ΔE)
 *   │ temperature  ██████░░░░ 65                    │
 *   │                                              │
 *   │ Lighter.                                      │ <- optional directional hint
 *   │ ─────────────────                             │
 *   │ ● 5× Titanium White                           │
 *   │ ● 1× Phthalo Blue (warm)                      │
 *   └──────────────────────────────────────────────┘
 *      (paper-edge double shadow)
 *
 * Chrome: warm paper (colors.paper) with a thin border + double drop shadow
 * to evoke a Pantone card on a tabletop. Small radius (3px) — Pantone cards
 * are basically square. Swatches are clean rectangles with thin borders
 * and the hex code printed below in mono — paint-store reference card.
 *
 * Used by TodaysMix (running best across attempts) and ValueLesson (per-
 * round value-only score). For value-only contexts pass `valueOnly` to
 * hide the hue + temperature rows.
 */

import { axisScores, hexToLab } from '@afa/color-engine';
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
  /** Hex of the player's current best mix (right swatch). */
  mixHex: string;
  /** Hex of the target color (left swatch). */
  targetHex: string;
  /** Display name of the target ("Sky", "Burnt sienna"…). Shown above the bars. */
  targetName?: string;
  /** Optional sub-headline ("your best", "cleared", "round 2 of 3"…). */
  caption?: string;
  /**
   * When true, only the Value bar renders. Used by ValueLesson which is
   * teaching value isolation — hue + temperature would be off-topic.
   */
  valueOnly?: boolean;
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

function ScoreBar({ label, value }: { label: string; value: number }) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <View style={styles.barRow}>
      <Text style={styles.barLabel}>{label}</Text>
      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width: `${pct}%` }]} />
      </View>
      <Text style={styles.barValue}>{pct}</Text>
    </View>
  );
}

export function ScoreCard({
  mixHex,
  targetHex,
  targetName,
  caption,
  valueOnly = false,
  recipe,
  hint,
}: ScoreCardProps) {
  const axes = axisScores(hexToLab(targetHex), hexToLab(mixHex));
  const captionLine = [targetName, caption].filter((s) => s != null && s.length > 0).join(' · ');
  return (
    <View style={styles.cardOuter}>
      <View style={styles.card}>
        {/* Two paint-store swatch rectangles with hex codes beneath. */}
        <View style={styles.swatchRow}>
          <View style={styles.swatchCell}>
            <View
              style={[styles.swatch, { backgroundColor: targetHex }]}
              accessibilityLabel={`target ${targetHex}`}
            />
            <Text style={styles.swatchLabel}>target</Text>
            <Text style={styles.swatchHex}>{targetHex.toUpperCase()}</Text>
          </View>
          <View style={styles.swatchCell}>
            <View
              style={[styles.swatch, { backgroundColor: mixHex }]}
              accessibilityLabel={`your mix ${mixHex}`}
            />
            <Text style={styles.swatchLabel}>your mix</Text>
            <Text style={styles.swatchHex}>{mixHex.toUpperCase()}</Text>
          </View>
        </View>

        {captionLine.length > 0 && <Text style={styles.caption}>{captionLine}</Text>}

        <View style={styles.bars}>
          <ScoreBar label="value" value={axes.value} />
          {!valueOnly && <ScoreBar label="hue" value={axes.hue} />}
          {!valueOnly && <ScoreBar label="temp" value={axes.temperature} />}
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
    </View>
  );
}

const SWATCH_HEIGHT = 70;
const BAR_HEIGHT = 6;
const BAR_LABEL_WIDTH = 56;

const styles = StyleSheet.create({
  // Outer wrapper holds the second drop shadow — gives the Pantone-card
  // "paper sitting on a paper" feel without the shadows looking heavy.
  cardOuter: {
    borderRadius: 4,
    backgroundColor: 'transparent',
    shadowColor: '#1A1A18',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  card: {
    backgroundColor: colors.paper,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.s3,
    gap: space.s3,
    // Crisper near-edge shadow stacked under the soft outer shadow.
    shadowColor: '#1A1A18',
    shadowOpacity: 0.1,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
  },
  swatchRow: {
    flexDirection: 'row',
    gap: space.s2,
  },
  swatchCell: {
    flex: 1,
  },
  swatch: {
    width: '100%',
    height: SWATCH_HEIGHT,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.08)',
  },
  swatchLabel: {
    fontSize: type.caption,
    fontWeight: '700',
    color: colors.inkQuiet,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginTop: space.s2,
  },
  swatchHex: {
    fontSize: type.bodyS,
    color: colors.inkSoft,
    fontVariant: ['tabular-nums'],
    marginTop: 1,
  },
  caption: {
    fontSize: type.caption,
    fontWeight: '700',
    color: colors.inkQuiet,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  bars: {
    gap: space.s2,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s2,
  },
  barLabel: {
    width: BAR_LABEL_WIDTH,
    fontSize: type.caption,
    fontWeight: '700',
    color: colors.inkSoft,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  barTrack: {
    flex: 1,
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
    backgroundColor: colors.paperWarm,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    backgroundColor: colors.ink,
    borderRadius: BAR_HEIGHT / 2,
  },
  barValue: {
    width: 28,
    fontSize: type.bodyS,
    fontWeight: '700',
    color: colors.ink,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  hintText: {
    fontSize: type.bodyS,
    fontStyle: 'italic',
    color: colors.inkSoft,
    lineHeight: type.bodyS * 1.4,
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
});

// `radius` import retained only because the file is widely consumed; keep
// shape stable. (Token kept in theme; not currently used here.)
void radius;
