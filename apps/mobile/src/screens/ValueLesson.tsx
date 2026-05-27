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
import { useMemo, useState } from 'react';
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
    targetHex: '#807C76',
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

  const advanceToRound = (next: number) => {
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
          <Text style={styles.completeCopy}>
            Three rounds of value mixing. Hue practice is coming soon — for now keep the daily mix
            going.
          </Text>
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
