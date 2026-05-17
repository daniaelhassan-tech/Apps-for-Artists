/*
 * Color-match mode UI. Thin React wiring on top of the engine in
 * @afa/game-shell/color-match. Renderer: @afa/fluid-engine <FluidCanvas>.
 *
 * Layout:
 *   ┌──────────────────────────────────────────────────────────┐
 *   │  [target card]              [clear / try again]          │
 *   │  [new target]                                            │
 *   │                                                          │
 *   │              "Mix this color."                           │
 *   │              (zen toast, fades on first drag)            │
 *   │                                                          │
 *   │              <FluidCanvas>                               │
 *   │                                                          │
 *   ├──────────────────────────────────────────────────────────┤
 *   │  [3-row palette]   [knife (transparent, tall)]           │
 *   ├──────────────────────────────────────────────────────────┤
 *   │  [   fully mix   ]                                       │
 *   └──────────────────────────────────────────────────────────┘
 *
 * Mechanic:
 *   - Pigment tap selects active pigment (radio).
 *   - Touch-and-drag on canvas continuously deposits the active pigment
 *     (engine.splatPigmentSegment).
 *   - Knife tool toggle: drags become velocity-only (engine.splat(_,false))
 *     so existing paint advects via KNIFE_SMEAR_GAIN. No new dye added.
 *   - "fully mix" runs a stir animation, then reveals the score + hint.
 *
 * Score source of truth: the analytical SubtractiveMixer over the recipe
 * accumulated in state.dollops. The fluid sim is the visual surface.
 */

import { hexToRgb, srgbToLinear } from '@afa/color-engine';
import { DebugConfigPanel, FluidCanvas, type FluidEngineHandle } from '@afa/fluid-engine';
import {
  addDollopStamp,
  beginMix,
  clearDollops,
  currentMixLinearRgb,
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
import {
  Animated,
  Easing,
  Image,
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { COOL_ROW, NEUTRAL_ROW, PALETTE, WARM_ROW, type Swatch } from './palette';
// Shared UI assets live in packages/UI-assets/. Modes reach across via
// relative require; Metro resolves and staging's build.mjs inlines the
// asset as a data URI in website.html. Transparent-background PNG.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const KnifeImage = require('../../../packages/UI-assets/PaletteKnife.png');

// ─── Tuning knobs ──────────────────────────────────────────────────────────

/**
 * Beat between "fully mix" press and the homogenize → reveal. Long enough for
 * the user to register the transition; short enough that it doesn't feel like
 * waiting. The engine's `mix` preset means there's no dramatic stir to fill
 * this time — it's just a calm "settling" moment before the truth color snaps
 * across the canvas.
 */
const MIX_SETTLE_MS = 450;

// Per-pointer-event deltas in normalized space are tiny (~0.005-0.02).
// We multiply them when the user is in knife mode so the smear feels
// like an intentional push, not a nudge.
const KNIFE_SMEAR_GAIN_UI = 5;

// Safety: if the user never interacts, the toast fades on its own.
const TOAST_AUTO_FADE_MS = 9000;
const TOAST_FADE_DURATION_MS = 600;

export function ColorMatchScreen({
  state,
  onStateChange,
}: GameModeProps<ColorMatchState, ColorMatchScore>) {
  const engineRef = useRef<FluidEngineHandle>(null);
  const pigmentIdsRef = useRef<Map<string, number>>(new Map());
  const mixTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const canvasDimsRef = useRef({ width: 1, height: 1 });
  const prevRef = useRef<{ x: number; y: number; has: boolean }>({ x: 0, y: 0, has: false });

  const stateRef = useRef(state);
  stateRef.current = state;

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [tool, setTool] = useState<ColorMatchTool>('brush');
  // Surfaces the engine handle to the dev panel once the canvas is ready.
  // engineRef stays the source of truth for hot paths; this is a re-render
  // trigger so <DebugConfigPanel> mounts with a non-null engine prop.
  const [engineHandle, setEngineHandle] = useState<FluidEngineHandle | null>(null);

  const selectedRef = useRef(selectedIdx);
  selectedRef.current = selectedIdx;
  const toolRef = useRef(tool);
  toolRef.current = tool;

  // Toast: opacity 1 on mount, fades to 0 on first pan or after safety timeout.
  const toastOpacity = useRef(new Animated.Value(1)).current;
  const [toastMounted, setToastMounted] = useState(true);
  const toastFadedRef = useRef(false);

  const fadeToast = useCallback(() => {
    if (toastFadedRef.current) return;
    toastFadedRef.current = true;
    Animated.timing(toastOpacity, {
      toValue: 0,
      duration: TOAST_FADE_DURATION_MS,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start(() => setToastMounted(false));
  }, [toastOpacity]);

  useEffect(() => {
    const t = setTimeout(fadeToast, TOAST_AUTO_FADE_MS);
    return () => clearTimeout(t);
  }, [fadeToast]);

  const onEngineReady = useCallback(() => {
    const engine = engineRef.current;
    if (engine == null) return;
    const map = new Map<string, number>();
    for (const swatch of PALETTE) map.set(swatch.id, engine.registerPigment(swatch.color));
    pigmentIdsRef.current = map;
    setEngineHandle(engine);
  }, []);

  // Dev-panel: re-trigger a homogenize against the currently-mixed swatched
  // hex if one exists. Useful for A/B comparing tweak settings without
  // pressing "fully mix" again.
  const onDebugHomogenize = useCallback(() => {
    const engine = engineRef.current;
    const hex = stateRef.current.swatchedHex;
    if (engine == null || hex == null) return;
    const lin = srgbToLinear(hexToRgb(hex));
    const EPS = 0.005;
    engine.homogenize([
      -Math.log(Math.max(EPS, lin.r)),
      -Math.log(Math.max(EPS, lin.g)),
      -Math.log(Math.max(EPS, lin.b)),
    ]);
  }, []);

  useEffect(() => {
    if (state.dollops.length === 0 && state.phase === 'placing') {
      engineRef.current?.clear();
    }
  }, [state.dollops.length, state.phase]);

  // Push the running analytical mix truth-K to the engine so the recipe-pull
  // pass (during knife smear) can continuously converge the canvas toward
  // the analytical SubtractiveMixer color. Re-fires every time the dollops
  // change (each new stamp shifts the running mix). Null when no dollops.
  useEffect(() => {
    const engine = engineRef.current;
    if (engine == null) return;
    const lin = currentMixLinearRgb(state);
    if (lin == null) {
      engine.setRecipeTargetK(null);
      return;
    }
    const EPS = 0.005;
    engine.setRecipeTargetK([
      -Math.log(Math.max(EPS, lin.r)),
      -Math.log(Math.max(EPS, lin.g)),
      -Math.log(Math.max(EPS, lin.b)),
    ]);
  }, [state.dollops, engineHandle]);

  useEffect(() => {
    return () => {
      mixTimersRef.current.forEach((t) => clearTimeout(t));
      mixTimersRef.current = [];
    };
  }, []);

  const onCanvasLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) canvasDimsRef.current = { width, height };
  }, []);

  const handleDeposit = useCallback(
    (xN: number, yN: number, hasPrev: boolean) => {
      const engine = engineRef.current;
      if (engine == null) return;
      const inPlayPhase = stateRef.current.phase === 'revealed';
      // In play phase OR knife mode, route to a velocity-only smear with
      // amplified delta — the engine flips into knife mode and advects the
      // paint canvas next step(). Play phase additionally has pigment
      // emission off at the engine level, so even a brush gesture would be
      // a no-op deposit — we route to smear here for the bigger delta.
      if (inPlayPhase || toolRef.current === 'knife') {
        const prev = prevRef.current;
        const dx = hasPrev ? (xN - prev.x) * KNIFE_SMEAR_GAIN_UI : 0;
        const dy = hasPrev ? (yN - prev.y) * KNIFE_SMEAR_GAIN_UI : 0;
        engine.splat({ x: xN, y: yN, dx, dy, color: { r: 0, g: 0, b: 0 } }, false);
        return;
      }
      const swatch = PALETTE[selectedRef.current];
      const pigId = swatch ? pigmentIdsRef.current.get(swatch.id) : undefined;
      if (!swatch || pigId == null) return;
      if (hasPrev) {
        const prev = prevRef.current;
        engine.splatPigmentSegment(prev.x, prev.y, xN, yN, pigId);
      } else {
        engine.splatPigment({ x: xN, y: yN, dx: 0, dy: 0, pigmentId: pigId });
      }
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
          const ph = stateRef.current.phase;
          if (ph !== 'placing' && ph !== 'revealed') return;
          fadeToast();
          const { width, height } = canvasDimsRef.current;
          const xN = e.x / width;
          const yN = e.y / height;
          prevRef.current = { x: xN, y: yN, has: true };
          handleDeposit(xN, yN, false);
        })
        .onUpdate((e) => {
          const ph = stateRef.current.phase;
          if (ph !== 'placing' && ph !== 'revealed') return;
          const { width, height } = canvasDimsRef.current;
          const xN = e.x / width;
          const yN = e.y / height;
          handleDeposit(xN, yN, true);
          prevRef.current = { x: xN, y: yN, has: true };
        })
        .onFinalize(() => {
          prevRef.current = { x: 0, y: 0, has: false };
          // Zero the velocity field so residual lateral velocity from the
          // stroke doesn't keep drifting particles after pointer-up. Per
          // FluidEngineHandle docstring: "Call on pointer-up so paint stops
          // dead." Without this and low VELOCITY_DISSIPATION, particles
          // ride stale velocity sideways for seconds after each gesture.
          engineRef.current?.clearVelocity();
        }),
    [handleDeposit, fadeToast],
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

    const engine = engineRef.current;
    mixTimersRef.current.forEach((t) => clearTimeout(t));
    mixTimersRef.current = [];

    // Beat of "settling" before the homogenize snaps the canvas to truth.
    // No stir spiral — the engine is in `mix` phase with velocity coupling
    // near zero, so we want calm, not drama. The homogenize is the moment.
    mixTimersRef.current.push(
      setTimeout(() => {
        // Compute the truth color from the analytical mixer's swatched hex
        // and convert to per-channel absorption K = -log(linear).
        const nextState = finalizeMix(stateRef.current);
        if (engine != null && nextState.swatchedHex != null) {
          const lin = srgbToLinear(hexToRgb(nextState.swatchedHex));
          const EPS = 0.005;
          const Kr = -Math.log(Math.max(EPS, lin.r));
          const Kg = -Math.log(Math.max(EPS, lin.g));
          const Kb = -Math.log(Math.max(EPS, lin.b));
          engine.homogenize([Kr, Kg, Kb]);
          // Enter play phase: full fluid drama, no fresh pigment emission.
          engine.setPhase('play');
          engine.setPigmentEmission(false);
          engine.clearVelocity();
        }
        onStateChange(nextState);
      }, MIX_SETTLE_MS),
    );
  }, [onStateChange]);

  const resetEngineToMix = useCallback(() => {
    const engine = engineRef.current;
    if (engine == null) return;
    engine.clear();
    engine.setPhase('mix');
    engine.setPigmentEmission(true);
  }, []);

  const onNewTarget = useCallback(() => {
    mixTimersRef.current.forEach((t) => clearTimeout(t));
    mixTimersRef.current = [];
    resetEngineToMix();
    setTool('brush');
    onStateChange(newTarget(stateRef.current, Math.floor(Math.random() * 0x7fff_ffff)));
  }, [onStateChange, resetEngineToMix]);

  const onTryAgain = useCallback(() => {
    mixTimersRef.current.forEach((t) => clearTimeout(t));
    mixTimersRef.current = [];
    resetEngineToMix();
    setTool('brush');
    onStateChange(tryAgain(stateRef.current));
  }, [onStateChange, resetEngineToMix]);

  const onClear = useCallback(() => {
    resetEngineToMix();
    setTool('brush');
    onStateChange(clearDollops(stateRef.current));
  }, [onStateChange, resetEngineToMix]);

  const onToggleRecipe = useCallback(() => {
    onStateChange(toggleShowRecipe(stateRef.current));
  }, [onStateChange]);

  const score = scoreColorMatchState(state);

  return (
    <View style={styles.root}>
      <View style={styles.canvasFull} onLayout={onCanvasLayout}>
        <GestureDetector gesture={pan}>
          <View style={styles.canvasFill}>
            <FluidCanvas
              ref={engineRef}
              onReady={onEngineReady}
              phase={state.phase === 'revealed' ? 'play' : 'mix'}
              style={styles.canvasFill}
            />
          </View>
        </GestureDetector>

        {/* Top-left: target card + [new target] [clear|try-again] pills
            directly below. Reveal overlay still spans the top region, but
            since both action pills now live here they don't get covered
            by the reveal — when revealed, the topLeftStack hides and the
            reveal overlay owns the top region (with its own new-target
            and try-again controls). */}
        {state.phase !== 'revealed' && (
          <View pointerEvents="box-none" style={styles.topLeftStack}>
            <TargetCard state={state} score={score} />
            <View style={styles.dockedRow}>
              <Pressable style={styles.dockedPill} onPress={onNewTarget}>
                <Text style={styles.dockedPillText}>new target</Text>
              </Pressable>
              <Pressable
                style={[styles.dockedPill, state.dollops.length === 0 && styles.dim]}
                onPress={onClear}
                disabled={state.dollops.length === 0}
              >
                <Text style={styles.dockedPillText}>clear</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* Reveal overlay (replaces target stack when phase === 'revealed'). */}
        {state.phase === 'revealed' && (
          <RevealOverlay
            state={state}
            score={score}
            onToggleRecipe={onToggleRecipe}
            onNewTarget={onNewTarget}
            onTryAgain={onTryAgain}
          />
        )}

        {/* Mixing animation indicator. */}
        {state.phase === 'mixing' && (
          <View pointerEvents="none" style={styles.mixingOverlay}>
            <Text style={styles.mixingText}>mixing…</Text>
          </View>
        )}

        {/* Zen toast: large semi-transparent text in canvas center. */}
        {toastMounted && state.phase === 'placing' && (
          <Animated.View pointerEvents="none" style={[styles.toastWrap, { opacity: toastOpacity }]}>
            <Text style={styles.toastText}>Today's color.</Text>
          </Animated.View>
        )}
      </View>

      <PaletteBlock
        selectedIdx={selectedIdx}
        tool={tool}
        disabled={state.phase !== 'placing'}
        canFullyMix={state.dollops.length > 0 && state.phase === 'placing'}
        onPickPigment={onPickPigment}
        onToggleKnife={onToggleKnife}
        onFullyMix={onFullyMix}
      />

      <DebugConfigPanel
        engine={engineHandle}
        phase={state.phase === 'revealed' ? 'play' : 'mix'}
        onRequestHomogenize={onDebugHomogenize}
      />
    </View>
  );
}

// ─── Target card (top-left of canvas) ─────────────────────────────────────

function TargetCard({ state, score }: { state: ColorMatchState; score: ColorMatchScore }) {
  const scoreReady = state.phase === 'revealed' && state.swatchedScore != null;
  return (
    <View style={styles.targetCard}>
      <View style={styles.targetLeft}>
        <Text style={styles.targetLabel}>target color</Text>
        <View style={[styles.targetSwatch, { backgroundColor: state.target.hex }]} />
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

// ─── Reveal overlay ────────────────────────────────────────────────────────

function RevealOverlay({
  state,
  score,
  onToggleRecipe,
  onNewTarget,
  onTryAgain,
}: {
  state: ColorMatchState;
  score: ColorMatchScore;
  onToggleRecipe: () => void;
  onNewTarget: () => void;
  onTryAgain: () => void;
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
      <Text style={styles.playHint}>swish the mix — drag to push the wet paint.</Text>
      <View style={styles.revealActionsRow}>
        <Pressable onPress={onToggleRecipe} style={styles.recipeToggle}>
          <Text style={styles.recipeToggleText}>
            {state.showRecipe ? 'hide recipes' : 'compare recipes'}
          </Text>
        </Pressable>
        <View style={styles.dockedRow}>
          <Pressable style={styles.dockedPill} onPress={onNewTarget}>
            <Text style={styles.dockedPillText}>new target</Text>
          </Pressable>
          <Pressable style={styles.dockedPill} onPress={onTryAgain}>
            <Text style={styles.dockedPillText}>try again</Text>
          </Pressable>
        </View>
      </View>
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

// ─── Palette block: 3-row column + transparent knife column ───────────────

function PaletteBlock({
  selectedIdx,
  tool,
  disabled,
  canFullyMix,
  onPickPigment,
  onToggleKnife,
  onFullyMix,
}: {
  selectedIdx: number;
  tool: ColorMatchTool;
  disabled: boolean;
  canFullyMix: boolean;
  onPickPigment: (idx: number) => void;
  onToggleKnife: () => void;
  onFullyMix: () => void;
}) {
  return (
    <View style={styles.paletteBlock}>
      <View style={styles.swatchColumn}>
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
        <PaletteRow
          rowOffset={COOL_ROW.length + WARM_ROW.length}
          row={NEUTRAL_ROW}
          selectedIdx={selectedIdx}
          tool={tool}
          disabled={disabled}
          onPick={onPickPigment}
        />
      </View>
      <Pressable
        onPress={onToggleKnife}
        disabled={disabled}
        style={[styles.knifeColumn, disabled && styles.dim]}
        accessibilityLabel="palette knife — smear paint without depositing"
      >
        <Image
          source={KnifeImage}
          resizeMode="contain"
          style={[
            styles.knifeImage,
            tool === 'knife' ? styles.knifeImageActive : styles.knifeImageIdle,
          ]}
        />
        {tool === 'knife' && <View style={styles.knifeAccent} />}
      </Pressable>
      <Pressable
        onPress={onFullyMix}
        disabled={!canFullyMix}
        style={[styles.fullyMixPill, !canFullyMix && styles.dim]}
      >
        <Text style={styles.fullyMixText}>fully mix</Text>
      </Pressable>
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
              disabled && styles.dim,
            ]}
            accessibilityLabel={`pigment ${swatch.name}`}
          />
        );
      })}
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────

const PAPER_BG = 'rgb(243, 229, 211)';
const INK = '#1c1c1a';

const PALETTE_ROW_HEIGHT = 44;
const PALETTE_ROW_GAP = 8;
const PALETTE_COLUMN_HEIGHT = PALETTE_ROW_HEIGHT * 3 + PALETTE_ROW_GAP * 2; // 148

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: PAPER_BG },

  canvasFull: { flex: 1, position: 'relative', overflow: 'hidden' },
  canvasFill: { ...StyleSheet.absoluteFillObject },

  // Top-left stack: target card + a row of action pills directly below.
  // Reveal overlay also sits in this top region; pills stay tucked inside
  // the stack so they don't get visually covered.
  topLeftStack: { position: 'absolute', top: 14, left: 14, maxWidth: '70%', gap: 8 },
  dockedRow: { flexDirection: 'row', gap: 8 },

  targetCard: {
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
  targetRight: { alignItems: 'flex-end', minWidth: 60, justifyContent: 'space-between' },
  targetLabel: {
    fontSize: 11,
    color: 'rgba(28,28,26,0.55)',
    marginBottom: 8,
    fontStyle: 'italic',
  },
  targetSwatch: { width: 40, height: 40, borderRadius: 8 },
  scoreValue: { fontSize: 28, fontWeight: '700', color: INK, fontVariant: ['tabular-nums'] },
  scoreLabel: { fontSize: 10, color: 'rgba(28,28,26,0.5)', fontVariant: ['tabular-nums'] },

  dockedPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: INK,
    borderRadius: 14,
  },
  dockedPillText: { color: '#FCFBF7', fontSize: 12, fontWeight: '500' },

  dim: { opacity: 0.35 },

  // Zen toast — semi-transparent watermark text, centered.
  toastWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '40%',
    alignItems: 'center',
  },
  toastText: {
    fontSize: 32,
    color: 'rgba(28,28,26,0.45)',
    fontStyle: 'italic',
    letterSpacing: 0.3,
  },

  mixingOverlay: {
    position: 'absolute',
    top: 100,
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
  playHint: {
    fontSize: 11,
    color: 'rgba(28,28,26,0.55)',
    fontStyle: 'italic',
    marginTop: -4,
  },
  revealActionsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  recipeToggle: { paddingVertical: 4 },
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

  // Palette: 3-row swatch column on the left + tall transparent knife on the right.
  paletteBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 12,
    gap: 16,
  },
  swatchColumn: { gap: PALETTE_ROW_GAP, alignItems: 'center' },
  paletteRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  swatchButton: {
    width: PALETTE_ROW_HEIGHT,
    height: PALETTE_ROW_HEIGHT,
    borderRadius: PALETTE_ROW_HEIGHT / 2,
    borderWidth: 2,
    borderColor: 'rgba(0,0,0,0.12)',
  },
  swatchButtonSelected: { borderColor: INK, borderWidth: 3 },

  // Knife: transparent column the height of the whole palette stack.
  knifeColumn: {
    width: 56,
    height: PALETTE_COLUMN_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Asset is a vertical palette knife (handle bottom, blade up). Width
  // narrow, height tall — no rotation needed.
  knifeImage: {
    width: 50,
    height: PALETTE_COLUMN_HEIGHT - 8,
  },
  knifeImageIdle: { opacity: 0.45 },
  knifeImageActive: { opacity: 1 },
  knifeAccent: {
    position: 'absolute',
    bottom: 0,
    height: 2,
    width: 28,
    backgroundColor: INK,
    borderRadius: 1,
  },

  // "fully mix" sits to the right of the knife column, same vertical
  // extent so the bottom block reads as one row.
  fullyMixPill: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    backgroundColor: '#2a4d6e',
    borderRadius: 18,
    alignSelf: 'center',
  },
  fullyMixText: { color: '#FCFBF7', fontSize: 14, fontWeight: '600' },
});
