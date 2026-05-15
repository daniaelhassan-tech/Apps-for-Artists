/*
 * Ultramarine — the paint app. Thin consumer of @afa/fluid-engine.
 *
 * Owns: the swatch palette, diagnostics overlay, optional back button, the
 * pan-gesture handler, and per-swatch state.
 *
 * Delegates: all GL context lifecycle, shader compilation, render loop,
 * idle-freeze, and the simulation passes to <FluidCanvas /> from the engine
 * package via its imperative ref API.
 *
 * If you're touching paint physics, do it in packages/fluid-engine. If you're
 * touching the app UI, this is the right file.
 */

import { FluidCanvas, type DiagnosticReport, type FluidEngineHandle } from '@afa/fluid-engine';
import { useCallback, useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { PAINT_PALETTE, type PaintSwatch } from './paint';

/**
 * Per-swatch pigment IDs returned by the engine's registry on first ready.
 * Indexed by PAINT_PALETTE position so splatPigment can skip the engine's
 * color-hash lookup on every pointer event.
 */
type PigmentIds = number[];

type PointerState = {
  x: number;
  y: number;
  hasPrev: boolean;
};

type Props = {
  onExit?: () => void;
};

export function Ultramarine({ onExit }: Props) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [diagnostics, setDiagnostics] = useState<DiagnosticReport | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [fps, setFps] = useState(0);

  const engineRef = useRef<FluidEngineHandle>(null);
  const swatchRef = useRef<PaintSwatch | undefined>(PAINT_PALETTE[0]);
  const swatchIdxRef = useRef<number>(0);
  const pigmentIdsRef = useRef<PigmentIds>([]);
  const pointerRef = useRef<PointerState>({ x: 0, y: 0, hasPrev: false });
  const dimsRef = useRef({ width: 1, height: 1 });

  // Keep swatchRef + swatchIdxRef current without re-creating gestures.
  swatchRef.current = PAINT_PALETTE[selectedIdx];
  swatchIdxRef.current = selectedIdx;

  const onEngineReady = useCallback((diag: DiagnosticReport) => {
    // Register the palette once so subsequent splats can use pigment IDs
    // directly (avoiding the engine's color-hash lookup on every pointer move).
    const engine = engineRef.current;
    if (engine != null) {
      pigmentIdsRef.current = PAINT_PALETTE.map((s) => engine.registerPigment(s.color));
    }
    setDiagnostics(diag);
  }, []);

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    dimsRef.current = { width: Math.max(1, width), height: Math.max(1, height) };
  }, []);

  // Pan gesture with runOnJS so the engine ref (JS-thread) is callable directly.
  // Performance cost is fine — one gesture, splatSegment is cheap.
  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .minDistance(0)
        .onBegin((e) => {
          const { width, height } = dimsRef.current;
          pointerRef.current = {
            x: e.x / width,
            y: e.y / height,
            hasPrev: false,
          };
        })
        .onUpdate((e) => {
          const engine = engineRef.current;
          const swatch = swatchRef.current;
          if (engine == null || swatch == null) return;
          const { width, height } = dimsRef.current;
          const x = e.x / width;
          const y = e.y / height;
          const prev = pointerRef.current;
          const pigId = pigmentIdsRef.current[swatchIdxRef.current];
          if (pigId == null) {
            // Engine ready callback hasn't run yet — fall back to the color form.
            if (prev.hasPrev) {
              engine.splatSegment(prev.x, prev.y, x, y, swatch.color);
            } else {
              engine.splat({ x, y, dx: 0, dy: 0, color: swatch.color });
            }
          } else if (prev.hasPrev) {
            engine.splatPigmentSegment(prev.x, prev.y, x, y, pigId);
          } else {
            engine.splatPigment({ x, y, dx: 0, dy: 0, pigmentId: pigId });
          }
          pointerRef.current = { x, y, hasPrev: true };
        })
        .onFinalize(() => {
          // Wipe residual velocity so paint stops dead the instant you lift.
          engineRef.current?.clearVelocity();
          pointerRef.current = { x: 0, y: 0, hasPrev: false };
        }),
    [],
  );

  if (failure != null) {
    return (
      <View style={styles.failureContainer}>
        <Text style={styles.failureTitle}>Fluid sim unavailable</Text>
        <Text style={styles.failureBody}>{failure}</Text>
        {onExit != null && (
          <Pressable onPress={onExit} style={styles.exitButton}>
            <Text style={styles.exitButtonText}>← Back</Text>
          </Pressable>
        )}
      </View>
    );
  }

  return (
    <View style={styles.root} onLayout={onLayout}>
      <FluidCanvas ref={engineRef} onReady={onEngineReady} onFailure={setFailure} onFps={setFps} />
      {/*
       * GestureDetector targets a transparent overlay View — not FluidCanvas
       * directly — because FluidCanvas's ref slot is occupied by the engine
       * handle (useImperativeHandle), making the GLView's native ref
       * unreachable for gesture attachment. Overlay sits on top of the canvas
       * and captures all touches; UI elements above use pointerEvents="box-none"
       * to keep their own taps working.
       */}
      <GestureDetector gesture={panGesture}>
        <View style={StyleSheet.absoluteFill} />
      </GestureDetector>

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

      {diagnostics != null && (
        <View pointerEvents="none" style={styles.diagOverlay}>
          <Text style={styles.diagText}>
            {diagnostics.formatRGBA}
            {diagnostics.supportLinearFiltering ? '' : ' · nearest-only'}
          </Text>
          <Text style={styles.diagText}>
            sim {diagnostics.simWidth}×{diagnostics.simHeight} · paint {diagnostics.dyeWidth}×
            {diagnostics.dyeHeight}
          </Text>
          <Text style={styles.diagText}>
            {diagnostics.approxLiveParticles}/{diagnostics.particleCount} particles ·{' '}
            {diagnostics.pigmentsRegistered} pigments
          </Text>
          <Text style={styles.diagText}>
            {fps} fps · {Platform.OS}
          </Text>
        </View>
      )}

      {onExit != null && (
        <Pressable onPress={onExit} style={styles.exitButton}>
          <Text style={styles.exitButtonText}>← Back</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#f3e5d3', // warm canvas cream
  },
  swatchRow: {
    position: 'absolute',
    bottom: 48,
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
  diagOverlay: {
    position: 'absolute',
    top: 60,
    right: 16,
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  diagText: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  exitButton: {
    position: 'absolute',
    top: 60,
    left: 16,
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
  },
  exitButtonText: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 13,
    fontWeight: '600',
  },
  failureContainer: {
    flex: 1,
    backgroundColor: '#1a1612',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  failureTitle: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 12,
  },
  failureBody: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
});
