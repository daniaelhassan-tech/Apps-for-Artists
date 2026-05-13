/*
 * Fluid-demo screen. Full-bleed GLView with the stable-fluids paint sim,
 * a small color-swatch overlay, and a diagnostics readout (format + sim res).
 *
 * Architecture note: this is a Phase 1 throwaway. Everything inside
 * apps/mobile/app/fluid-demo/ is vendored Dobryakov code and direct
 * expo-gl/gesture-handler wiring. If Phase 1 looks good, the simulator and
 * webgl helpers move into @afa/fluid-engine and this screen becomes a thin
 * consumer. See ./README.md for the design rationale.
 */

import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { PAINT_PALETTE, type PaintSwatch } from './paint';
import { FluidSimulation, PAINT_CONFIG, type DiagnosticReport } from './simulation';

type PointerState = {
  x: number;
  y: number;
  hasPrev: boolean;
};

type Props = {
  onExit?: () => void;
};

export function FluidDemo({ onExit }: Props) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [diagnostics, setDiagnostics] = useState<DiagnosticReport | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [fps, setFps] = useState(0);

  const simRef = useRef<FluidSimulation | null>(null);
  const swatchRef = useRef<PaintSwatch | undefined>(PAINT_PALETTE[0]);
  const pointerRef = useRef<PointerState>({ x: 0, y: 0, hasPrev: false });
  const dimsRef = useRef({ width: 1, height: 1 });
  const frameLoopRef = useRef<number | null>(null);
  // Tracks the last time a splat was emitted. Used by the render loop to
  // auto-freeze the sim when idle (paint settles instead of drifting).
  const lastInputTimeRef = useRef<number>(0);

  useEffect(() => {
    swatchRef.current = PAINT_PALETTE[selectedIdx];
  }, [selectedIdx]);

  const onContextCreate = useCallback((gl: ExpoWebGLRenderingContext) => {
    try {
      const sim = new FluidSimulation(gl);
      const reason = sim.failureReason();
      if (reason != null) {
        setFailure(reason);
        return;
      }
      simRef.current = sim;
      setDiagnostics(sim.diagnostics());

      let lastTime = Date.now();
      let fpsFrames = 0;
      let fpsTimer = 0;

      const render = () => {
        const now = Date.now();
        let dt = (now - lastTime) / 1000;
        // Clamp to a frame budget — large stalls (debug pauses, GC) shouldn't
        // teleport the dye field. Standard Dobryakov clamp.
        dt = Math.min(dt, 1 / 60);
        lastTime = now;

        // Auto-freeze: skip the sim step entirely when there's no recent
        // input. Paint stays exactly where it was placed, no drift. We still
        // render every frame so swatch changes / UI updates show.
        const idle =
          !pointerRef.current.hasPrev &&
          now - lastInputTimeRef.current > PAINT_CONFIG.IDLE_FREEZE_MS;
        if (!idle) sim.step(dt);
        sim.render();
        gl.endFrameEXP();

        fpsFrames++;
        fpsTimer += dt;
        if (fpsTimer >= 0.5) {
          setFps(Math.round(fpsFrames / fpsTimer));
          fpsFrames = 0;
          fpsTimer = 0;
        }

        frameLoopRef.current = requestAnimationFrame(render);
      };
      frameLoopRef.current = requestAnimationFrame(render);
    } catch (err) {
      setFailure(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    return () => {
      if (frameLoopRef.current != null) cancelAnimationFrame(frameLoopRef.current);
    };
  }, []);

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    dimsRef.current = { width: Math.max(1, width), height: Math.max(1, height) };
  }, []);

  // Pan gesture with runOnJS so the simulator (JS-thread) is callable directly.
  // Performance cost is fine — we have one gesture, splatSegment is cheap.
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
          const sim = simRef.current;
          const swatch = swatchRef.current;
          if (sim == null || swatch == null) return;
          const { width, height } = dimsRef.current;
          const x = e.x / width;
          const y = e.y / height;
          const prev = pointerRef.current;
          if (prev.hasPrev) {
            sim.splatSegment(prev.x, prev.y, x, y, swatch.color);
          } else {
            // First update — drop a single dab at the touch point.
            sim.splat({ x, y, dx: 0, dy: 0, color: swatch.color });
          }
          pointerRef.current = { x, y, hasPrev: true };
          lastInputTimeRef.current = Date.now();
        })
        .onFinalize(() => {
          // Wipe residual velocity so paint stops dead the instant you lift.
          // Without this, the back-edge keeps smearing during the freeze window.
          simRef.current?.clearVelocity();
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
      <GestureDetector gesture={panGesture}>
        <GLView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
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
            sim {diagnostics.simWidth}×{diagnostics.simHeight} · dye {diagnostics.dyeWidth}×
            {diagnostics.dyeHeight}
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
