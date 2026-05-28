/*
 * <FluidCanvas /> — the React component that mounts the fluid simulation
 * inside an expo-gl GLView and exposes an imperative ref API for consumers.
 *
 * Consumers (demo screens, game modes) handle gesture input + their own UI
 * and call methods on the ref to drive the sim. The canvas owns:
 *   - GL context lifecycle
 *   - The render loop (RAF + auto-freeze on idle)
 *   - Cleanup on unmount
 *   - Diagnostics reporting via onReady / diagnostics()
 *
 * The canvas does NOT know about pigments, palettes, target colors,
 * scoring, recipes, or game rules. It speaks SplatInput (normalized 0..1
 * coords + linear-RGB color triple) and nothing else.
 */

import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  type ForwardedRef,
} from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { PAINT_CONFIG, type FluidConfig } from './config';
import { FluidSimulation } from './simulation';
import type { DiagnosticReport, FluidEngineHandle, SplatInput, SplatPigmentInput } from './types';

export type FluidCanvasProps = {
  /** Partial override on PAINT_CONFIG. Anything not provided uses the default. */
  config?: Partial<FluidConfig>;
  /**
   * Called once after the sim is initialized and the GL context is ready.
   * Receives the diagnostic report (WebGL caps, framebuffer sizes).
   */
  onReady?: (diagnostics: DiagnosticReport) => void;
  /**
   * Called if the device cannot run the sim (typically: no half-float color
   * buffer support) or if context creation throws.
   */
  onFailure?: (reason: string) => void;
  /**
   * Optional FPS callback. Fires every ~500ms with the measured FPS.
   * Useful for diagnostics overlays.
   */
  onFps?: (fps: number) => void;
  /** Style override merged with absoluteFill. */
  style?: StyleProp<ViewStyle>;
};

const DEFAULT_DIAG: DiagnosticReport = {
  isWebGL2: false,
  formatRGBA: 'pending',
  supportLinearFiltering: false,
  simWidth: 0,
  simHeight: 0,
  dyeWidth: 0,
  dyeHeight: 0,
  particleCount: 0,
  approxLiveParticles: 0,
  pigmentsRegistered: 0,
};

export const FluidCanvas = forwardRef(function FluidCanvas(
  props: FluidCanvasProps,
  ref: ForwardedRef<FluidEngineHandle>,
) {
  const { config: configOverride, onReady, onFailure, onFps, style } = props;
  const simRef = useRef<FluidSimulation | null>(null);
  const frameLoopRef = useRef<number | null>(null);
  // Tracks the timestamp of the most recent imperative call (splat, etc.).
  // The render loop uses this to auto-freeze the sim once input is idle.
  const lastInputTimeRef = useRef<number>(0);
  // Locked at construction so the render loop reads a stable value.
  const configRef = useRef<FluidConfig>({ ...PAINT_CONFIG, ...configOverride });

  // Latest callbacks held in refs so the GL onContextCreate closure (which
  // runs once and lives for the canvas's lifetime) reads current values
  // without needing to re-create when props change.
  const onReadyRef = useRef(onReady);
  const onFailureRef = useRef(onFailure);
  const onFpsRef = useRef(onFps);
  useEffect(() => {
    onReadyRef.current = onReady;
    onFailureRef.current = onFailure;
    onFpsRef.current = onFps;
  }, [onReady, onFailure, onFps]);

  useImperativeHandle(
    ref,
    () => ({
      registerPigment(rgb) {
        return simRef.current?.registerPigment(rgb) ?? 0;
      },
      splat(input: SplatInput, addDye: boolean = true) {
        simRef.current?.splat(input, addDye);
        lastInputTimeRef.current = Date.now();
      },
      splatPigment(input: SplatPigmentInput, addDye: boolean = true) {
        simRef.current?.splatPigment(input, addDye);
        lastInputTimeRef.current = Date.now();
      },
      splatSegment(prevX, prevY, x, y, color, addDye = true) {
        simRef.current?.splatSegment(prevX, prevY, x, y, color, addDye);
        lastInputTimeRef.current = Date.now();
      },
      splatPigmentSegment(prevX, prevY, x, y, pigmentId, addDye = true) {
        simRef.current?.splatPigmentSegment(prevX, prevY, x, y, pigmentId, addDye);
        lastInputTimeRef.current = Date.now();
      },
      clear() {
        simRef.current?.clear();
      },
      clearVelocity() {
        simRef.current?.clearVelocity();
      },
      diagnostics() {
        return simRef.current?.diagnostics() ?? DEFAULT_DIAG;
      },
      setConfig(partial) {
        simRef.current?.setConfig(partial);
        Object.assign(configRef.current, partial);
      },
    }),
    [],
  );

  const onContextCreate = useCallback((gl: ExpoWebGLRenderingContext) => {
    try {
      const sim = new FluidSimulation(gl, configRef.current);
      const reason = sim.failureReason();
      if (reason != null) {
        onFailureRef.current?.(reason);
        return;
      }
      simRef.current = sim;
      onReadyRef.current?.(sim.diagnostics());

      let lastTime = Date.now();
      let fpsFrames = 0;
      let fpsTimer = 0;

      const render = () => {
        const now = Date.now();
        // Clamp dt so long stalls (GC, debugger) don't teleport the dye.
        let dt = (now - lastTime) / 1000;
        dt = Math.min(dt, 1 / 60);
        lastTime = now;

        // Auto-freeze: skip the sim step when no input has happened for the
        // IDLE_FREEZE_MS window. Paint stays exactly where it was placed.
        const idle = now - lastInputTimeRef.current > configRef.current.IDLE_FREEZE_MS;
        if (!idle) sim.step(dt);
        sim.render();
        gl.endFrameEXP();

        fpsFrames++;
        fpsTimer += dt;
        if (fpsTimer >= 0.5) {
          onFpsRef.current?.(Math.round(fpsFrames / fpsTimer));
          fpsFrames = 0;
          fpsTimer = 0;
        }

        frameLoopRef.current = requestAnimationFrame(render);
      };
      frameLoopRef.current = requestAnimationFrame(render);
    } catch (err) {
      onFailureRef.current?.(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    return () => {
      if (frameLoopRef.current != null) cancelAnimationFrame(frameLoopRef.current);
    };
  }, []);

  return <GLView style={[StyleSheet.absoluteFill, style]} onContextCreate={onContextCreate} />;
});
