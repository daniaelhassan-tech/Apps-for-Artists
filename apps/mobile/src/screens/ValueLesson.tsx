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

import {
  ColorMatchScreen,
  colorMatchStateForTarget,
  scoreColorMatchState,
  type ColorMatchState,
} from '@afa/mode-color-match';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, space, type } from '../theme';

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
}

const ROUNDS: readonly Round[] = [
  {
    index: 1,
    name: 'Value · greyscale',
    paletteIds: ['PW6', 'PBk7'],
    // Neutral mid grey — sits where W + Bk actually lands. Earlier
    // #807C76 read as warmer than the two-pigment mix could reach.
    targetHex: '#7D7D7D',
    targetName: 'mid grey',
    prompt: 'Just white and black. Find the middle.',
  },
  {
    index: 2,
    name: 'Value · cool grey',
    paletteIds: ['PW6', 'PBk7', 'PB15:0'],
    targetHex: '#687284',
    targetName: 'cool blue-grey',
    prompt: 'Add Ultramarine. Keep it muted.',
  },
  {
    index: 3,
    name: 'Value · storm',
    paletteIds: ['PW6', 'PBk7', 'PB15:0'],
    targetHex: '#3F4C66',
    targetName: 'deep slate',
    prompt: 'Same three pigments. Less white this time.',
  },
];

interface RoundResult {
  score: number;
  deltaE: number;
  hex: string;
}

export function ValueLesson({ onBack }: ValueLessonProps) {
  const [roundIdx, setRoundIdx] = useState(0);
  const [completed, setCompleted] = useState(false);
  const round = ROUNDS[roundIdx];

  const externalTarget = useMemo(
    () => ({ hex: round.targetHex, recipe: [] as never[] }),
    [round.targetHex],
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
    const s = scoreColorMatchState(state);
    setCurrentRoundBest((prev) => {
      if (prev == null || s.deltaE < prev.deltaE) {
        return { score: s.score, deltaE: s.deltaE, hex: state.swatchedHex! };
      }
      return prev;
    });
  }, [state]);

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
      colorMatchStateForTarget({ hex: ROUNDS[next].targetHex, recipe: [] as never[] }, state),
    );
  };

  const revealed = state.phase === 'revealed';
  const score = revealed ? scoreColorMatchState(state) : null;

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
        <View style={styles.completeBody}>
          <Text style={styles.completeHeadline}>Nicely done.</Text>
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
                      {result
                        ? `${Math.round(result.score)} · ΔE ${result.deltaE.toFixed(1)}`
                        : 'skipped'}
                    </Text>
                  </View>
                  <View style={[styles.resultTargetSwatch, { backgroundColor: r.targetHex }]} />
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
        </View>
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
        />
      </View>

      {revealed && score && (
        <View style={styles.scoreBar}>
          <View>
            <Text style={styles.scoreLabel}>match score</Text>
            <Text style={styles.scoreNumber}>{Math.round(score.score)}</Text>
            <Text style={styles.scoreSub}>ΔE {score.deltaE.toFixed(1)}</Text>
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
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    margin: space.s3,
    padding: space.s3,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.line,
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
