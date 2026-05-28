/*
 * Value lesson — 3-round progression that teaches value mixing.
 *
 *   Round 1: White + Black, target a mid-grey provably mixable from those two.
 *   Round 2: + Ultramarine, target a desaturated blue-grey.
 *   Round 3: + Ultramarine, target a deeper storm/slate.
 *
 * Each round renders ColorMatchScreen with a per-round paletteSubsetIds
 * (so the dock literally cannot contain pigments that don't belong) and a
 * curated externalTarget that's reachable from the round's dock. On
 * `revealed`, the score is surfaced under the canvas; Next advances to the
 * subsequent round, or completes the lesson at round 3.
 *
 * Value Lesson does not contribute to the daily streak — the lesson is a
 * skill artifact, not a daily.
 */

import { hexToLab, labToHex, SubtractiveMixer } from '@afa/color-engine';
import {
  ColorMatchScreen,
  colorMatchStateForTarget,
  type ColorMatchState,
} from '@afa/mode-color-match';
import { PIGMENTS } from '@afa/paint-data';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ScoreCard, type ScoreCardRecipePart } from '../components/ScoreCard';
import { colors, radius, space, type } from '../theme';

/**
 * Map ColorMatchState.dollops → ScoreCard recipe parts. Pigment names +
 * masstone hex come from @afa/paint-data; unknown pigment ids are
 * filtered out rather than rendered as a broken row.
 */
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

/**
 * Value-only score: compares the L* channel of target vs mix and maps the
 * absolute delta to a 0-100 score. Ignores hue and chroma deviation, which
 * is what the lesson is teaching — even when Ultramarine is on the dock,
 * the player is being graded on lightness alone.
 *
 * Curve (linear, slope tuned for painter intuition rather than perceptual
 * JND — at the easel a 5-unit L difference reads as "close, fine tuning")
 *
 *   |ΔL|=0  → 100  (exact)
 *   |ΔL|=2  → 94
 *   |ΔL|=5  → 85   (very close)
 *   |ΔL|=10 → 70   (decent)
 *   |ΔL|=20 → 40   (off but visible direction)
 *   |ΔL|=33 → 1    (far)
 *
 * v2.0.5 used `* 5` which floored a recognizable-but-far attempt at 0 and
 * felt punishing.
 */
function valueScore(targetHex: string, mixHex: string): { score: number; deltaL: number } {
  const t = hexToLab(targetHex);
  const m = hexToLab(mixHex);
  const deltaL = Math.abs(t.L - m.L);
  const score = Math.max(0, Math.min(100, 100 - deltaL * 3));
  return { score, deltaL };
}

interface ValueLessonProps {
  onBack: () => void;
}

interface Round {
  index: number;
  name: string;
  paletteIds: readonly string[];
  targetHex: string;
  targetName: string;
  prompt: string;
  /** Carder-recipe teaching aid surfaced on the target chip card. */
  recipe: ReadonlyArray<{ pigmentId: string; grams: number }>;
}

// The target color for each round is derived from its recipe by running
// it through the same mixer the player's dollops are scored against —
// so a player who follows the recipe exactly lands on the target hex
// and scores 100. Hardcoding the hex (which earlier versions did) meant
// even a perfect recipe-match left a residual ΔL because the displayed
// target diverged from what the mixer actually produces.
const valueMixer = new SubtractiveMixer();
function targetHexForRecipe(recipe: ReadonlyArray<{ pigmentId: string; grams: number }>): string {
  return labToHex(valueMixer.mix(recipe));
}

interface RoundSpec extends Omit<Round, 'targetHex'> {}

const ROUND_SPECS: readonly RoundSpec[] = [
  {
    index: 1,
    name: 'Value · greyscale',
    paletteIds: ['PW6', 'PBk7'],
    targetName: 'mid grey',
    prompt: 'Just white and black. Find the middle.',
    // Carbon Black is strongly tinting — a mid-grey needs lots more
    // white than black by weight.
    recipe: [
      { pigmentId: 'PW6', grams: 3 },
      { pigmentId: 'PBk7', grams: 1 },
    ],
  },
  {
    index: 2,
    name: 'Value · cool grey',
    paletteIds: ['PW6', 'PBk7', 'PB15:0'],
    targetName: 'cool blue-grey',
    prompt: 'Add Ultramarine. Keep it muted.',
    recipe: [
      { pigmentId: 'PW6', grams: 3 },
      { pigmentId: 'PB15:0', grams: 1 },
      { pigmentId: 'PBk7', grams: 1 },
    ],
  },
  {
    index: 3,
    name: 'Value · storm',
    paletteIds: ['PW6', 'PBk7', 'PB15:0'],
    targetName: 'deep slate',
    prompt: 'Same three pigments. Less white this time.',
    recipe: [
      { pigmentId: 'PB15:0', grams: 2 },
      { pigmentId: 'PBk7', grams: 1 },
      { pigmentId: 'PW6', grams: 1 },
    ],
  },
];

const ROUNDS: readonly Round[] = ROUND_SPECS.map((r) => ({
  ...r,
  targetHex: targetHexForRecipe(r.recipe),
}));

interface RoundResult {
  score: number;
  /** |ΔL*| in CIE Lab — value-only distance from target. */
  deltaL: number;
  hex: string;
  /** Recipe at the moment this best was captured — so the player can
      replicate it after a worse re-mix overwrites the chip card. */
  recipe: ScoreCardRecipePart[];
}

export function ValueLesson({ onBack }: ValueLessonProps) {
  const [roundIdx, setRoundIdx] = useState(0);
  const [completed, setCompleted] = useState(false);
  const round = ROUNDS[roundIdx];

  const externalTarget = useMemo(
    () => ({ hex: round.targetHex, recipe: round.recipe }),
    [round.targetHex, round.recipe],
  );

  const [state, setState] = useState<ColorMatchState>(() =>
    colorMatchStateForTarget(externalTarget),
  );

  // Per-round best result. Locked in when the player taps Next; reset
  // when the round changes. Initial null entries are filtered out of the
  // aggregate so a skipped round doesn't drag the average toward zero.
  const [roundResults, setRoundResults] = useState<(RoundResult | null)[]>(() =>
    ROUNDS.map(() => null),
  );
  const [currentRoundBest, setCurrentRoundBest] = useState<RoundResult | null>(null);

  // Track the best mix the player has produced this round. ColorMatchScreen
  // re-mixes update state.swatchedHex each time the player taps Fully Mix
  // again, and the watcher below keeps `currentRoundBest` as the running
  // minimum-ΔE (== max-score) result they've achieved on this round.
  useEffect(() => {
    if (state.phase !== 'revealed' || state.swatchedHex == null) return;
    const s = valueScore(round.targetHex, state.swatchedHex);
    const hex = state.swatchedHex;
    const recipe = dollopsToRecipe(state.dollops);
    setCurrentRoundBest((prev) => {
      if (prev == null || s.deltaL < prev.deltaL) {
        return { score: s.score, deltaL: s.deltaL, hex, recipe };
      }
      return prev;
    });
  }, [state, round.targetHex]);

  const advanceToRound = (next: number) => {
    // Lock the round's best into roundResults before advancing.
    setRoundResults((prev) => {
      const out = [...prev];
      out[roundIdx] = currentRoundBest;
      return out;
    });
    setCurrentRoundBest(null);

    if (next >= ROUNDS.length) {
      setCompleted(true);
      return;
    }
    setRoundIdx(next);
    setState(
      colorMatchStateForTarget({ hex: ROUNDS[next].targetHex, recipe: ROUNDS[next].recipe }, state),
    );
  };

  const revealed = state.phase === 'revealed';
  // The "live" score shown while the round is in progress should reflect
  // the BEST mix this round, not the latest — otherwise re-mixing worse
  // appears to penalize the player. currentRoundBest carries that.
  const liveBest = revealed ? currentRoundBest : null;

  /**
   * Re-enter a specific round from the completion screen so the player
   * can try to beat their prior best. The previous result for that
   * round is preserved as the starting `currentRoundBest` so re-mixes
   * only promote it on improvement, never erase it.
   */
  const retryRound = (idx: number) => {
    setCompleted(false);
    setRoundIdx(idx);
    setCurrentRoundBest(roundResults[idx]);
    setState(
      colorMatchStateForTarget({ hex: ROUNDS[idx].targetHex, recipe: ROUNDS[idx].recipe }, state),
    );
  };

  if (completed) {
    // Aggregate is the mean of completed rounds' scores. Rounds where the
    // player never produced a mix (swatchedHex stayed null and Next was
    // tapped on a null currentRoundBest) are filtered out — they were not
    // attempted, and shouldn't pull the average toward zero.
    const completedResults = roundResults.filter((r): r is RoundResult => r != null);
    const aggregateScore =
      completedResults.length > 0
        ? Math.round(
            completedResults.reduce((sum, r) => sum + r.score, 0) / completedResults.length,
          )
        : null;
    return (
      <View style={styles.root}>
        <View style={styles.topChrome}>
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Back to Practice"
            style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.backBtnText}>← Practice</Text>
          </Pressable>
          <Text style={styles.title}>Value · complete</Text>
        </View>
        <ScrollView contentContainerStyle={styles.completeBody}>
          <Text style={styles.completeHeadline}>Nicely done.</Text>
          <View style={styles.explainerCard}>
            <Text style={styles.explainerHeading}>About value</Text>
            <Text style={styles.explainerBody}>
              Value is how light or dark a color is, independent of hue. Get value right and the
              rest of the painting works — get it wrong and no amount of color correction saves it.
              To reach a target value: start near it (white for light, black for dark), then add
              small steps of the opposite until you land on the right lightness.
            </Text>
          </View>
          {aggregateScore != null && (
            <View style={styles.aggregateCard}>
              <Text style={styles.aggregateLabel}>overall</Text>
              <Text style={styles.aggregateScore}>{aggregateScore}</Text>
              <Text style={styles.aggregateSub}>
                avg across {completedResults.length} of {ROUNDS.length} rounds
              </Text>
            </View>
          )}
          <View style={styles.resultsList}>
            {ROUNDS.map((r, i) => {
              const result = roundResults[i];
              return (
                <View key={r.index} style={styles.resultRow}>
                  <View
                    style={[
                      styles.resultSwatch,
                      result
                        ? { backgroundColor: result.hex }
                        : { backgroundColor: colors.paperWarm, borderColor: colors.line },
                    ]}
                  />
                  <View style={styles.resultText}>
                    <Text style={styles.resultName}>{r.name.replace('Value · ', '')}</Text>
                    <Text style={styles.resultMeta}>
                      {result ? `${Math.round(result.score)}` : 'skipped'}
                    </Text>
                  </View>
                  <View style={[styles.resultTargetSwatch, { backgroundColor: r.targetHex }]} />
                  <Pressable
                    onPress={() => retryRound(i)}
                    accessibilityRole="button"
                    accessibilityLabel={`Retry ${r.name}`}
                    style={({ pressed }) => [styles.retryBtn, pressed && { opacity: 0.6 }]}
                  >
                    <Text style={styles.retryBtnText}>retry</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Back to Practice"
            style={({ pressed }) => [styles.cta, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.ctaText}>Back to Practice</Text>
          </Pressable>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.topChrome}>
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back to Practice"
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.6 }]}
        >
          <Text style={styles.backBtnText}>← Practice</Text>
        </Pressable>
        <Text style={styles.title}>{round.name}</Text>
        <Text style={styles.progress}>
          {round.index} / {ROUNDS.length}
        </Text>
      </View>

      <Text style={styles.prompt}>{round.prompt}</Text>

      <View style={styles.mixSurface}>
        <ColorMatchScreen
          state={state}
          onStateChange={setState}
          onComplete={() => {
            /* Practice doesn't contribute to streak; advance is manual. */
          }}
          externalTarget={externalTarget}
          paletteSubsetIds={round.paletteIds}
          allowNewTarget={false}
          hideInternalScoreBadge
        />
      </View>

      {revealed && liveBest && (
        <View style={styles.scoreBar}>
          <View style={styles.scoreCardWrap}>
            <ScoreCard
              score={liveBest.score}
              deltaLabel="ΔL"
              deltaValue={liveBest.deltaL}
              caption="your best"
              mixHex={liveBest.hex}
              targetHex={round.targetHex}
              recipe={liveBest.recipe}
            />
          </View>
          <Pressable
            onPress={() => advanceToRound(roundIdx + 1)}
            accessibilityRole="button"
            accessibilityLabel={roundIdx + 1 >= ROUNDS.length ? 'Finish' : 'Next round'}
            style={({ pressed }) => [styles.nextBtn, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.nextBtnText}>
              {roundIdx + 1 >= ROUNDS.length ? 'Finish' : 'Next round →'}
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
  topChrome: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s3,
    paddingHorizontal: space.s4,
    paddingTop: space.s3,
    paddingBottom: space.s2,
  },
  backBtn: {
    paddingHorizontal: space.s2,
    paddingVertical: space.s2,
    borderRadius: radius.pill,
  },
  backBtnText: {
    fontSize: type.bodyM,
    color: colors.inkSoft,
    fontWeight: '600',
  },
  title: {
    fontSize: type.displayS,
    fontWeight: '700',
    color: colors.ink,
    flex: 1,
  },
  progress: {
    fontSize: type.caption,
    color: colors.inkQuiet,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  prompt: {
    fontSize: type.bodyM,
    color: colors.inkSoft,
    paddingHorizontal: space.s4,
    paddingBottom: space.s2,
  },
  mixSurface: { flex: 1 },
  scoreBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s3,
    margin: space.s3,
  },
  scoreCardWrap: {
    flex: 1,
  },
  scoreLabel: {
    fontSize: type.caption,
    fontWeight: '700',
    color: colors.inkQuiet,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  scoreNumber: {
    fontSize: type.numL,
    fontWeight: '700',
    color: colors.ink,
    marginTop: 2,
  },
  scoreSub: {
    fontSize: type.bodyS,
    color: colors.inkQuiet,
  },
  nextBtn: {
    backgroundColor: colors.accent,
    paddingHorizontal: space.s4,
    paddingVertical: space.s3,
    borderRadius: 999,
  },
  nextBtnText: {
    color: colors.paper,
    fontSize: type.bodyM,
    fontWeight: '700',
  },
  completeBody: {
    flex: 1,
    padding: space.s5,
    justifyContent: 'center',
  },
  completeHeadline: {
    fontSize: type.displayL,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.5,
    marginBottom: space.s3,
  },
  completeCopy: {
    fontSize: type.bodyM,
    color: colors.inkSoft,
    lineHeight: type.bodyM * 1.5,
    marginBottom: space.s5,
  },
  explainerCard: {
    padding: space.s3,
    borderRadius: radius.card,
    backgroundColor: colors.paperWarm,
    marginBottom: space.s4,
  },
  explainerHeading: {
    fontSize: type.caption,
    fontWeight: '700',
    color: colors.inkQuiet,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: space.s1,
  },
  explainerBody: {
    fontSize: type.bodyS,
    color: colors.inkSoft,
    lineHeight: type.bodyS * 1.5,
  },
  retryBtn: {
    paddingHorizontal: space.s2,
    paddingVertical: space.s1,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    marginLeft: space.s2,
  },
  retryBtnText: {
    fontSize: type.caption,
    color: colors.inkSoft,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  aggregateCard: {
    padding: space.s4,
    borderRadius: radius.card,
    backgroundColor: colors.accent,
    marginBottom: space.s4,
  },
  aggregateLabel: {
    fontSize: type.caption,
    fontWeight: '700',
    color: '#D8DCEC',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  aggregateScore: {
    fontSize: type.displayL,
    fontWeight: '700',
    color: colors.paper,
    letterSpacing: -0.5,
    marginTop: 2,
  },
  aggregateSub: {
    fontSize: type.bodyS,
    color: '#D8DCEC',
    marginTop: 2,
  },
  resultsList: {
    gap: space.s2,
    marginBottom: space.s5,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s3,
    backgroundColor: '#FFFFFF',
    padding: space.s3,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.lineSoft,
  },
  resultSwatch: {
    width: 36,
    height: 36,
    borderRadius: radius.swatchCard,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  resultText: { flex: 1 },
  resultName: {
    fontSize: type.bodyM,
    fontWeight: '600',
    color: colors.ink,
  },
  resultMeta: {
    fontSize: type.bodyS,
    color: colors.inkQuiet,
    marginTop: 2,
  },
  resultTargetSwatch: {
    width: 28,
    height: 28,
    borderRadius: radius.swatchCard,
    borderWidth: 1,
    borderColor: colors.line,
  },
  cta: {
    backgroundColor: colors.accent,
    paddingHorizontal: space.s5,
    paddingVertical: space.s3,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  ctaText: {
    color: colors.paper,
    fontSize: type.bodyM,
    fontWeight: '700',
  },
});
