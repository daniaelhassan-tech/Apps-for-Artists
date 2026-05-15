/*
 * Color-match mode UI — ported logic from apps/mobile/App.tsx@33d7ead.
 *
 * Mechanic (per the user's spec, matches the deleted Skia Screen()):
 *   1. A target color is shown at top. Score area is blank ("—") at first.
 *   2. Player taps pigments to add dollops onto the FluidCanvas. Each tap
 *      deposits ONE big splat at a random canvas position for that pigment
 *      AND increments the stamp count in state.dollops.
 *   3. Player taps the KNIFE (stored beside the palette). The knife does
 *      NOT add pigment — it commits the mix. Canvas enters a brief stir
 *      animation (velocity-only swirl splats) for STIR_DURATION_MS.
 *   4. After stir, score + ΔE + the predicted-mix swatch reveal. The
 *      player can toggle "compare recipes" to see the target's recipe
 *      next to their own using real pigment names.
 *   5. "New target" / "Try again" resets the run.
 *
 * Visual surface: @afa/fluid-engine FluidCanvas (hybrid particle pipeline).
 * Score source of truth: analytical SubtractiveMixer mix from the dollop
 * stamp counts — not sampled from the canvas. The two agreeing IS the
 * mixing-accuracy invariant (#10 on the verification checklist).
 */

import { FluidCanvas, type FluidEngineHandle } from '@afa/fluid-engine';
import type { GameModeProps } from '@afa/game-shell';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';

import { COOL_ROW, NEUTRAL_ROW, PALETTE, WARM_ROW, type Swatch } from './palette';
import {
  addDollopStamp,
  beginMix,
  clearDollops,
  finalizeMix,
  mixInputsFromDollops,
  newTarget,
  recipePartsString,
  toggleShowRecipe,
  tryAgain,
  type ColorMatchScore,
  type ColorMatchState,
} from './state';

const STIR_DURATION_MS = 1300;
/** Velocity-only swirl emissions during stir, evenly spaced over duration. */
const STIR_TICKS = 26;
const STIR_TICK_MS = Math.round(STIR_DURATION_MS / STIR_TICKS);

export function ColorMatchScreen({
  state,
  onStateChange,
}: GameModeProps<ColorMatchState, ColorMatchScore>) {
  const engineRef = useRef<FluidEngineHandle>(null);
  const pigmentIdsRef = useRef<Map<string, number>>(new Map());
  const stirTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const stateRef = useRef(state);
  stateRef.current = state;

  // Idempotent palette registration — re-running after each remount of the
  // engine. ids change identity on remount, so we always re-register.
  const onEngineReady = useCallback(() => {
    const engine = engineRef.current;
    if (engine == null) return;
    const map = new Map<string, number>();
    for (const swatch of PALETTE) {
      map.set(swatch.id, engine.registerPigment(swatch.color));
    }
    pigmentIdsRef.current = map;
  }, []);

  // When the player resets, clear the canvas too.
  useEffect(() => {
    if (state.dollops.length === 0 && state.phase === 'placing') {
      engineRef.current?.clear();
    }
  }, [state.dollops.length, state.phase]);

  // Cancel any pending stir timers on unmount.
  useEffect(() => {
    return () => {
      stirTimersRef.current.forEach((t) => clearTimeout(t));
      stirTimersRef.current = [];
    };
  }, []);

  const onPigmentTap = useCallback(
    (swatch: Swatch) => {
      if (stateRef.current.phase !== 'placing') return;
      const engine = engineRef.current;
      const pigId = pigmentIdsRef.current.get(swatch.id);
      if (engine != null && pigId != null) {
        // Drop a single splat at a randomized position inside the canvas.
        // Each tap = one stamp; the dollop "cluster center" lives implicitly
        // in the engine's deposit canvas.
        const x = 0.2 + Math.random() * 0.6;
        const y = 0.25 + Math.random() * 0.5;
        engine.splatPigment({ x, y, dx: 0, dy: 0, pigmentId: pigId });
      }
      onStateChange(addDollopStamp(stateRef.current, swatch.id));
    },
    [onStateChange],
  );

  const onKnifeTap = useCallback(() => {
    if (stateRef.current.phase !== 'placing') return;
    if (stateRef.current.dollops.length === 0) return;

    onStateChange(beginMix(stateRef.current));

    // Stir animation: emit velocity-only swirl splats from a wandering
    // center for STIR_DURATION_MS. Velocity-only via splat(_, false) — no
    // dye added; pure motion stirs the existing deposits.
    const engine = engineRef.current;
    stirTimersRef.current.forEach((t) => clearTimeout(t));
    stirTimersRef.current = [];
    if (engine != null) {
      for (let i = 0; i < STIR_TICKS; i++) {
        stirTimersRef.current.push(
          setTimeout(() => {
            const t = i / STIR_TICKS;
            // Spiral path that loops twice across the canvas.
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
    onStateChange(newTarget(stateRef.current, Math.floor(Math.random() * 0x7fff_ffff)));
  }, [onStateChange]);

  const onTryAgain = useCallback(() => {
    stirTimersRef.current.forEach((t) => clearTimeout(t));
    stirTimersRef.current = [];
    engineRef.current?.clear();
    onStateChange(tryAgain(stateRef.current));
  }, [onStateChange]);

  const onClearMix = useCallback(() => {
    engineRef.current?.clear();
    onStateChange(clearDollops(stateRef.current));
  }, [onStateChange]);

  const onToggleRecipe = useCallback(() => {
    onStateChange(toggleShowRecipe(stateRef.current));
  }, [onStateChange]);

  // Avoid a layout flash by tracking the canvas-area size; not used for
  // anything else right now, but reserved for the spiral overlay later.
  const [, setCanvasDims] = useState({ width: 1, height: 1 });
  const onCanvasLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) setCanvasDims({ width, height });
  }, []);

  return (
    <View style={styles.root}>
      <Header state={state} />

      <View style={styles.canvasArea} onLayout={onCanvasLayout}>
        <FluidCanvas ref={engineRef} onReady={onEngineReady} style={styles.canvasFill} />
        {state.phase === 'mixing' && (
          <View pointerEvents="none" style={styles.canvasOverlay}>
            <Text style={styles.mixingText}>mixing…</Text>
          </View>
        )}
      </View>

      {state.phase === 'revealed' && <RevealPanel state={state} onToggleRecipe={onToggleRecipe} />}

      <PaletteRows
        disabled={state.phase !== 'placing'}
        onPigmentTap={onPigmentTap}
        onKnifeTap={onKnifeTap}
        canKnife={state.dollops.length > 0 && state.phase === 'placing'}
      />

      <ActionsRow
        phase={state.phase}
        hasDollops={state.dollops.length > 0}
        onNewTarget={onNewTarget}
        onTryAgain={onTryAgain}
        onClearMix={onClearMix}
      />
    </View>
  );
}

// ─── Header ───────────────────────────────────────────────────────────────

function Header({ state }: { state: ColorMatchState }) {
  const targetParts = recipePartsString(state.target.recipe);
  const scoreReady = state.phase === 'revealed' && state.swatchedScore != null;
  return (
    <View style={styles.header}>
      <View style={styles.targetCard}>
        <Text style={styles.cardLabel}>match this</Text>
        <View style={[styles.targetSwatch, { backgroundColor: state.target.hex }]} />
        <Text style={styles.targetParts}>{targetParts}</Text>
      </View>
      <View style={styles.scoreCard}>
        <Text style={styles.cardLabel}>score</Text>
        <Text style={styles.scoreValue}>
          {scoreReady ? Math.round(state.swatchedScore as number) : '—'}
        </Text>
        <Text style={styles.deltaE}>
          {scoreReady ? `ΔE ${perceptualDistance(state).toFixed(1)}` : 'paint to score'}
        </Text>
      </View>
    </View>
  );
}

function perceptualDistance(state: ColorMatchState): number {
  if (state.swatchedHex == null) return 0;
  // Imported inline to keep header rendering self-contained.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { hexToLab, deltaE2000 } = require('@afa/color-engine');
  return deltaE2000(hexToLab(state.swatchedHex), hexToLab(state.target.hex));
}

// ─── Reveal panel (post-mix) ──────────────────────────────────────────────

function RevealPanel({
  state,
  onToggleRecipe,
}: {
  state: ColorMatchState;
  onToggleRecipe: () => void;
}) {
  const yourInputs = mixInputsFromDollops(state.dollops);
  const yourParts = recipePartsString(yourInputs);
  const targetParts = recipePartsString(state.target.recipe);
  return (
    <View style={styles.revealPanel}>
      <View style={styles.revealHeader}>
        <View style={styles.swatchPair}>
          <View>
            <Text style={styles.smallLabel}>your mix</Text>
            <View style={[styles.smallSwatch, { backgroundColor: state.swatchedHex ?? '#000' }]} />
            <Text style={styles.hexText}>{state.swatchedHex}</Text>
          </View>
          <View>
            <Text style={styles.smallLabel}>target</Text>
            <View style={[styles.smallSwatch, { backgroundColor: state.target.hex }]} />
            <Text style={styles.hexText}>{state.target.hex}</Text>
          </View>
        </View>
        <Pressable onPress={onToggleRecipe} style={styles.linkBtn}>
          <Text style={styles.linkText}>
            {state.showRecipe ? 'hide recipes' : 'compare recipes'}
          </Text>
        </Pressable>
      </View>
      {state.hint != null && <Text style={styles.hintText}>{state.hint}</Text>}
      {state.showRecipe && (
        <View style={styles.recipeCompare}>
          <View style={styles.recipeCol}>
            <Text style={styles.smallLabel}>you</Text>
            <Text style={styles.recipeBody}>{yourParts || '—'}</Text>
            <NamedPigments inputs={yourInputs} />
          </View>
          <View style={styles.recipeCol}>
            <Text style={styles.smallLabel}>target</Text>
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

// ─── Palette rows + knife ─────────────────────────────────────────────────

function PaletteRows({
  disabled,
  onPigmentTap,
  onKnifeTap,
  canKnife,
}: {
  disabled: boolean;
  onPigmentTap: (s: Swatch) => void;
  onKnifeTap: () => void;
  canKnife: boolean;
}) {
  return (
    <View style={styles.paletteBlock}>
      <PaletteRow row={COOL_ROW} disabled={disabled} onTap={onPigmentTap} />
      <PaletteRow row={WARM_ROW} disabled={disabled} onTap={onPigmentTap} />
      <View style={styles.neutralRowWrap}>
        <PaletteRow row={NEUTRAL_ROW} disabled={disabled} onTap={onPigmentTap} />
        <Pressable
          onPress={onKnifeTap}
          disabled={!canKnife}
          style={[styles.knifeButton, !canKnife && styles.knifeDisabled]}
          accessibilityLabel="palette knife — mix and reveal score"
        >
          <Text style={styles.knifeIcon}>▲</Text>
        </Pressable>
      </View>
    </View>
  );
}

function PaletteRow({
  row,
  disabled,
  onTap,
}: {
  row: ReadonlyArray<Swatch>;
  disabled: boolean;
  onTap: (s: Swatch) => void;
}) {
  return (
    <View style={styles.paletteRow}>
      {row.map((swatch) => (
        <Pressable
          key={swatch.id}
          onPress={() => onTap(swatch)}
          disabled={disabled}
          style={[
            styles.swatchButton,
            { backgroundColor: swatch.hex },
            disabled && styles.swatchDisabled,
          ]}
          accessibilityLabel={`pigment ${swatch.name}`}
        />
      ))}
    </View>
  );
}

// ─── Actions ──────────────────────────────────────────────────────────────

function ActionsRow({
  phase,
  hasDollops,
  onNewTarget,
  onTryAgain,
  onClearMix,
}: {
  phase: ColorMatchState['phase'];
  hasDollops: boolean;
  onNewTarget: () => void;
  onTryAgain: () => void;
  onClearMix: () => void;
}) {
  return (
    <View style={styles.actions}>
      <Pressable style={styles.actionBtn} onPress={onNewTarget}>
        <Text style={styles.actionText}>new target</Text>
      </Pressable>
      {phase === 'revealed' ? (
        <Pressable style={styles.actionBtn} onPress={onTryAgain}>
          <Text style={styles.actionText}>try again</Text>
        </Pressable>
      ) : (
        <Pressable
          style={[styles.actionBtn, !hasDollops && styles.actionDisabled]}
          onPress={onClearMix}
          disabled={!hasDollops}
        >
          <Text style={styles.actionText}>clear</Text>
        </Pressable>
      )}
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'rgb(243, 229, 211)' },
  header: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 14,
  },
  targetCard: {
    flex: 2,
    backgroundColor: '#FCFBF7',
    borderRadius: 14,
    padding: 12,
  },
  scoreCard: {
    flex: 1,
    backgroundColor: '#FCFBF7',
    borderRadius: 14,
    padding: 12,
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  cardLabel: {
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 1,
    color: 'rgba(28,28,26,0.5)',
    marginBottom: 6,
  },
  targetSwatch: {
    height: 64,
    borderRadius: 10,
    backgroundColor: '#ccc',
  },
  targetParts: {
    marginTop: 8,
    fontStyle: 'italic',
    fontSize: 12,
    color: 'rgba(28,28,26,0.7)',
    fontVariant: ['tabular-nums'],
  },
  scoreValue: { fontSize: 34, fontWeight: '700', color: '#1c1c1a', fontVariant: ['tabular-nums'] },
  deltaE: { fontSize: 11, color: 'rgba(28,28,26,0.5)', fontVariant: ['tabular-nums'] },
  canvasArea: {
    flex: 1,
    marginHorizontal: 12,
    marginTop: 14,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#FCFBF7',
  },
  canvasFill: { flex: 1, width: '100%', height: '100%' },
  canvasOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mixingText: {
    fontSize: 22,
    color: 'rgba(28,28,26,0.6)',
    fontStyle: 'italic',
    backgroundColor: 'rgba(252,251,247,0.7)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
  },
  revealPanel: {
    marginHorizontal: 16,
    marginTop: 10,
    padding: 12,
    backgroundColor: '#FCFBF7',
    borderRadius: 14,
    gap: 10,
  },
  revealHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  swatchPair: { flexDirection: 'row', gap: 16 },
  smallLabel: {
    fontSize: 9,
    textTransform: 'uppercase',
    letterSpacing: 1,
    color: 'rgba(28,28,26,0.5)',
    marginBottom: 4,
  },
  smallSwatch: { width: 44, height: 44, borderRadius: 8 },
  hexText: {
    fontSize: 10,
    color: 'rgba(28,28,26,0.7)',
    fontVariant: ['tabular-nums'],
    marginTop: 3,
  },
  linkBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  linkText: { fontSize: 12, color: '#3a5a8a', textDecorationLine: 'underline' },
  hintText: {
    fontSize: 13,
    color: 'rgba(28,28,26,0.8)',
    fontStyle: 'italic',
  },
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
  paletteBlock: { paddingHorizontal: 12, paddingTop: 12, gap: 8, alignItems: 'center' },
  paletteRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  neutralRowWrap: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  swatchButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 2,
    borderColor: 'rgba(0,0,0,0.12)',
  },
  swatchDisabled: { opacity: 0.45 },
  knifeButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#1c1c1a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  knifeDisabled: { opacity: 0.35 },
  knifeIcon: { color: '#FCFBF7', fontSize: 18 },
  actions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
  },
  actionBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    backgroundColor: '#1c1c1a',
    borderRadius: 18,
  },
  actionDisabled: { opacity: 0.35 },
  actionText: { color: '#FCFBF7', fontSize: 13, fontWeight: '500' },
});
