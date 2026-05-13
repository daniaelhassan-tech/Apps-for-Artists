/*
 * FluidShell — color-match game built on @afa/fluid-engine.
 *
 * The fluid canvas IS the mixing surface. The target color sits at the top of
 * the canvas as a fluid-painted brush stroke, in the same medium the player
 * will paint with. The player picks pigments from a bottom dock, switches
 * between "add" (deposits dye + counts toward recipe) and "mix" (smears
 * existing dye, no deposit), then taps "full mix" to lock in their current
 * weights as a uniform colored region they can swatch against the target.
 * Submit reveals a 0–100 score, a hint, and a side-by-side recipe comparison.
 *
 * Boundaries: this file knows about the game loop and the canvas UI. The
 * fluid engine knows nothing about pigments — it speaks linear-RGB triples.
 * Recipe / weight logic lives in ./weights.ts. The active palette lives in
 * ./palette.ts (a single ACTIVE_PALETTE_IDS line is the IAP swap point).
 */

import {
  hexToLab,
  hexToRgb,
  labToHex,
  labToXyz,
  pickRandomAchievableTarget,
  srgbToLinear,
  SubtractiveMixer,
  suggestHint,
  xyzToLinear,
  type Lab,
  type RandomTarget,
} from '@afa/color-engine';
import { FluidCanvas, PAINT_CONFIG, type FluidEngineHandle } from '@afa/fluid-engine';
import { requirePigment } from '@afa/paint-data';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { ACTIVE_PALETTE, PALETTE_ROWS, type Swatch } from './palette';
import {
  accumulate,
  reduceRecipeToParts,
  toDisplayRecipe,
  toMixInput,
  type RecipePart,
  type Weights,
} from './weights';

type Phase = 'placing' | 'stirring' | 'revealed';
type Tool = 'add' | 'mix';

// Mini labels rendered to the left of each palette dock row. Order
// MUST match PALETTE_ROWS in ./palette.ts (warm → cool → neutral).
const ROW_LABELS = ['warm', 'cool', 'neutral'] as const;

const K = PAINT_CONFIG.SPLAT_INTENSITY;

// Off-white canvas background. The View's backgroundColor is set to this so
// any pixels where the dye texture has alpha=0 read as primed canvas — no
// splat-grid priming needed, no seams.
const PRIME_BG_HEX = '#F5F0E5';

// Gameplay-tuned config override layered on top of PAINT_CONFIG when the
// engine is mounted. MIX_STRENGTH is bumped from 0.15 ("barely tints") to
// 0.5 ("50-50 wet mix") so deliberate over-painting actually integrates.
const GAME_CONFIG = { MIX_STRENGTH: 0.5 };

function hexToFluidColor(hex: string): { r: number; g: number; b: number } {
  const lin = srgbToLinear(hexToRgb(hex));
  return { r: lin.r * K, g: lin.g * K, b: lin.b * K };
}

function labToFluidColor(lab: Lab): { r: number; g: number; b: number } {
  const lin = xyzToLinear(labToXyz(lab));
  return { r: lin.r * K, g: lin.g * K, b: lin.b * K };
}

/**
 * Lay the target as a single curved Gaussian smear across the top band.
 * Uses engine.setConfig to temporarily switch to a round Gaussian brush and
 * a gentle splat force so the stroke reads as fluid paint, not a brick.
 */
function paintTarget(engine: FluidEngineHandle, hex: string): void {
  const color = hexToFluidColor(hex);
  engine.setConfig({ BRUSH_SHAPE: 0, SPLAT_FORCE: 800, MIX_STRENGTH: 1.0 });
  const N = 18;
  let px = 0.2,
    py = 0.13;
  for (let i = 1; i <= N; i++) {
    const t = i / N;
    const x = 0.2 + 0.6 * t;
    const y = 0.13 + 0.03 * Math.sin(t * Math.PI * 1.8);
    engine.splatSegment(px, py, x, y, color, true);
    px = x;
    py = y;
  }
  engine.setConfig({
    BRUSH_SHAPE: PAINT_CONFIG.BRUSH_SHAPE,
    SPLAT_FORCE: PAINT_CONFIG.SPLAT_FORCE,
    MIX_STRENGTH: GAME_CONFIG.MIX_STRENGTH,
  });
  engine.clearVelocity();
}

/**
 * After the stir animation completes, deposit a single uniform dollop of
 * the JS-computed mix color in the center of the mix zone. Big SPLAT_RADIUS
 * + MIX_STRENGTH=1 makes overlapping splats lay down as a solid blob,
 * not a tinted overlay.
 */
function paintCenterDollop(
  engine: FluidEngineHandle,
  color: { r: number; g: number; b: number },
): void {
  engine.setConfig({
    BRUSH_SHAPE: 0,
    SPLAT_RADIUS: 0.5,
    SPLAT_FORCE: 0,
    MIX_STRENGTH: 1.0,
  });
  const points: ReadonlyArray<readonly [number, number]> = [
    [0.5, 0.62],
    [0.44, 0.58],
    [0.56, 0.58],
    [0.44, 0.66],
    [0.56, 0.66],
    [0.5, 0.55],
    [0.5, 0.69],
  ];
  for (const [x, y] of points) {
    engine.splat({ x, y, dx: 0, dy: 0, color });
  }
  engine.setConfig({
    BRUSH_SHAPE: PAINT_CONFIG.BRUSH_SHAPE,
    SPLAT_RADIUS: PAINT_CONFIG.SPLAT_RADIUS,
    SPLAT_FORCE: PAINT_CONFIG.SPLAT_FORCE,
    MIX_STRENGTH: GAME_CONFIG.MIX_STRENGTH,
  });
  engine.clearVelocity();
}

// Stir parameters: a 1.4s circular palette-knife motion in the center of
// the mix zone, easing in and out and spiraling slightly inward.
const STIR_CENTER = { x: 0.5, y: 0.62 };
const STIR_RADIUS = 0.1;
const STIR_DURATION_MS = 1400;
const STIR_REVOLUTIONS = 3.5;
const STIR_ZERO_COLOR = { r: 0, g: 0, b: 0 };

function animateStir(engine: FluidEngineHandle, onComplete: () => void): void {
  const start = Date.now();
  let lastX = STIR_CENTER.x + STIR_RADIUS;
  let lastY = STIR_CENTER.y;
  function tick() {
    const now = Date.now();
    const t = (now - start) / STIR_DURATION_MS;
    if (t >= 1) {
      engine.clearVelocity();
      onComplete();
      return;
    }
    const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const angle = ease * STIR_REVOLUTIONS * 2 * Math.PI;
    const r = STIR_RADIUS * (1 - 0.35 * t);
    const x = STIR_CENTER.x + Math.cos(angle) * r;
    const y = STIR_CENTER.y + Math.sin(angle) * r;
    engine.splatSegment(lastX, lastY, x, y, STIR_ZERO_COLOR, false);
    lastX = x;
    lastY = y;
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

export function FluidShell() {
  const mixer = useMemo(() => new SubtractiveMixer(), []);
  const [target, setTarget] = useState<RandomTarget>(() => pickRandomAchievableTarget(mixer));
  const [phase, setPhase] = useState<Phase>('placing');
  const [selectedId, setSelectedId] = useState<string>(ACTIVE_PALETTE[0]?.id ?? '');
  const [tool, setTool] = useState<Tool>('add');
  const [score, setScore] = useState<number | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [showRecipe, setShowRecipe] = useState(false);
  const [, setVersion] = useState(0);
  const bumpVersion = useCallback(() => setVersion((v) => v + 1), []);
  const [failure, setFailure] = useState<string | null>(null);

  const engineRef = useRef<FluidEngineHandle>(null);
  const weightsRef = useRef<Weights>(new Map());
  const mixedLabRef = useRef<Lab | null>(null);
  const phaseRef = useRef<Phase>(phase);
  const toolRef = useRef<Tool>(tool);
  const swatchById = useMemo(() => {
    const map = new Map<string, Swatch>();
    for (const s of ACTIVE_PALETTE) map.set(s.id, s);
    return map;
  }, []);
  const selectedRef = useRef<Swatch | undefined>(swatchById.get(selectedId));
  const pointerRef = useRef<{ x: number; y: number; hasPrev: boolean }>({
    x: 0,
    y: 0,
    hasPrev: false,
  });
  const dimsRef = useRef({ width: 1, height: 1 });

  phaseRef.current = phase;
  toolRef.current = tool;
  selectedRef.current = swatchById.get(selectedId);

  const targetLab = useMemo(() => hexToLab(target.hex), [target.hex]);
  const targetParts = useMemo<RecipePart[]>(() => reduceRecipeToParts(target.recipe), [target]);

  const resetCanvas = useCallback((hex: string) => {
    const engine = engineRef.current;
    if (engine == null) return;
    engine.clear();
    paintTarget(engine, hex);
  }, []);

  const onEngineReady = useCallback(() => {
    const engine = engineRef.current;
    if (engine == null) return;
    engine.setConfig(GAME_CONFIG);
    resetCanvas(target.hex);
  }, [resetCanvas, target.hex]);

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    dimsRef.current = { width: Math.max(1, width), height: Math.max(1, height) };
  }, []);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .minDistance(0)
        .onBegin((e) => {
          const { width, height } = dimsRef.current;
          pointerRef.current = { x: e.x / width, y: e.y / height, hasPrev: false };
        })
        .onUpdate((e) => {
          const engine = engineRef.current;
          const swatch = selectedRef.current;
          if (engine == null || swatch == null) return;
          // Lock paint input while the stir animation is running.
          if (phaseRef.current === 'stirring') return;
          const { width, height } = dimsRef.current;
          const x = e.x / width;
          const y = e.y / height;
          const prev = pointerRef.current;
          const addDye = toolRef.current === 'add';
          if (prev.hasPrev) {
            engine.splatSegment(prev.x, prev.y, x, y, swatch.color, addDye);
            if (addDye && phaseRef.current === 'placing') {
              const dx = x - prev.x;
              const dy = y - prev.y;
              accumulate(weightsRef.current, swatch.id, Math.hypot(dx, dy));
            }
          } else if (addDye) {
            engine.splat({ x, y, dx: 0, dy: 0, color: swatch.color });
          }
          pointerRef.current = { x, y, hasPrev: true };
        })
        .onFinalize(() => {
          engineRef.current?.clearVelocity();
          pointerRef.current = { x: 0, y: 0, hasPrev: false };
          bumpVersion();
        }),
    [bumpVersion],
  );

  // Tapping a pigment swatch auto-puts the player in add-mode and loads
  // that pigment. Tapping the special "mix" swatch (rendered at the end of
  // the dock) switches to mix-mode without changing the loaded pigment.
  // There is no separate add/mix toggle.
  const onSelectPigment = useCallback((id: string) => {
    setSelectedId(id);
    setTool('add');
  }, []);
  const onSelectMix = useCallback(() => {
    setTool('mix');
  }, []);

  // Single-step full mix: animate the stir, deposit the center dollop,
  // then score + reveal in one action. There is no separate "submit".
  const onFullMix = useCallback(() => {
    const engine = engineRef.current;
    if (engine == null) return;
    const inputs = toMixInput(weightsRef.current);
    if (inputs.length === 0) return;
    const lab = mixer.mix(inputs);
    mixedLabRef.current = lab;
    setPhase('stirring');
    animateStir(engine, () => {
      paintCenterDollop(engine, labToFluidColor(lab));
      setScore(mixer.score(targetLab, lab));
      setHint(suggestHint(target.hex, labToHex(lab)));
      setPhase('revealed');
    });
  }, [mixer, targetLab, target.hex]);

  const resetGame = useCallback(
    (hex: string) => {
      weightsRef.current = new Map();
      mixedLabRef.current = null;
      setScore(null);
      setHint(null);
      setShowRecipe(false);
      setPhase('placing');
      setTool('add'); // reset to add — most-used tool after a reset
      resetCanvas(hex);
      bumpVersion();
    },
    [resetCanvas, bumpVersion],
  );

  const onTryAgain = useCallback(() => {
    resetGame(target.hex);
  }, [resetGame, target.hex]);

  const onNewColor = useCallback(() => {
    const next = pickRandomAchievableTarget(mixer, { excludeHex: target.hex });
    setTarget(next);
    resetGame(next.hex);
  }, [mixer, target.hex, resetGame]);

  // If the target changes from outside resetGame (currently nothing does),
  // rebuild the canvas to match. The dependency on resetCanvas keeps this
  // robust to future call sites.
  useEffect(() => {
    if (engineRef.current != null) resetCanvas(target.hex);
  }, [target.hex, resetCanvas]);

  const hasWeights = weightsRef.current.size > 0;
  const selectedSwatch = swatchById.get(selectedId);

  if (failure != null) {
    return (
      <View style={styles.failureContainer}>
        <Text style={styles.failureTitle}>Fluid sim unavailable</Text>
        <Text style={styles.failureBody}>{failure}</Text>
      </View>
    );
  }

  return (
    <View style={styles.root} onLayout={onLayout}>
      <FluidCanvas ref={engineRef} onReady={onEngineReady} onFailure={setFailure} />
      <GestureDetector gesture={panGesture}>
        <View style={StyleSheet.absoluteFill} />
      </GestureDetector>

      <View pointerEvents="none" style={styles.targetLabelRow}>
        <Text style={styles.targetLabel}>TARGET</Text>
      </View>
      <View pointerEvents="none" style={styles.bandDivider} />

      {phase === 'revealed' && score != null && (
        <View pointerEvents="none" style={styles.scoreCard}>
          <Text style={styles.scoreNumber}>{Math.round(score)}</Text>
          <Text style={styles.scoreLabel}>match</Text>
          {hint != null && <Text style={styles.hintText}>{hint}</Text>}
        </View>
      )}

      <View pointerEvents="none" style={styles.pigmentNameRow}>
        <Text style={styles.pigmentName}>
          {tool === 'mix' ? 'palette knife' : (selectedSwatch?.name ?? '')}
        </Text>
      </View>

      <View pointerEvents="box-none" style={styles.dock}>
        {PALETTE_ROWS.map((row, idx) => (
          <View key={idx} style={styles.dockRowOuter}>
            <Text style={styles.rowLabel}>{ROW_LABELS[idx] ?? ''}</Text>
            <View style={styles.dockRow}>
              {row.map((s) => (
                <Pressable
                  key={s.id}
                  onPress={() => onSelectPigment(s.id)}
                  style={[
                    styles.swatch,
                    { backgroundColor: s.hex },
                    tool === 'add' && s.id === selectedId && styles.swatchSelected,
                  ]}
                  hitSlop={4}
                />
              ))}
              {idx === PALETTE_ROWS.length - 1 && (
                <Pressable
                  onPress={onSelectMix}
                  style={[styles.swatch, styles.mixSwatch, tool === 'mix' && styles.swatchSelected]}
                  hitSlop={4}
                >
                  <View style={styles.mixBlade} />
                </Pressable>
              )}
            </View>
          </View>
        ))}
      </View>

      <View pointerEvents="box-none" style={styles.actionRow}>
        {phase === 'placing' && (
          <>
            <Pressable onPress={onTryAgain} style={styles.actionBtn}>
              <Text style={styles.actionText}>clear</Text>
            </Pressable>
            <Pressable onPress={onNewColor} style={styles.actionBtn}>
              <Text style={styles.actionText}>new color</Text>
            </Pressable>
            <Pressable
              onPress={onFullMix}
              disabled={!hasWeights}
              style={[styles.actionBtn, styles.primaryBtn, !hasWeights && styles.disabledBtn]}
            >
              <Text style={[styles.actionText, styles.primaryText]}>full mix</Text>
            </Pressable>
          </>
        )}
        {phase === 'stirring' && (
          <Pressable disabled style={[styles.actionBtn, styles.primaryBtn, styles.disabledBtn]}>
            <Text style={[styles.actionText, styles.primaryText]}>mixing…</Text>
          </Pressable>
        )}
        {phase === 'revealed' && (
          <>
            <Pressable onPress={onTryAgain} style={styles.actionBtn}>
              <Text style={styles.actionText}>try again</Text>
            </Pressable>
            <Pressable
              onPress={() => setShowRecipe((s) => !s)}
              style={[styles.actionBtn, showRecipe && styles.primaryBtn]}
            >
              <Text style={[styles.actionText, showRecipe && styles.primaryText]}>
                {showRecipe ? 'hide recipe' : 'recipe'}
              </Text>
            </Pressable>
            <Pressable onPress={onNewColor} style={[styles.actionBtn, styles.primaryBtn]}>
              <Text style={[styles.actionText, styles.primaryText]}>new color</Text>
            </Pressable>
          </>
        )}
      </View>

      {showRecipe && phase === 'revealed' && (
        <View style={styles.recipeOverlay} pointerEvents="auto">
          <View style={styles.recipeColumn}>
            <Text style={styles.recipeTitle}>TARGET</Text>
            <RecipeChips parts={targetParts} />
          </View>
          <View style={styles.recipeColumn}>
            <Text style={styles.recipeTitle}>YOUR MIX</Text>
            <RecipeChips parts={toDisplayRecipe(weightsRef.current)} />
          </View>
        </View>
      )}
    </View>
  );
}

function RecipeChips({ parts }: { parts: RecipePart[] }) {
  if (parts.length === 0) {
    return <Text style={styles.recipeEmpty}>—</Text>;
  }
  return (
    <View style={styles.chipColumn}>
      {parts.map((p) => {
        const pigment = requirePigment(p.pigmentId);
        return (
          <View key={p.pigmentId} style={styles.chip}>
            <View style={[styles.chipDot, { backgroundColor: pigment.masstoneHex }]} />
            <Text style={styles.chipName} numberOfLines={1}>
              {pigment.name}
            </Text>
            <Text style={styles.chipParts}>×{p.parts}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: PRIME_BG_HEX },

  targetLabelRow: { position: 'absolute', top: 56, left: 18 },
  targetLabel: {
    fontSize: 10,
    letterSpacing: 1.5,
    color: 'rgba(28,28,26,0.55)',
    fontWeight: '700',
  },
  bandDivider: {
    position: 'absolute',
    left: 16,
    right: 16,
    top: '28%',
    height: 1,
    backgroundColor: 'rgba(28,28,26,0.08)',
  },

  scoreCard: {
    position: 'absolute',
    top: 110,
    alignSelf: 'center',
    backgroundColor: 'rgba(255,255,255,0.92)',
    paddingVertical: 10,
    paddingHorizontal: 22,
    borderRadius: 18,
    alignItems: 'center',
    maxWidth: 340,
  },
  scoreNumber: {
    fontSize: 44,
    fontWeight: '800',
    color: '#1c1c1a',
    fontVariant: ['tabular-nums'],
    lineHeight: 50,
  },
  scoreLabel: {
    fontSize: 10,
    letterSpacing: 1.4,
    color: 'rgba(28,28,26,0.55)',
    fontWeight: '700',
    marginTop: -2,
  },
  hintText: {
    fontSize: 12,
    color: 'rgba(28,28,26,0.75)',
    marginTop: 6,
    textAlign: 'center',
    lineHeight: 16,
  },

  pigmentNameRow: { position: 'absolute', bottom: 240, left: 0, right: 0, alignItems: 'center' },
  pigmentName: { fontSize: 12, color: 'rgba(28,28,26,0.72)', fontStyle: 'italic' },

  dock: { position: 'absolute', bottom: 88, left: 0, right: 0, alignItems: 'center', gap: 8 },
  // Outer row has fixed width = label width + gap + widest swatch row,
  // so the labels stay vertically aligned even when one row has the
  // extra mix-swatch (5 chips instead of 4).
  dockRowOuter: { flexDirection: 'row', alignItems: 'center', gap: 12, width: 280 },
  rowLabel: {
    width: 44,
    textAlign: 'right',
    fontSize: 9,
    letterSpacing: 1.4,
    fontWeight: '700',
    color: 'rgba(28,28,26,0.5)',
    textTransform: 'uppercase',
  },
  dockRow: { flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 10 },
  swatch: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: 'rgba(0,0,0,0.22)',
  },
  swatchSelected: { borderColor: '#1c1c1a', transform: [{ scale: 1.18 }] },
  mixSwatch: {
    backgroundColor: '#C8CBD0',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  mixBlade: {
    width: 22,
    height: 4,
    backgroundColor: '#4A4F58',
    borderRadius: 1,
    transform: [{ rotate: '-45deg' }],
  },

  actionRow: {
    position: 'absolute',
    bottom: 24,
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.85)',
    paddingVertical: 12,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.15)',
    alignItems: 'center',
  },
  primaryBtn: { backgroundColor: '#1c1c1a', borderColor: '#1c1c1a' },
  disabledBtn: { opacity: 0.35 },
  actionText: { fontSize: 13, color: '#1c1c1a', fontWeight: '600' },
  primaryText: { color: '#fff' },

  recipeOverlay: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 88,
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: 14,
    padding: 14,
    gap: 12,
  },
  recipeColumn: { flex: 1, gap: 6 },
  recipeTitle: {
    fontSize: 10,
    letterSpacing: 1.4,
    fontWeight: '700',
    color: 'rgba(28,28,26,0.6)',
    marginBottom: 4,
  },
  recipeEmpty: { fontSize: 14, color: 'rgba(28,28,26,0.4)' },
  chipColumn: { gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.18)',
  },
  chipName: { flex: 1, fontSize: 12, color: '#1c1c1a' },
  chipParts: {
    fontSize: 12,
    color: '#1c1c1a',
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },

  failureContainer: {
    flex: 1,
    backgroundColor: '#1a1612',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  failureTitle: { color: '#fff', fontSize: 20, fontWeight: '700', marginBottom: 12 },
  failureBody: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
});
