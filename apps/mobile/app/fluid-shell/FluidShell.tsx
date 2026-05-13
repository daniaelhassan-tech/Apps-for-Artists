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

type Phase = 'placing' | 'mixed' | 'revealed';
type Tool = 'add' | 'mix';

const K = PAINT_CONFIG.SPLAT_INTENSITY;

// Warm off-white the canvas is primed with on every reset. Matches the root
// View background color so any pixels the splat-grid doesn't cover read as
// more primed canvas rather than a different cream.
const PRIME_COLOR = { r: 0.95 * K, g: 0.93 * K, b: 0.86 * K };
const PRIME_BG_HEX = '#F5F0E5';

function hexToFluidColor(hex: string): { r: number; g: number; b: number } {
  const lin = srgbToLinear(hexToRgb(hex));
  return { r: lin.r * K, g: lin.g * K, b: lin.b * K };
}

function labToFluidColor(lab: Lab): { r: number; g: number; b: number } {
  const lin = xyzToLinear(labToXyz(lab));
  return { r: lin.r * K, g: lin.g * K, b: lin.b * K };
}

/** Cover the whole canvas with the prime color via a coarse splat grid. */
function primeCanvas(engine: FluidEngineHandle): void {
  for (let i = 0; i < 6; i++) {
    const x = (i + 0.5) / 6;
    for (let j = 0; j < 5; j++) {
      const y = (j + 0.5) / 5;
      engine.splat({ x, y, dx: 0, dy: 0, color: PRIME_COLOR });
    }
  }
}

/** Lay the target as a three-stroke brush smear across the top band. */
function paintTarget(engine: FluidEngineHandle, hex: string): void {
  const color = hexToFluidColor(hex);
  engine.splatSegment(0.22, 0.1, 0.78, 0.1, color, true);
  engine.splatSegment(0.22, 0.14, 0.78, 0.14, color, true);
  engine.splatSegment(0.22, 0.18, 0.78, 0.18, color, true);
}

/** Wash the mix zone (everything below the target band) with the given color. */
function paintFullMix(engine: FluidEngineHandle, color: { r: number; g: number; b: number }): void {
  for (let i = 0; i < 6; i++) {
    const x = (i + 0.5) / 6;
    for (let j = 0; j < 5; j++) {
      const y = 0.36 + (j / 5) * 0.6;
      engine.splat({ x, y, dx: 0, dy: 0, color });
    }
  }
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
    primeCanvas(engine);
    paintTarget(engine, hex);
    engine.clearVelocity();
  }, []);

  const onEngineReady = useCallback(() => {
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

  const onSelectPigment = useCallback((id: string) => {
    setSelectedId(id);
  }, []);

  const onFullMix = useCallback(() => {
    const engine = engineRef.current;
    if (engine == null) return;
    const inputs = toMixInput(weightsRef.current);
    if (inputs.length === 0) return;
    const lab = mixer.mix(inputs);
    mixedLabRef.current = lab;
    paintFullMix(engine, labToFluidColor(lab));
    engine.clearVelocity();
    setPhase('mixed');
  }, [mixer]);

  const onSubmit = useCallback(() => {
    const lab = mixedLabRef.current;
    if (lab == null) return;
    const newScore = mixer.score(targetLab, lab);
    const newHint = suggestHint(target.hex, labToHex(lab));
    setScore(newScore);
    setHint(newHint);
    setPhase('revealed');
  }, [mixer, targetLab, target.hex]);

  const resetGame = useCallback(
    (hex: string) => {
      weightsRef.current = new Map();
      mixedLabRef.current = null;
      setScore(null);
      setHint(null);
      setShowRecipe(false);
      setPhase('placing');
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

      <View pointerEvents="box-none" style={styles.toolRow}>
        <Pressable
          onPress={() => setTool('add')}
          style={[styles.tool, tool === 'add' && styles.toolSelected]}
        >
          <Text style={[styles.toolText, tool === 'add' && styles.toolTextSelected]}>add</Text>
        </Pressable>
        <Pressable
          onPress={() => setTool('mix')}
          style={[styles.tool, tool === 'mix' && styles.toolSelected]}
        >
          <Text style={[styles.toolText, tool === 'mix' && styles.toolTextSelected]}>mix</Text>
        </Pressable>
      </View>

      {phase === 'revealed' && score != null && (
        <View pointerEvents="none" style={styles.scoreCard}>
          <Text style={styles.scoreNumber}>{Math.round(score)}</Text>
          <Text style={styles.scoreLabel}>match</Text>
          {hint != null && <Text style={styles.hintText}>{hint}</Text>}
        </View>
      )}

      {selectedSwatch != null && (
        <View pointerEvents="none" style={styles.pigmentNameRow}>
          <Text style={styles.pigmentName}>{selectedSwatch.name}</Text>
        </View>
      )}

      <View pointerEvents="box-none" style={styles.dock}>
        {PALETTE_ROWS.map((row, idx) => (
          <View key={idx} style={styles.dockRow}>
            {row.map((s) => (
              <Pressable
                key={s.id}
                onPress={() => onSelectPigment(s.id)}
                style={[
                  styles.swatch,
                  { backgroundColor: s.hex },
                  s.id === selectedId && styles.swatchSelected,
                ]}
                hitSlop={4}
              />
            ))}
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
        {phase === 'mixed' && (
          <>
            <Pressable onPress={onTryAgain} style={styles.actionBtn}>
              <Text style={styles.actionText}>try again</Text>
            </Pressable>
            <Pressable onPress={onNewColor} style={styles.actionBtn}>
              <Text style={styles.actionText}>new color</Text>
            </Pressable>
            <Pressable onPress={onSubmit} style={[styles.actionBtn, styles.primaryBtn]}>
              <Text style={[styles.actionText, styles.primaryText]}>submit</Text>
            </Pressable>
          </>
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

  toolRow: { position: 'absolute', top: 52, right: 16, flexDirection: 'row', gap: 6 },
  tool: {
    backgroundColor: 'rgba(255,255,255,0.78)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(28,28,26,0.15)',
    minWidth: 56,
    alignItems: 'center',
  },
  toolSelected: { backgroundColor: '#1c1c1a', borderColor: '#1c1c1a' },
  toolText: { fontSize: 13, color: '#1c1c1a', fontWeight: '600' },
  toolTextSelected: { color: '#fff' },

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
  dockRow: { flexDirection: 'row', gap: 10 },
  swatch: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: 'rgba(0,0,0,0.22)',
  },
  swatchSelected: { borderColor: '#1c1c1a', transform: [{ scale: 1.18 }] },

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
