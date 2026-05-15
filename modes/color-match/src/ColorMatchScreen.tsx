/*
 * Color-match mode UI. Thin React wiring on top of the engine in
 * @afa/game-shell/color-match. Renderer: @afa/fluid-engine <FluidCanvas>.
 *
 * Mechanic:
 *   1. Target shown softly at top with the copy "mix paints to achieve
 *      this color." Score panel is blank ("—") at first.
 *   2. The whole free area is the canvas. Player taps a pigment to
 *      ACTIVATE it (selector — does not deposit). Touch-and-drag on
 *      the canvas deposits the active pigment continuously via
 *      splatPigmentSegment (playground mechanic).
 *   3. Player can tap the KNIFE TOOL (PaletteKnife.png icon) beside
 *      the palette to switch tools. In knife mode, drags emit
 *      velocity-only splats (engine.splat(_, addDye=false)) — no new
 *      pigment, but existing paint advects with the velocity field.
 *      Tapping a pigment goes back to brush mode.
 *   4. The actions row has THREE pills: "fully mix" (commits + scores),
 *      "clear" (wipes), "new target" (re-rolls). Score reveals only
 *      after "fully mix" → stir → finalize.
 *   5. On first launch a welcome toast introduces the goal; dismisses
 *      on tap or after 6s.
 *
 * Source of truth for scoring: the analytical SubtractiveMixer over the
 * recipe accumulated in state.dollops. The fluid sim is the visual.
 */

import { FluidCanvas, type FluidEngineHandle } from '@afa/fluid-engine';
import {
  addDollopStamp,
  beginMix,
  clearDollops,
  finalizeMix,
  mixInputsFromDollops,
  newTarget,
  recipePartsString,
  scoreColorMatchState,
  toggleShowRecipe,
  tryAgain,
  type ColorMatchScore,
  type ColorMatchState,
  type ColorMatchTool,
  type GameModeProps,
} from '@afa/game-shell';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { COOL_ROW, NEUTRAL_ROW, PALETTE, WARM_ROW, type Swatch } from './palette';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const KnifeImage = require('../assets/PaletteKnife.png');

const STIR_DURATION_MS = 1300;
const STIR_TICKS = 26;
const STIR_TICK_MS = Math.round(STIR_DURATION_MS / STIR_TICKS);

const WELCOME_AUTO_DISMISS_MS = 6000;

export function ColorMatchScreen({
  state,
  onStateChange,
}: GameModeProps<ColorMatchState, ColorMatchScore>) {
  const engineRef = useRef<FluidEngineHandle>(null);
  const pigmentIdsRef = useRef<Map<string, number>>(new Map());
  const stirTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const canvasDimsRef = useRef({ width: 1, height: 1 });
  const prevRef = useRef<{ x: number; y: number; has: boolean }>({ x: 0, y: 0, has: false });

  const stateRef = useRef(state);
  stateRef.current = state;

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [tool, setTool] = useState<ColorMatchTool>('brush');
  const [welcomeOpen, setWelcomeOpen] = useState(true);

  const selectedRef = useRef(selectedIdx);
  selectedRef.current = selectedIdx;
  const toolRef = useRef(tool);
  toolRef.current = tool;

  const onEngineReady = useCallback(() => {
    const engine = engineRef.current;
    if (engine == null) return;
    const map = new Map<string, number>();
    for (const swatch of PALETTE) map.set(swatch.id, engine.registerPigment(swatch.color));
    pigmentIdsRef.current = map;
  }, []);

  useEffect(() => {
    if (state.dollops.length === 0 && state.phase === 'placing') {
      engineRef.current?.clear();
    }
  }, [state.dollops.length, state.phase]);

  useEffect(() => {
    return () => {
      stirTimersRef.current.forEach((t) => clearTimeout(t));
      stirTimersRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (!welcomeOpen) return;
    const t = setTimeout(() => setWelcomeOpen(false), WELCOME_AUTO_DISMISS_MS);
    return () => clearTimeout(t);
  }, [welcomeOpen]);

  const onCanvasLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) canvasDimsRef.current = { width, height };
  }, []);

  const handleDeposit = useCallback(
    (xN: number, yN: number, hasPrev: boolean) => {
      const engine = engineRef.current;
      if (engine == null) return;
      if (toolRef.current === 'knife') {
        // Velocity-only smear. No dye; existing paint advects.
        const prev = prevRef.current;
        const dx = hasPrev ? xN - prev.x : 0;
        const dy = hasPrev ? yN - prev.y : 0;
        engine.splat({ x: xN, y: yN, dx, dy, color: { r: 0, g: 0, b: 0 } }, false);
        return;
      }
      // brush mode: deposit active pigment
      const swatch = PALETTE[selectedRef.current];
      const pigId = swatch ? pigmentIdsRef.current.get(swatch.id) : undefined;
      if (!swatch || pigId == null) return;
      if (hasPrev) {
        const prev = prevRef.current;
        engine.splatPigmentSegment(prev.x, prev.y, xN, yN, pigId);
      } else {
        engine.splatPigment({ x: xN, y: yN, dx: 0, dy: 0, pigmentId: pigId });
      }
      // One segment = one stamp of the active pigment.
      onStateChange(addDollopStamp(stateRef.current, swatch.id));
    },
    [onStateChange],
  );

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .minDistance(0)
        .onBegin((e) => {
          if (stateRef.current.phase !== 'placing') return;
          if (welcomeOpen) setWelcomeOpen(false);
          const { width, height } = canvasDimsRef.current;
          const xN = e.x / width;
          const yN = e.y / height;
          prevRef.current = { x: xN, y: yN, has: true };
          handleDeposit(xN, yN, false);
        })
        .onUpdate((e) => {
          if (stateRef.current.phase !== 'placing') return;
          const { width, height } = canvasDimsRef.current;
          const xN = e.x / width;
          const yN = e.y / height;
          handleDeposit(xN, yN, true);
          prevRef.current = { x: xN, y: yN, has: true };
        })
        .onFinalize(() => {
          prevRef.current = { x: 0, y: 0, has: false };
        }),
    [handleDeposit, welcomeOpen],
  );

  const onPickPigment = useCallback((idx: number) => {
    setSelectedIdx(idx);
    setTool('brush');
  }, []);

  const onToggleKnife = useCallback(() => {
    setTool((t) => (t === 'knife' ? 'brush' : 'knife'));
  }, []);

  const onFullyMix = useCallback(() => {
    if (stateRef.current.phase !== 'placing') return;
    if (stateRef.current.dollops.length === 0) return;

    onStateChange(beginMix(stateRef.current));

    // Stir animation: velocity-only swirl splats over STIR_DURATION_MS.
    const engine = engineRef.current;
    stirTimersRef.current.forEach((t) => clearTimeout(t));
    stirTimersRef.current = [];
    if (engine != null) {
      for (let i = 0; i < STIR_TICKS; i++) {
        stirTimersRef.current.push(
          setTimeout(() => {
            const t = i / STIR_TICKS;
            const ang = t * Math.PI * 4;
            const r = 0.25 * (1 - 0.3 * t);
            const cx = 0.5 + Math.cos(ang) * r;
            const cy = 0.5 + Math.sin(ang) * r;
            const tang = ang + Math.PI / 2;
            const dx = Math.cos(tang) * 0.02;
            const dy = Math.sin(tang) * 0.02;
            engine.splat({ x: cx, y: cy, dx, dy, color: { r: 0, g: 0, b: 0 } }, false);
          }, i * STIR_TICK_MS),
        );
      }
    }

    stirTimersRef.current.push(
      setTimeout(() => {
        onStateChange(finalizeMix(stateRef.current));
      }, STIR_DURATION_MS),
    );
  }, [onStateChange]);

  const onNewTarget = useCallback(() => {
    stirTimersRef.current.forEach((t) => clearTimeout(t));
    stirTimersRef.current = [];
    engineRef.current?.clear();
    setTool('brush');
    onStateChange(newTarget(stateRef.current, Math.floor(Math.random() * 0x7fff_ffff)));
  }, [onStateChange]);

  const onTryAgain = useCallback(() => {
    stirTimersRef.current.forEach((t) => clearTimeout(t));
    stirTimersRef.current = [];
    engineRef.current?.clear();
    setTool('brush');
    onStateChange(tryAgain(stateRef.current));
  }, [onStateChange]);

  const onClear = useCallback(() => {
    engineRef.current?.clear();
    setTool('brush');
    onStateChange(clearDollops(stateRef.current));
  }, [onStateChange]);

  const onToggleRecipe = useCallback(() => {
    onStateChange(toggleShowRecipe(stateRef.current));
  }, [onStateChange]);

  const score = scoreColorMatchState(state);

  return (
    <View style={styles.root}>
      <View style={styles.canvasFull} onLayout={onCanvasLayout}>
        <GestureDetector gesture={pan}>
          <View style={styles.canvasFill}>
            <FluidCanvas ref={engineRef} onReady={onEngineReady} style={styles.canvasFill} />
          </View>
        </GestureDetector>

        <TargetCard state={state} score={score} />

        {state.phase === 'mixing' && (
          <View pointerEvents="none" style={styles.mixingOverlay}>
            <Text style={styles.mixingText}>mixing…</Text>
          </View>
        )}

        {state.phase === 'revealed' && (
          <RevealOverlay state={state} score={score} onToggleRecipe={onToggleRecipe} />
        )}

        {welcomeOpen && state.phase === 'placing' && (
          <Pressable style={styles.welcomeToast} onPress={() => setWelcomeOpen(false)}>
            <Text style={styles.welcomeTitle}>welcome</Text>
            <Text style={styles.welcomeBody}>
              Mix the pigments below to match the color shown. Drag on the canvas to lay down paint,
              switch tools to push it around with the knife, then tap{' '}
              <Text style={styles.welcomeBodyEm}>fully mix</Text> to score your match.
            </Text>
            <Text style={styles.welcomeDismiss}>tap to begin</Text>
          </Pressable>
        )}
      </View>

      <PaletteRows
        selectedIdx={selectedIdx}
        tool={tool}
        disabled={state.phase !== 'placing'}
        onPickPigment={onPickPigment}
        onToggleKnife={onToggleKnife}
      />

      <ActionsRow
        phase={state.phase}
        hasDollops={state.dollops.length > 0}
        onFullyMix={onFullyMix}
        onNewTarget={onNewTarget}
        onTryAgain={onTryAgain}
        onClear={onClear}
      />
    </View>
  );
}

// ─── Target card (top-of-canvas overlay) ──────────────────────────────────

function TargetCard({ state, score }: { state: ColorMatchState; score: ColorMatchScore }) {
  const targetParts = recipePartsString(state.target.recipe);
  const scoreReady = state.phase === 'revealed' && state.swatchedScore != null;
  return (
    <View pointerEvents="none" style={styles.targetCard}>
      <View style={styles.targetLeft}>
        <Text style={styles.targetLabel}>mix paints to achieve this color</Text>
        <View style={styles.targetRow}>
          <View style={[styles.targetSwatch, { backgroundColor: state.target.hex }]} />
          <Text style={styles.targetParts}>{targetParts}</Text>
        </View>
      </View>
      <View style={styles.targetRight}>
        <Text style={styles.scoreValue}>{scoreReady ? Math.round(score.score) : '—'}</Text>
        <Text style={styles.scoreLabel}>
          {scoreReady ? `ΔE ${score.deltaE.toFixed(1)}` : 'paint to score'}
        </Text>
      </View>
    </View>
  );
}

// ─── Reveal overlay — drops down over the target card area ────────────────

function RevealOverlay({
  state,
  score,
  onToggleRecipe,
}: {
  state: ColorMatchState;
  score: ColorMatchScore;
  onToggleRecipe: () => void;
}) {
  const yourInputs = mixInputsFromDollops(state.dollops);
  const yourParts = recipePartsString(yourInputs);
  const targetParts = recipePartsString(state.target.recipe);
  return (
    <View style={styles.revealOverlay}>
      <View style={styles.revealHeaderRow}>
        <View>
          <Text style={styles.revealLabel}>your mix</Text>
          <View style={styles.revealRow}>
            <View style={[styles.targetSwatch, { backgroundColor: state.swatchedHex ?? '#000' }]} />
            <View
              style={[styles.targetSwatch, { backgroundColor: state.target.hex, marginLeft: 6 }]}
            />
          </View>
          <Text style={styles.revealHex}>
            {state.swatchedHex} → {state.target.hex}
          </Text>
        </View>
        <View style={styles.revealScoreBlock}>
          <Text style={styles.scoreValue}>{Math.round(score.score)}</Text>
          <Text style={styles.scoreLabel}>ΔE {score.deltaE.toFixed(1)}</Text>
        </View>
      </View>
      {state.hint != null && <Text style={styles.hintText}>{state.hint}</Text>}
      <Pressable onPress={onToggleRecipe} style={styles.recipeToggle}>
        <Text style={styles.recipeToggleText}>
          {state.showRecipe ? 'hide recipes' : 'compare recipes'}
        </Text>
      </Pressable>
      {state.showRecipe && (
        <View style={styles.recipeCompare}>
          <View style={styles.recipeCol}>
            <Text style={styles.revealLabel}>you</Text>
            <Text style={styles.recipeBody}>{yourParts || '—'}</Text>
            <NamedPigments inputs={yourInputs} />
          </View>
          <View style={styles.recipeCol}>
            <Text style={styles.revealLabel}>target</Text>
            <Text style={styles.recipeBody}>{targetParts}</Text>
            <NamedPigments inputs={state.target.recipe} />
          </View>
        </View>
      )}
    </View>
  );
}

function NamedPigments({ inputs }: { inputs: ReadonlyArray<{ pigmentId: string }> }) {
  return (
    <View style={styles.namedList}>
      {inputs.map((m) => {
        const s = PALETTE.find((p) => p.id === m.pigmentId);
        const label = s ? s.name : m.pigmentId;
        return (
          <View key={m.pigmentId} style={styles.namedRow}>
            <View style={[styles.namedDot, { backgroundColor: s?.hex ?? '#888' }]} />
            <Text style={styles.namedText}>{label}</Text>
          </View>
        );
      })}
    </View>
  );
}

// ─── Palette rows + knife tool toggle ─────────────────────────────────────

function PaletteRows({
  selectedIdx,
  tool,
  disabled,
  onPickPigment,
  onToggleKnife,
}: {
  selectedIdx: number;
  tool: ColorMatchTool;
  disabled: boolean;
  onPickPigment: (idx: number) => void;
  onToggleKnife: () => void;
}) {
  return (
    <View style={styles.paletteBlock}>
      <PaletteRow
        rowOffset={0}
        row={COOL_ROW}
        selectedIdx={selectedIdx}
        tool={tool}
        disabled={disabled}
        onPick={onPickPigment}
      />
      <PaletteRow
        rowOffset={COOL_ROW.length}
        row={WARM_ROW}
        selectedIdx={selectedIdx}
        tool={tool}
        disabled={disabled}
        onPick={onPickPigment}
      />
      <View style={styles.neutralRowWrap}>
        <PaletteRow
          rowOffset={COOL_ROW.length + WARM_ROW.length}
          row={NEUTRAL_ROW}
          selectedIdx={selectedIdx}
          tool={tool}
          disabled={disabled}
          onPick={onPickPigment}
        />
        <Pressable
          onPress={onToggleKnife}
          disabled={disabled}
          style={[
            styles.knifeButton,
            tool === 'knife' && styles.knifeButtonActive,
            disabled && styles.swatchDisabled,
          ]}
          accessibilityLabel="palette knife — smear paint without depositing"
        >
          <Image source={KnifeImage} resizeMode="contain" style={styles.knifeIcon} />
        </Pressable>
      </View>
    </View>
  );
}

function PaletteRow({
  rowOffset,
  row,
  selectedIdx,
  tool,
  disabled,
  onPick,
}: {
  rowOffset: number;
  row: ReadonlyArray<Swatch>;
  selectedIdx: number;
  tool: ColorMatchTool;
  disabled: boolean;
  onPick: (idx: number) => void;
}) {
  return (
    <View style={styles.paletteRow}>
      {row.map((swatch, i) => {
        const idx = rowOffset + i;
        const selected = idx === selectedIdx && tool === 'brush';
        return (
          <Pressable
            key={swatch.id}
            onPress={() => onPick(idx)}
            disabled={disabled}
            style={[
              styles.swatchButton,
              { backgroundColor: swatch.hex },
              selected && styles.swatchButtonSelected,
              disabled && styles.swatchDisabled,
            ]}
            accessibilityLabel={`pigment ${swatch.name}`}
          />
        );
      })}
    </View>
  );
}

// ─── Actions ──────────────────────────────────────────────────────────────

function ActionsRow({
  phase,
  hasDollops,
  onFullyMix,
  onNewTarget,
  onTryAgain,
  onClear,
}: {
  phase: ColorMatchState['phase'];
  hasDollops: boolean;
  onFullyMix: () => void;
  onNewTarget: () => void;
  onTryAgain: () => void;
  onClear: () => void;
}) {
  return (
    <View style={styles.actions}>
      {phase === 'revealed' ? (
        <Pressable style={styles.actionBtn} onPress={onTryAgain}>
          <Text style={styles.actionText}>try again</Text>
        </Pressable>
      ) : (
        <Pressable
          style={[styles.actionBtn, styles.actionBtnPrimary, !hasDollops && styles.actionDisabled]}
          onPress={onFullyMix}
          disabled={!hasDollops}
        >
          <Text style={styles.actionText}>fully mix</Text>
        </Pressable>
      )}
      {phase !== 'revealed' && (
        <Pressable
          style={[styles.actionBtn, !hasDollops && styles.actionDisabled]}
          onPress={onClear}
          disabled={!hasDollops}
        >
          <Text style={styles.actionText}>clear</Text>
        </Pressable>
      )}
      <Pressable style={styles.actionBtn} onPress={onNewTarget}>
        <Text style={styles.actionText}>new target</Text>
      </Pressable>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────

const PAPER_BG = 'rgb(243, 229, 211)';
const CARD_BG = '#FCFBF7';
const INK = '#1c1c1a';

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: PAPER_BG },

  // Canvas is the WHOLE free area. Target/reveal/welcome are absolute
  // overlays on top so the paint surface stays breathable.
  canvasFull: { flex: 1, position: 'relative', overflow: 'hidden' },
  canvasFill: { ...StyleSheet.absoluteFillObject },

  targetCard: {
    position: 'absolute',
    top: 14,
    left: 14,
    right: 14,
    flexDirection: 'row',
    backgroundColor: 'rgba(252,251,247,0.94)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
  },
  targetLeft: { flex: 1, minWidth: 0 },
  targetRight: { alignItems: 'flex-end', minWidth: 60 },
  targetLabel: {
    fontSize: 11,
    color: 'rgba(28,28,26,0.55)',
    marginBottom: 8,
    fontStyle: 'italic',
  },
  targetRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  targetSwatch: { width: 40, height: 40, borderRadius: 8 },
  targetParts: {
    fontSize: 11,
    color: 'rgba(28,28,26,0.65)',
    fontStyle: 'italic',
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  scoreValue: { fontSize: 28, fontWeight: '700', color: INK, fontVariant: ['tabular-nums'] },
  scoreLabel: { fontSize: 10, color: 'rgba(28,28,26,0.5)', fontVariant: ['tabular-nums'] },

  mixingOverlay: {
    position: 'absolute',
    top: 80,
    left: 14,
    right: 14,
    alignItems: 'center',
  },
  mixingText: {
    fontSize: 18,
    color: 'rgba(28,28,26,0.7)',
    fontStyle: 'italic',
    backgroundColor: 'rgba(252,251,247,0.85)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },

  // Reveal overlay sits in roughly the same place the target card lives,
  // expanded downward with hint + recipe-compare.
  revealOverlay: {
    position: 'absolute',
    top: 14,
    left: 14,
    right: 14,
    backgroundColor: 'rgba(252,251,247,0.97)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  revealHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  revealLabel: {
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 1,
    color: 'rgba(28,28,26,0.5)',
    marginBottom: 4,
  },
  revealRow: { flexDirection: 'row', alignItems: 'center' },
  revealHex: {
    fontSize: 10,
    color: 'rgba(28,28,26,0.6)',
    fontVariant: ['tabular-nums'],
    marginTop: 3,
  },
  revealScoreBlock: { alignItems: 'flex-end' },
  hintText: { fontSize: 13, color: 'rgba(28,28,26,0.8)', fontStyle: 'italic' },
  recipeToggle: { alignSelf: 'flex-start', paddingVertical: 4 },
  recipeToggleText: { fontSize: 12, color: '#3a5a8a', textDecorationLine: 'underline' },
  recipeCompare: { flexDirection: 'row', gap: 16 },
  recipeCol: { flex: 1 },
  recipeBody: {
    fontSize: 11,
    color: 'rgba(28,28,26,0.7)',
    marginBottom: 6,
    fontVariant: ['tabular-nums'],
  },
  namedList: { gap: 4 },
  namedRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  namedDot: { width: 10, height: 10, borderRadius: 5 },
  namedText: { fontSize: 11, color: 'rgba(28,28,26,0.8)' },

  welcomeToast: {
    position: 'absolute',
    bottom: 18,
    left: 18,
    right: 18,
    backgroundColor: 'rgba(28,28,26,0.92)',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 6,
  },
  welcomeTitle: {
    color: 'rgba(252,251,247,0.7)',
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 1.2,
  },
  welcomeBody: { color: '#FCFBF7', fontSize: 13, lineHeight: 18 },
  welcomeBodyEm: { fontWeight: '600' },
  welcomeDismiss: {
    color: 'rgba(252,251,247,0.55)',
    fontSize: 11,
    fontStyle: 'italic',
    marginTop: 4,
  },

  paletteBlock: { paddingHorizontal: 12, paddingTop: 12, gap: 8, alignItems: 'center' },
  paletteRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  neutralRowWrap: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  swatchButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: 'rgba(0,0,0,0.12)',
  },
  swatchButtonSelected: { borderColor: INK, borderWidth: 3 },
  swatchDisabled: { opacity: 0.45 },
  knifeButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: CARD_BG,
    borderWidth: 2,
    borderColor: 'rgba(0,0,0,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  knifeButtonActive: { borderColor: INK, borderWidth: 3 },
  knifeIcon: { width: 26, height: 26 },

  actions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
  },
  actionBtn: { paddingHorizontal: 16, paddingVertical: 9, backgroundColor: INK, borderRadius: 18 },
  actionBtnPrimary: { backgroundColor: '#2a4d6e' },
  actionDisabled: { opacity: 0.35 },
  actionText: { color: '#FCFBF7', fontSize: 13, fontWeight: '500' },
});
