/*
 * Color-match mode UI. Thin React wiring on top of the engine in
 * ./engine. Renderer: @afa/fluid-engine <FluidCanvas>.
 *
 * Layout (after the PR 2 polish pass):
 *
 *   ┌──────────────────────────────────────────────────────────────┐
 *   │                                                       ↺      │ persistent reset (top-right)
 *   │              ╭──────────────╮                                │
 *   │              │ target swatch │                               │ centered, ~3× the dock
 *   │              ╰──────────────╯                                │ swatch size
 *   │                Burnt Umber                                   │ color name
 *   │                [ new color ]                                 │ pill directly below
 *   │                                                              │
 *   │                "Today's color."  (zen toast, fades on drag)  │
 *   │                                                              │
 *   │                  <FluidCanvas>                               │
 *   │                                                              │
 *   ├──────────────────────────────────────────────────────────────┤
 *   │  [palette grid]                       │ knife │    🌀         │ palette uses chunkIntoRows();
 *   │  ●●●●  PY154 PG36 PB15:0 …            │ image │  swirl mix    │ captions show name + CI code
 *   └──────────────────────────────────────────────────────────────┘
 *
 * Behavior:
 *   - Pigment tap selects the active pigment (radio).
 *   - Pan-and-drag deposits the active pigment (engine.splatPigmentSegment).
 *     Allowed in BOTH `placing` and `revealed` — the player can keep
 *     painting after a reveal and re-press the swirl to re-score.
 *   - Knife tool toggle: drags become velocity-only (engine.splat(_, false))
 *     so existing paint advects via KNIFE_SMEAR_GAIN. No new dye added.
 *   - Swirl ("fully mix") runs a stir animation, then reveals score + hint.
 *     Visible in placing AND revealed (re-mix path).
 *   - Reset (top-right) is persistent. Tap clears canvas; long-press
 *     clears + picks a new target.
 *   - "New color" pill (under target) picks a new target preserving any
 *     player progression in persisted state.
 *
 * Score source of truth: the analytical SubtractiveMixer over the recipe
 * accumulated in state.dollops. The fluid sim is the visual surface.
 */

import { FluidCanvas, type FluidConfig, type FluidEngineHandle } from '@afa/fluid-engine';
import type { GameModeProps } from '@afa/game-shell';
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
} from './engine';
import { chunkIntoRows, PALETTE, SWATCHES_PER_ROW, type Swatch } from './palette';
// Shared UI assets live in packages/UI-assets/. Modes reach across via
// relative require; Metro resolves and staging's build.mjs inlines the
// asset as a data URI in website.html. Transparent-background PNG.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const KnifeImage = require('../../../packages/UI-assets/PaletteKnife.png');

// ─── Tuning knobs ──────────────────────────────────────────────────────────

const STIR_DURATION_MS = 1000;
const STIR_TICKS = 26;
const STIR_TICK_MS = Math.round(STIR_DURATION_MS / STIR_TICKS);
const STIR_VELOCITY = 0.08;

// Per-pointer-event deltas in normalized space are tiny (~0.005-0.02).
// We multiply them when the user is in knife mode so the smear feels
// like an intentional push, not a nudge.
const KNIFE_SMEAR_GAIN_UI = 5;

// Safety: if the user never interacts, the toast fades on its own.
const TOAST_AUTO_FADE_MS = 9000;
const TOAST_FADE_DURATION_MS = 600;

// Long-press window for reset → clear + new target.
const RESET_LONG_PRESS_MS = 500;

// Heavy-body paint preset — Fix #7 in the plan. Overlay on the default
// PAINT_CONFIG <FluidCanvas> uses. Tuned so deposits read as glossy
// glob-from-a-tube rather than thin spray paint. Calibration numbers —
// expect tuning on-device.
const GAME_PAINT_CONFIG: Partial<FluidConfig> = {
  SPRITE_PX: 14,
  WET_SHEEN: 0.7,
  OPACITY_K: 3.0,
  YIELD_STRESS: 0.35,
  SHEAR_THIN: 0.3,
  VELOCITY_DISSIPATION: 5.5,
  SPLAT_RADIUS: 0.22,
  MASS_DECAY: 0.6,
  KNIFE_SMEAR_GAIN: 1.2,
};

// Palette rows precomputed — palette is a module-level constant.
const PALETTE_ROWS = chunkIntoRows(PALETTE, SWATCHES_PER_ROW);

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

  const selectedRef = useRef(selectedIdx);
  selectedRef.current = selectedIdx;
  const toolRef = useRef(tool);
  toolRef.current = tool;

  // Toast: opacity 1 on mount, fades to 0 on first pan or after safety timeout.
  const toastOpacity = useRef(new Animated.Value(1)).current;
  const [toastMounted, setToastMounted] = useState(true);
  const toastFadedRef = useRef(false);

  // Swirl rotation while mixing.
  const swirlSpin = useRef(new Animated.Value(0)).current;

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

  // Spin the swirl icon while phase === 'mixing'.
  useEffect(() => {
    if (state.phase !== 'mixing') {
      swirlSpin.stopAnimation();
      swirlSpin.setValue(0);
      return undefined;
    }
    swirlSpin.setValue(0);
    Animated.loop(
      Animated.timing(swirlSpin, {
        toValue: 1,
        duration: 900,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    ).start();
    return () => {
      swirlSpin.stopAnimation();
    };
  }, [state.phase, swirlSpin]);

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

  const onCanvasLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) canvasDimsRef.current = { width, height };
  }, []);

  const handleDeposit = useCallback(
    (xN: number, yN: number, hasPrev: boolean) => {
      const engine = engineRef.current;
      if (engine == null) return;
      if (toolRef.current === 'knife') {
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
          // Gate only the mixing animation. `placing` AND `revealed` accept
          // input — `revealed` is the re-mix path.
          if (stateRef.current.phase === 'mixing') return;
          fadeToast();
          const { width, height } = canvasDimsRef.current;
          const xN = e.x / width;
          const yN = e.y / height;
          prevRef.current = { x: xN, y: yN, has: true };
          handleDeposit(xN, yN, false);
        })
        .onUpdate((e) => {
          if (stateRef.current.phase === 'mixing') return;
          const { width, height } = canvasDimsRef.current;
          const xN = e.x / width;
          const yN = e.y / height;
          handleDeposit(xN, yN, true);
          prevRef.current = { x: xN, y: yN, has: true };
        })
        .onFinalize(() => {
          prevRef.current = { x: 0, y: 0, has: false };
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
    if (stateRef.current.phase === 'mixing') return;
    if (stateRef.current.dollops.length === 0) return;

    onStateChange(beginMix(stateRef.current));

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
            const dx = Math.cos(tang) * STIR_VELOCITY;
            const dy = Math.sin(tang) * STIR_VELOCITY;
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

  const onResetTap = useCallback(() => {
    // Tap behavior depends on phase. Either way the canvas wipes and the
    // tool resets to brush.
    stirTimersRef.current.forEach((t) => clearTimeout(t));
    stirTimersRef.current = [];
    engineRef.current?.clear();
    setTool('brush');
    if (stateRef.current.phase === 'revealed') {
      onStateChange(tryAgain(stateRef.current));
    } else {
      onStateChange(clearDollops(stateRef.current));
    }
  }, [onStateChange]);

  const onToggleRecipe = useCallback(() => {
    onStateChange(toggleShowRecipe(stateRef.current));
  }, [onStateChange]);

  const score = scoreColorMatchState(state);
  const targetSwatch = useMemo(
    () => PALETTE.find((s) => s.hex.toLowerCase() === state.target.hex.toLowerCase()),
    [state.target.hex],
  );
  const targetName = targetSwatch?.name ?? 'Today’s color';
  const canFullyMix = state.dollops.length > 0 && state.phase !== 'mixing';

  return (
    <View style={styles.root}>
      <View style={styles.canvasFull} onLayout={onCanvasLayout}>
        <GestureDetector gesture={pan}>
          <View style={styles.canvasFill}>
            <FluidCanvas
              ref={engineRef}
              config={GAME_PAINT_CONFIG}
              onReady={onEngineReady}
              style={styles.canvasFill}
            />
          </View>
        </GestureDetector>

        {/* Persistent target display: centered swatch + name + new-color pill.
            Visible in all phases. Score/hint live in a separate overlay. */}
        <View pointerEvents="box-none" style={styles.targetStack}>
          <View style={[styles.targetSwatchLarge, { backgroundColor: state.target.hex }]} />
          <Text style={styles.targetName} numberOfLines={1}>
            {targetName}
          </Text>
          <Pressable onPress={onNewTarget} style={styles.newColorPill} hitSlop={6}>
            <Text style={styles.newColorPillText}>new color</Text>
          </Pressable>
        </View>

        {/* Persistent reset (top-right). Tap = clear / try-again depending
            on phase. Long-press = clear + new target. */}
        <ResetButton onTap={onResetTap} onLongPress={onNewTarget} />

        {/* Reveal card: shows score + hint + recipe-compare. Sits below the
            target stack so the target stays visible. */}
        {state.phase === 'revealed' && (
          <RevealCard state={state} score={score} onToggleRecipe={onToggleRecipe} />
        )}

        {/* Zen toast: large semi-transparent text in canvas center, only
            while placing and before the first dollop is placed. */}
        {toastMounted && state.phase === 'placing' && state.dollops.length === 0 && (
          <Animated.View pointerEvents="none" style={[styles.toastWrap, { opacity: toastOpacity }]}>
            <Text style={styles.toastText}>Today&rsquo;s color.</Text>
          </Animated.View>
        )}
      </View>

      <PaletteBlock
        selectedIdx={selectedIdx}
        tool={tool}
        disabled={state.phase === 'mixing'}
        canFullyMix={canFullyMix}
        swirlSpin={swirlSpin}
        onPickPigment={onPickPigment}
        onToggleKnife={onToggleKnife}
        onFullyMix={onFullyMix}
      />
    </View>
  );
}

// ─── Reset button (top-right, persistent) ─────────────────────────────────

function ResetButton({ onTap, onLongPress }: { onTap: () => void; onLongPress: () => void }) {
  return (
    <Pressable
      onPress={onTap}
      onLongPress={onLongPress}
      delayLongPress={RESET_LONG_PRESS_MS}
      hitSlop={8}
      style={styles.resetButton}
      accessibilityLabel="reset — tap to clear, long-press for a new target"
    >
      <Text style={styles.resetIcon}>{'↺'}</Text>
    </Pressable>
  );
}

// ─── Reveal card (score + hint + compare-recipes) ──────────────────────────

function RevealCard({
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
    <View style={styles.revealCard} pointerEvents="box-none">
      <View style={styles.revealHeaderRow}>
        <View style={styles.revealMixBlock}>
          <Text style={styles.revealLabel}>your mix</Text>
          <View style={styles.revealRow}>
            <View
              style={[styles.compareSwatch, { backgroundColor: state.swatchedHex ?? '#000' }]}
            />
            <View
              style={[styles.compareSwatch, { backgroundColor: state.target.hex, marginLeft: 6 }]}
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
      <Pressable onPress={onToggleRecipe} style={styles.recipeToggle} hitSlop={6}>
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

// ─── Palette block: extensible grid + knife column + swirl ────────────────

function PaletteBlock({
  selectedIdx,
  tool,
  disabled,
  canFullyMix,
  swirlSpin,
  onPickPigment,
  onToggleKnife,
  onFullyMix,
}: {
  selectedIdx: number;
  tool: ColorMatchTool;
  disabled: boolean;
  canFullyMix: boolean;
  swirlSpin: Animated.Value;
  onPickPigment: (idx: number) => void;
  onToggleKnife: () => void;
  onFullyMix: () => void;
}) {
  const swirlRotation = swirlSpin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  return (
    <View style={styles.paletteBlock}>
      <View style={styles.swatchColumn}>
        {PALETTE_ROWS.map((row, rowIdx) => (
          <View key={rowIdx} style={styles.paletteRow}>
            {row.map((swatch, colIdx) => {
              const idx = rowIdx * SWATCHES_PER_ROW + colIdx;
              const selected = idx === selectedIdx && tool === 'brush';
              return (
                <SwatchCell
                  key={swatch.id}
                  swatch={swatch}
                  idx={idx}
                  selected={selected}
                  disabled={disabled}
                  onPick={onPickPigment}
                />
              );
            })}
            {row.length < SWATCHES_PER_ROW &&
              Array.from({ length: SWATCHES_PER_ROW - row.length }).map((_, padIdx) => (
                <View key={`pad-${padIdx}`} style={styles.swatchCellPad} />
              ))}
          </View>
        ))}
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
        style={[styles.swirlButton, !canFullyMix && styles.dim]}
        accessibilityLabel="fully mix — stir the canvas and score the mix"
      >
        <Animated.Text style={[styles.swirlIcon, { transform: [{ rotate: swirlRotation }] }]}>
          {'\u{1F300}'}
        </Animated.Text>
      </Pressable>
    </View>
  );
}

function SwatchCell({
  swatch,
  idx,
  selected,
  disabled,
  onPick,
}: {
  swatch: Swatch;
  idx: number;
  selected: boolean;
  disabled: boolean;
  onPick: (idx: number) => void;
}) {
  return (
    <View style={styles.swatchCell}>
      <Pressable
        onPress={() => onPick(idx)}
        disabled={disabled}
        style={[
          styles.swatchButton,
          { backgroundColor: swatch.hex },
          selected && styles.swatchButtonSelected,
          disabled && styles.dim,
        ]}
        accessibilityLabel={`pigment ${swatch.name} ${swatch.id}`}
      />
      <Text style={styles.swatchCaptionName} numberOfLines={1}>
        {shortName(swatch.name)}
      </Text>
      <Text style={styles.swatchCaptionCode}>{swatch.id}</Text>
    </View>
  );
}

// "Phthalo Blue Red Shade" → "Phthalo Blue" for caption use. Keeps the
// surface readable; the full name still appears in the recipe overlay.
function shortName(name: string): string {
  return name.replace(/\s+(Red|Green|Blue)\s+Shade\s*$/i, '').trim();
}

// ─── Styles ───────────────────────────────────────────────────────────────

const PAPER_BG = 'rgb(243, 229, 211)';
const INK = '#1c1c1a';

const TARGET_SWATCH_SIZE = 130;
const SWATCH_BUTTON = 44;
const SWATCH_CELL_WIDTH = 64;
const SWATCH_CELL_HEIGHT = 78;
const PALETTE_ROW_GAP = 10;
const PALETTE_COLUMN_HEIGHT = SWATCH_CELL_HEIGHT * 3 + PALETTE_ROW_GAP * 2;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: PAPER_BG },

  canvasFull: { flex: 1, position: 'relative', overflow: 'hidden' },
  canvasFill: { ...StyleSheet.absoluteFillObject },

  // Centered target display: swatch + name + new-color pill. Persistent.
  targetStack: {
    position: 'absolute',
    top: 24,
    left: 0,
    right: 0,
    alignItems: 'center',
    gap: 6,
  },
  targetSwatchLarge: {
    width: TARGET_SWATCH_SIZE,
    height: TARGET_SWATCH_SIZE,
    borderRadius: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 4,
  },
  targetName: {
    fontSize: 16,
    color: INK,
    fontStyle: 'italic',
    fontWeight: '500',
    marginTop: 6,
  },
  newColorPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: INK,
    borderRadius: 14,
  },
  newColorPillText: { color: '#FCFBF7', fontSize: 12, fontWeight: '500' },

  // Persistent reset (top-right).
  resetButton: {
    position: 'absolute',
    top: 18,
    right: 14,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(252,251,247,0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  resetIcon: { fontSize: 22, color: INK, fontWeight: '600' },

  dim: { opacity: 0.35 },

  // Zen toast — semi-transparent watermark text, centered.
  toastWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '50%',
    alignItems: 'center',
  },
  toastText: {
    fontSize: 30,
    color: 'rgba(28,28,26,0.4)',
    fontStyle: 'italic',
    letterSpacing: 0.3,
  },

  // Reveal card — appears below the target stack when phase === 'revealed'.
  revealCard: {
    position: 'absolute',
    left: 14,
    right: 14,
    top: TARGET_SWATCH_SIZE + 110, // below swatch + name + pill
    backgroundColor: 'rgba(252,251,247,0.97)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  revealHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  revealMixBlock: { flex: 1, minWidth: 0 },
  revealLabel: {
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 1,
    color: 'rgba(28,28,26,0.5)',
    marginBottom: 4,
  },
  revealRow: { flexDirection: 'row', alignItems: 'center' },
  compareSwatch: { width: 28, height: 28, borderRadius: 6 },
  revealHex: {
    fontSize: 10,
    color: 'rgba(28,28,26,0.6)',
    fontVariant: ['tabular-nums'],
    marginTop: 3,
  },
  revealScoreBlock: { alignItems: 'flex-end' },
  scoreValue: { fontSize: 32, fontWeight: '700', color: INK, fontVariant: ['tabular-nums'] },
  scoreLabel: { fontSize: 10, color: 'rgba(28,28,26,0.5)', fontVariant: ['tabular-nums'] },
  hintText: { fontSize: 13, color: 'rgba(28,28,26,0.8)', fontStyle: 'italic' },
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

  // Palette: hue-sorted grid + tall transparent knife + swirl button.
  paletteBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 10,
    paddingBottom: 4,
    gap: 12,
  },
  swatchColumn: { gap: PALETTE_ROW_GAP, alignItems: 'center' },
  paletteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  swatchCell: {
    width: SWATCH_CELL_WIDTH,
    height: SWATCH_CELL_HEIGHT,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  swatchCellPad: { width: SWATCH_CELL_WIDTH, height: SWATCH_CELL_HEIGHT },
  swatchButton: {
    width: SWATCH_BUTTON,
    height: SWATCH_BUTTON,
    borderRadius: SWATCH_BUTTON / 2,
    borderWidth: 2,
    borderColor: 'rgba(0,0,0,0.12)',
  },
  swatchButtonSelected: { borderColor: INK, borderWidth: 3 },
  swatchCaptionName: {
    fontSize: 9,
    color: 'rgba(28,28,26,0.78)',
    marginTop: 4,
    maxWidth: SWATCH_CELL_WIDTH,
    textAlign: 'center',
  },
  swatchCaptionCode: {
    fontSize: 8,
    color: 'rgba(28,28,26,0.45)',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },

  // Knife column: transparent the full palette stack height.
  knifeColumn: {
    width: 56,
    height: PALETTE_COLUMN_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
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

  // Swirl ("fully mix") button — replaces the text pill.
  swirlButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#2a4d6e',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
    elevation: 3,
  },
  swirlIcon: { fontSize: 32, color: '#FCFBF7' },
});
