/*
 * FluidShell — throwaway game-feel sandbox. NOT a shippable game mode.
 *
 * Purpose: mount the fluid engine inside a game-ish UI to play with target /
 * palette / submit affordances and feel out what's right before committing to
 * a real game-mode architecture. Code quality bar: "does this feel right when
 * I tap things?" Not: "is this production-ready?"
 *
 * Consumes @afa/fluid-engine via its public API only. Does not touch the
 * engine internals.
 *
 * Living branch: experiment/fluid-thin-shell. Don't merge to main.
 */

import { FluidCanvas, type DiagnosticReport, type FluidEngineHandle } from '@afa/fluid-engine';
import { PIGMENTS } from '@afa/paint-data';
import { useCallback, useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { PAINT_PALETTE, type PaintSwatch } from '../fluid-demo/paint';

type PointerState = { x: number; y: number; hasPrev: boolean };
type Tool = 'brush' | 'knife';

function pickRandomTargetHex(excludeHex?: string): string {
  // Random pigment hex from the data file. Simple sandbox approach; real game
  // mode will use pickRandomAchievableTarget from @afa/color-engine.
  const candidates = PIGMENTS.filter((p) => p.masstoneHex !== excludeHex);
  const pick = candidates[Math.floor(Math.random() * candidates.length)]!;
  return pick.masstoneHex;
}

export function FluidShell() {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [tool, setTool] = useState<Tool>('brush');
  const [targetHex, setTargetHex] = useState<string>(() => pickRandomTargetHex());
  const [diagnostics, setDiagnostics] = useState<DiagnosticReport | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const engineRef = useRef<FluidEngineHandle>(null);
  const swatchRef = useRef<PaintSwatch | undefined>(PAINT_PALETTE[0]);
  const toolRef = useRef<Tool>(tool);
  const pointerRef = useRef<PointerState>({ x: 0, y: 0, hasPrev: false });
  const dimsRef = useRef({ width: 1, height: 1 });

  // Keep refs current without re-creating gestures.
  swatchRef.current = PAINT_PALETTE[selectedIdx];
  toolRef.current = tool;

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
          const swatch = swatchRef.current;
          if (engine == null || swatch == null) return;
          const { width, height } = dimsRef.current;
          const x = e.x / width;
          const y = e.y / height;
          const prev = pointerRef.current;
          const addDye = toolRef.current === 'brush';
          if (prev.hasPrev) {
            engine.splatSegment(prev.x, prev.y, x, y, swatch.color, addDye);
          } else if (addDye) {
            // First update on a fresh stroke: drop a single dab. Knife mode
            // doesn't deposit, so skip the initial dab.
            engine.splat({ x, y, dx: 0, dy: 0, color: swatch.color });
          }
          pointerRef.current = { x, y, hasPrev: true };
        })
        .onFinalize(() => {
          engineRef.current?.clearVelocity();
          pointerRef.current = { x: 0, y: 0, hasPrev: false };
        }),
    [],
  );

  const onClear = useCallback(() => {
    engineRef.current?.clear();
  }, []);

  const onNewTarget = useCallback(() => {
    setTargetHex((prev) => pickRandomTargetHex(prev));
  }, []);

  const onSubmit = useCallback(() => {
    // Placeholder — real scoring lives in a future game-mode branch.
    // For sandbox iteration, just log so the button has a side effect.
    console.log('[FluidShell] submit pressed. target =', targetHex);
  }, [targetHex]);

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
      <FluidCanvas ref={engineRef} onReady={setDiagnostics} onFailure={setFailure} />
      {/*
       * GestureDetector needs a native view as its target. <FluidCanvas /> is a
       * forwardRef component whose ref slot is occupied by useImperativeHandle
       * (the engine handle), so the underlying GLView's native ref is unreachable
       * and gestures don't attach. Workaround: wrap a transparent absoluteFill
       * sibling View as the gesture target. UI elements layered above use
       * pointerEvents="box-none" so they still receive their own taps.
       */}
      <GestureDetector gesture={panGesture}>
        <View style={StyleSheet.absoluteFill} />
      </GestureDetector>

      {/* Target card — top-center */}
      <View pointerEvents="box-none" style={styles.targetCard}>
        <View style={styles.targetSwatch}>
          <View style={[styles.targetSwatchInner, { backgroundColor: targetHex }]} />
        </View>
        <View style={styles.targetText}>
          <Text style={styles.targetLabel}>match this</Text>
          <Text style={styles.targetHex}>{targetHex.toUpperCase()}</Text>
        </View>
        <Pressable onPress={onNewTarget} style={styles.smallButton}>
          <Text style={styles.smallButtonText}>new</Text>
        </Pressable>
      </View>

      {/* Tool toggle — top-left */}
      <View pointerEvents="box-none" style={styles.toolRow}>
        <Pressable
          onPress={() => setTool('brush')}
          style={[styles.tool, tool === 'brush' && styles.toolSelected]}
        >
          <Text style={styles.toolText}>brush</Text>
        </Pressable>
        <Pressable
          onPress={() => setTool('knife')}
          style={[styles.tool, tool === 'knife' && styles.toolSelected]}
        >
          <Text style={styles.toolText}>knife</Text>
        </Pressable>
      </View>

      {/* Swatch palette — bottom */}
      <View pointerEvents="box-none" style={styles.swatchRow}>
        {PAINT_PALETTE.map((s, i) => (
          <Pressable
            key={s.id}
            onPress={() => setSelectedIdx(i)}
            style={[
              styles.swatch,
              { backgroundColor: s.hex },
              i === selectedIdx && styles.swatchSelected,
            ]}
          />
        ))}
      </View>

      {/* Action row — bottom-right */}
      <View pointerEvents="box-none" style={styles.actionRow}>
        <Pressable onPress={onClear} style={styles.actionButton}>
          <Text style={styles.actionButtonText}>clear</Text>
        </Pressable>
        <Pressable onPress={onSubmit} style={[styles.actionButton, styles.submitButton]}>
          <Text style={[styles.actionButtonText, styles.submitButtonText]}>submit</Text>
        </Pressable>
      </View>

      {/* Tiny diagnostic readout — bottom-left */}
      {diagnostics != null && (
        <View pointerEvents="none" style={styles.diagBadge}>
          <Text style={styles.diagText}>{diagnostics.formatRGBA}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#f3e5d3', // canvas cream
  },

  // Target card (top, floating)
  targetCard: {
    position: 'absolute',
    top: 60,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(255,255,255,0.85)',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 14,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  targetSwatch: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: 'rgba(0,0,0,0.2)',
    overflow: 'hidden',
  },
  targetSwatchInner: { flex: 1 },
  targetText: { gap: 1 },
  targetLabel: {
    fontSize: 10,
    color: 'rgba(28,28,26,0.55)',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  targetHex: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1c1c1a',
    fontVariant: ['tabular-nums'],
  },
  smallButton: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(28,28,26,0.2)',
  },
  smallButtonText: { fontSize: 11, color: '#1c1c1a', fontWeight: '600' },

  // Tool row (top-left)
  toolRow: {
    position: 'absolute',
    top: 60,
    left: 16,
    flexDirection: 'row',
    gap: 6,
  },
  tool: {
    backgroundColor: 'rgba(255,255,255,0.85)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.15)',
  },
  toolSelected: {
    backgroundColor: '#1c1c1a',
    borderColor: '#1c1c1a',
  },
  toolText: { fontSize: 12, color: '#1c1c1a', fontWeight: '600' },

  // Swatch palette
  swatchRow: {
    position: 'absolute',
    bottom: 80,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
  },
  swatch: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: 'rgba(0,0,0,0.25)',
  },
  swatchSelected: {
    borderColor: '#1c1c1a',
    transform: [{ scale: 1.15 }],
  },

  // Action row (bottom)
  actionRow: {
    position: 'absolute',
    bottom: 24,
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  actionButton: {
    backgroundColor: 'rgba(255,255,255,0.85)',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.15)',
    minWidth: 90,
    alignItems: 'center',
  },
  actionButtonText: { fontSize: 13, color: '#1c1c1a', fontWeight: '600' },
  submitButton: { backgroundColor: '#1c1c1a' },
  submitButtonText: { color: '#fff' },

  // Diagnostic readout
  diagBadge: {
    position: 'absolute',
    bottom: 28,
    left: 16,
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  diagText: { color: 'rgba(255,255,255,0.85)', fontSize: 10 },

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
