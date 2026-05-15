/*
 * Color-match mode UI. Composes:
 *  - @afa/fluid-engine  — <FluidCanvas> renders the wet paint surface
 *  - @afa/color-engine  — target generation, ΔE2000 scoring (via state.ts)
 *  - @afa/paint-data    — pigment palette (via palette.ts)
 *  - @afa/game-shell    — GameMode contract (state/score plumbing)
 *
 * Layout:
 *   ┌────────────────────────────┐
 *   │  target     [#XYZ]   score │   header (target swatch + live score)
 *   ├────────────────────────────┤
 *   │                            │
 *   │       <FluidCanvas>        │   paint area (touch to deposit)
 *   │                            │
 *   ├────────────────────────────┤
 *   │  ●  ●  ●  ●  ●  ●          │   palette swatches
 *   │  [new target]  [clear]     │   actions
 *   └────────────────────────────┘
 */

import { FluidCanvas, type FluidEngineHandle } from '@afa/fluid-engine';
import type { GameModeProps } from '@afa/game-shell';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { PALETTE, type Swatch } from './palette';
import {
  clearRecipe,
  depositPigment,
  newTarget,
  scoreState,
  type ColorMatchScore,
  type ColorMatchState,
} from './state';

// One splat ≈ this many grams of pigment in the analytical recipe. Tuned so
// a normal stroke of ~30 splats deposits a recipe in the 1–5g range that
// pickRandomAchievableTarget's targets are generated from.
const GRAMS_PER_SPLAT = 0.05;

export function ColorMatchScreen({
  state,
  onStateChange,
}: GameModeProps<ColorMatchState, ColorMatchScore>) {
  const engineRef = useRef<FluidEngineHandle>(null);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const pigmentIdsRef = useRef<number[]>([]);
  const dimsRef = useRef({ width: 1, height: 1 });
  const prevRef = useRef<{ x: number; y: number; has: boolean }>({ x: 0, y: 0, has: false });

  // Keep selection in a ref so the gesture callbacks see latest without
  // re-creating the Gesture object each render.
  const selectedRef = useRef(selectedIdx);
  selectedRef.current = selectedIdx;

  // The state ref is needed because gesture worklets capture by value;
  // we need to read the LATEST state inside onUpdate to deposit correctly.
  const stateRef = useRef(state);
  stateRef.current = state;

  const onEngineReady = useCallback(() => {
    const engine = engineRef.current;
    if (engine == null) return;
    pigmentIdsRef.current = PALETTE.map((s) => engine.registerPigment(s.color));
  }, []);

  const onCanvasLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) dimsRef.current = { width, height };
  }, []);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .minDistance(0)
        .onBegin((e) => {
          const { width, height } = dimsRef.current;
          prevRef.current = { x: e.x / width, y: e.y / height, has: true };
        })
        .onUpdate((e) => {
          const engine = engineRef.current;
          if (engine == null) return;
          const { width, height } = dimsRef.current;
          const x = e.x / width;
          const y = e.y / height;
          const idx = selectedRef.current;
          const pigId = pigmentIdsRef.current[idx];
          const swatch = PALETTE[idx];
          if (pigId == null || swatch == null) return;
          const prev = prevRef.current;
          if (prev.has) {
            engine.splatPigmentSegment(prev.x, prev.y, x, y, pigId);
          } else {
            engine.splatPigment({ x, y, dx: 0, dy: 0, pigmentId: pigId });
          }
          prevRef.current = { x, y, has: true };
          onStateChange(depositPigment(stateRef.current, swatch.id, GRAMS_PER_SPLAT));
        })
        .onFinalize(() => {
          prevRef.current = { x: 0, y: 0, has: false };
        }),
    [onStateChange],
  );

  const score = useMemo(() => scoreState(state), [state]);

  const handleNewTarget = useCallback(() => {
    engineRef.current?.clear();
    onStateChange(newTarget(state, Math.floor(Math.random() * 0x7fffffff)));
  }, [onStateChange, state]);

  const handleClear = useCallback(() => {
    engineRef.current?.clear();
    onStateChange(clearRecipe(state));
  }, [onStateChange, state]);

  // First-mount: if the engine.clear ref was missed, no harm — clearing the
  // recipe alone is fine. The fluid canvas is empty on cold load anyway.
  useEffect(() => {
    if (Object.keys(state.recipe).length === 0) engineRef.current?.clear();
    // We intentionally only react to targetHex changes, not recipe changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.targetHex]);

  return (
    <View style={styles.root}>
      <Header targetHex={state.targetHex} score={score} />
      <View style={styles.canvasArea} onLayout={onCanvasLayout}>
        <GestureDetector gesture={pan}>
          <View style={styles.canvasFill}>
            <FluidCanvas ref={engineRef} onReady={onEngineReady} style={styles.canvasFill} />
          </View>
        </GestureDetector>
      </View>
      <Palette selectedIdx={selectedIdx} onSelect={setSelectedIdx} />
      <View style={styles.actions}>
        <Pressable style={styles.actionBtn} onPress={handleNewTarget}>
          <Text style={styles.actionText}>new target</Text>
        </Pressable>
        <Pressable style={styles.actionBtn} onPress={handleClear}>
          <Text style={styles.actionText}>clear</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Header({ targetHex, score }: { targetHex: string; score: ColorMatchScore }) {
  return (
    <View style={styles.header}>
      <View style={styles.labeledSwatch}>
        <Text style={styles.label}>target</Text>
        <View style={[styles.swatch, { backgroundColor: targetHex }]} />
        <Text style={styles.hex}>{targetHex}</Text>
      </View>
      <View style={styles.labeledSwatch}>
        <Text style={styles.label}>your mix</Text>
        <View style={[styles.swatch, { backgroundColor: score.mixedHex }]} />
        <Text style={styles.hex}>{score.mixedHex}</Text>
      </View>
      <View style={styles.scoreBlock}>
        <Text style={styles.scoreValue}>{Math.round(score.score)}</Text>
        <Text style={styles.scoreLabel}>ΔE {score.deltaE.toFixed(1)}</Text>
      </View>
    </View>
  );
}

function Palette({
  selectedIdx,
  onSelect,
}: {
  selectedIdx: number;
  onSelect: (idx: number) => void;
}) {
  return (
    <View style={styles.palette}>
      {PALETTE.map((swatch: Swatch, idx) => (
        <Pressable
          key={swatch.id}
          onPress={() => onSelect(idx)}
          style={[
            styles.swatchButton,
            { backgroundColor: swatch.hex },
            idx === selectedIdx && styles.swatchButtonSelected,
          ]}
          accessibilityLabel={`pigment ${swatch.name}`}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f6f3ec' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 16,
  },
  labeledSwatch: { alignItems: 'center', gap: 4 },
  label: { fontSize: 11, color: '#5a564c', textTransform: 'uppercase', letterSpacing: 1 },
  swatch: { width: 56, height: 56, borderRadius: 12, borderWidth: 1, borderColor: '#0001' },
  hex: { fontSize: 10, color: '#5a564c', fontVariant: ['tabular-nums'] },
  scoreBlock: { marginLeft: 'auto', alignItems: 'flex-end' },
  scoreValue: { fontSize: 32, fontWeight: '700', color: '#2a2a2a' },
  scoreLabel: { fontSize: 11, color: '#5a564c', fontVariant: ['tabular-nums'] },
  canvasArea: { flex: 1, marginHorizontal: 12, borderRadius: 16, overflow: 'hidden' },
  canvasFill: { flex: 1, width: '100%', height: '100%' },
  palette: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  swatchButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#0002',
  },
  swatchButtonSelected: { borderColor: '#2a2a2a', borderWidth: 3 },
  actions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    paddingBottom: 16,
  },
  actionBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    backgroundColor: '#2a2a2a',
    borderRadius: 22,
  },
  actionText: { color: '#fff', fontSize: 14, fontWeight: '500' },
});
