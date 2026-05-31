/*
 * Color-match mode UI. Thin React wiring on top of the engine in
 * ./engine. Renderer: @afa/fluid-engine <FluidCanvas>.
 *
 * Layout — paint-chip cards on top, score sits below them in-flow:
 *
 *   ┌──────────────────────────────────────────────────────────────┐
 *   │   +                                                   ↺      │ new color (top-left); top-right stack:
 *   │                                                       ▏      │   reset ↺, then knife + 🌀 (ToolStack)
 *   │       ┌────────────┐     ┌────────────┐                      │
 *   │       │ TARGET COL │     │ YOUR MIX   │                      │ paint-chip cards
 *   │       │            │     │ ←dealt in  │                      │ side-by-side; the
 *   │       ├────────────┤     ├────────────┤                      │ "your mix" chip
 *   │       │  name      │     │  name      │                      │ animates in like
 *   │       │  recipe…   │     │  recipe…   │                      │ dealing a card
 *   │       └────────────┘     └────────────┘                      │
 *   │                                                              │
 *   │                   ┌──────────────┐                           │ score+hint card,
 *   │                   │      87      │                           │ in-flow under chips
 *   │                   │ MATCH · ΔE 2 │                           │ (recipe never gets
 *   │                   │  "So close." │                           │  occluded now)
 *   │                   └──────────────┘                           │
 *   │                                                              │
 *   │                  <FluidCanvas>                               │
 *   │                                                              │
 *   ╞══════════════════════════════════════════════════════════════╡
 *   │  PaletteTray — 6×2 dollop grid on a full-width paper-warm shelf │
 *   └──────────────────────────────────────────────────────────────┘
 *
 * Reveal flow:
 *   - Pre-reveal: only the target chip exists, centered.
 *   - On `finalizeMix`: target chip slides left into its 2-card position;
 *     "your mix" chip enters from below with a tilt + spring (dealt-card
 *     feel); score badge fades in over the canvas with a small delay.
 *   - Re-mix: tapping the swirl while revealed runs the stir again and
 *     updates the "your mix" chip + score in place.
 *
 * Score source of truth: the analytical SubtractiveMixer over the recipe
 * accumulated in state.dollops. The fluid sim is the visual surface.
 */

import { describeHex, nameForHex, type RandomTarget } from '@afa/color-engine';
import {
  DebugConfigPanel,
  FluidCanvas,
  MIX_PRESET,
  type FluidConfig,
  type FluidEngineHandle,
} from '@afa/fluid-engine';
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
  colorMatchStateForTarget,
  finalizeMix,
  mixedTruthK,
  mixInputsFromDollops,
  newTarget,
  scoreColorMatchState,
  tryAgain,
  type ColorMatchScore,
  type ColorMatchState,
  type ColorMatchTool,
} from './engine';
import { DEFAULT_PIGMENT_INDEX, PALETTE, swatchFor, type Swatch } from './palette';
// Shared UI assets live in packages/UI-assets/. Modes reach across via
// relative require; Metro resolves and staging's build.mjs inlines the
// asset as a data URI in website.html. Transparent-background PNG.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const KnifeImage = require('../../../packages/UI-assets/PaletteKnife.png');

// ─── Tuning knobs ──────────────────────────────────────────────────────────

// Vortex used by "fully mix". A real forced-vortex velocity field (tangential
// speed peaks near center, falls to zero at outer rim), plus `setRecipeTargetK`
// + `RECIPE_PULL` so the canvas color converges toward analytical truth while
// the paint physically swirls. A final `homogenize` locks in the truth color.
// Vortex duration extended from 1400 → 2400 ms (and ticks 28 → 48 so each
// tick still fires ~50 ms apart, keeping the per-tick stir energy constant).
// Peak velocity unchanged — more time on the field, not a harder spin — so
// RECIPE_PULL has enough integrated frames to bring the canvas close to the
// analytical truth without needing a homogenize snap at the end.
const VORTEX_DURATION_MS = 2400;
const VORTEX_TICKS = 48;
const VORTEX_TICK_MS = Math.round(VORTEX_DURATION_MS / VORTEX_TICKS);
const VORTEX_RINGS = 4;
const VORTEX_RING_SAMPLES = 8;
const VORTEX_RADIUS = 0.42;
const VORTEX_PEAK_VELOCITY = 0.22;

const KNIFE_SMEAR_GAIN_UI = 5;

const TOAST_AUTO_FADE_MS = 9000;
const TOAST_FADE_DURATION_MS = 600;

const RESET_LONG_PRESS_MS = 500;

// Card geometry. Two chips fit comfortably on a 360pt screen with margin.
// Body is sized for the worst case (2-line name + 4-pigment recipe) so
// the layout doesn't reflow when the reveal lands.
const CHIP_WIDTH = 138;
const CHIP_COLOR_HEIGHT = 100;
const CHIP_BODY_HEIGHT = 120;
const CHIPS_GAP = 14;
// Pre-reveal we shift the whole 2-chip row RIGHT by half a chip's worth
// so the (left) target chip appears visually centered. On reveal the row
// shifts back to 0, so both chips fall on either side of center.
const ROW_OFFSET_CENTERED = (CHIP_WIDTH + CHIPS_GAP) / 2;
// "Your mix" chip starts below the canvas, tilted, and translates up.
const DEAL_START_TRANSLATE_Y = 220;
const DEAL_START_ROTATE_DEG = 18;

// Hand-tuned mixing rheology + impasto texture from MIX_PRESET (Bingham
// yield stress, shear thinning, velocity dissipation, height-noise mountain
// relief). Game-specific visual / gameplay knobs overlay on top.
const GAME_PAINT_CONFIG: Partial<FluidConfig> = {
  ...MIX_PRESET,
  SPRITE_PX: 14,
  WET_SHEEN: 0.7,
  OPACITY_K: 3.0,
  SPLAT_RADIUS: 0.22,
  MASS_DECAY: 0.6,
  KNIFE_SMEAR_GAIN: 1.2,
};

// PALETTE_ROWS comes from ./palette pre-grouped into cool / warm /
// neutral rows so the UI doesn't need to know the structure.

/**
 * Props for ColorMatchScreen. Extends the standard GameModeProps with an
 * optional `externalTarget` — when supplied, the screen resets its state
 * to a fresh "placing" phase centered on that target whenever the target's
 * hex differs from what state currently holds. Cumulative stats
 * (`mixesCompleted`, `lastZenIndex`) carry over.
 *
 * The seeded `initialState(seed)` path is untouched. Color-match-game's own
 * GameMode wiring never sets `externalTarget`; photo-paint-game (and any
 * future consumer driving the screen against a known target) does.
 *
 * Internal API — color-match-game does not call this from itself.
 */
export interface ColorMatchScreenProps extends GameModeProps<ColorMatchState, ColorMatchScore> {
  readonly externalTarget?: RandomTarget;
  /**
   * Optional restriction of the dock to a subset of pigment ids. When
   * supplied, the palette grid and selectable swatches are filtered to
   * only these pigments (in PALETTE's canonical row-major order — cool /
   * warm / neutral).
   *
   * Use cases: the journey shell's active-palette swap (Carder, custom
   * sets), and Value Lesson's progression (white + black, then add
   * Ultramarine).
   *
   * Omitting it falls back to the full 12-pigment PALETTE.
   */
  readonly paletteSubsetIds?: readonly string[];
  /**
   * When true (default), the "+" new-color button is rendered and the
   * long-press-to-reset gesture also rerolls the target. When false, both
   * affordances are hidden — used in TodaysMix (the daily target must not
   * be re-rollable) and ValueLesson (each round has a fixed curated target).
   */
  readonly allowNewTarget?: boolean;
  /**
   * When true, the floating score badge that appears over the canvas on
   * reveal is suppressed. Wrappers that render their own ScoreCard
   * (TodaysMix's running best, ValueLesson's value-only score) use this
   * to avoid showing two scores at once.
   */
  readonly hideInternalScoreBadge?: boolean;
}

export function ColorMatchScreen({
  state,
  onStateChange,
  externalTarget,
  paletteSubsetIds,
  allowNewTarget = true,
  hideInternalScoreBadge = false,
}: ColorMatchScreenProps) {
  const engineRef = useRef<FluidEngineHandle>(null);
  // Re-render trigger so <DebugConfigPanel> mounts with a non-null engine
  // prop once the canvas is ready. engineRef stays the hot-path source of truth.
  const [debugEngine, setDebugEngine] = useState<FluidEngineHandle | null>(null);
  const pigmentIdsRef = useRef<Map<string, number>>(new Map());
  const stirTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const canvasDimsRef = useRef({ width: 1, height: 1 });
  const prevRef = useRef<{ x: number; y: number; has: boolean }>({ x: 0, y: 0, has: false });

  const stateRef = useRef(state);
  stateRef.current = state;

  // Active palette: full PALETTE when paletteSubsetIds is not provided,
  // otherwise PALETTE filtered to those ids (preserving canonical order).
  // Re-chunked into rows for the grid; DEFAULT_PIGMENT_INDEX in the
  // unfiltered list may be absent — fall back to index 0 when so.
  const activePalette = useMemo(() => {
    if (paletteSubsetIds == null || paletteSubsetIds.length === 0) return PALETTE;
    const set = new Set(paletteSubsetIds);
    return PALETTE.filter((s) => set.has(s.id));
  }, [paletteSubsetIds]);
  const defaultIdxInActive = useMemo(() => {
    const def = activePalette.findIndex(
      (s, i) => i === DEFAULT_PIGMENT_INDEX || s.id === PALETTE[DEFAULT_PIGMENT_INDEX]?.id,
    );
    return def >= 0 ? def : 0;
  }, [activePalette]);

  const [selectedIdx, setSelectedIdx] = useState(defaultIdxInActive);
  const [tool, setTool] = useState<ColorMatchTool>('brush');

  // If the active palette changes (Studio Mix swap, value-lesson round
  // advance), keep the selection valid.
  useEffect(() => {
    if (selectedIdx >= activePalette.length) {
      setSelectedIdx(0);
    }
  }, [activePalette, selectedIdx]);

  const selectedRef = useRef(selectedIdx);
  selectedRef.current = selectedIdx;
  const activePaletteRef = useRef(activePalette);
  activePaletteRef.current = activePalette;
  const toolRef = useRef(tool);
  toolRef.current = tool;

  // Zen toast: fades on first interaction or after a safety timeout.
  const toastOpacity = useRef(new Animated.Value(1)).current;
  const [toastMounted, setToastMounted] = useState(true);
  const toastFadedRef = useRef(false);

  // Spin the swirl icon while mixing.
  const swirlSpin = useRef(new Animated.Value(0)).current;

  // Card reveal animation.
  //   - rowOffset: translateX on the whole 2-chip row. Pre-reveal = +half-chip
  //     (so the target chip appears centered with the right slot empty);
  //     post-reveal = 0 (both chips sit symmetrically around center).
  //   - mixY / mixRotateValue / mixOpacity: the dealt-card entry on the
  //     right chip — slides up from below with a small rotation.
  //   - scoreOpacity: floating score badge fades in after the cards land.
  const rowOffset = useRef(new Animated.Value(ROW_OFFSET_CENTERED)).current;
  const mixY = useRef(new Animated.Value(DEAL_START_TRANSLATE_Y)).current;
  const mixRotateValue = useRef(new Animated.Value(DEAL_START_ROTATE_DEG)).current;
  const mixOpacity = useRef(new Animated.Value(0)).current;
  const scoreOpacity = useRef(new Animated.Value(0)).current;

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

  // Sync externalTarget into state. When the consumer supplies a target (e.g.
  // photo-paint-game driving its card stack) and the hex differs from what
  // state currently holds, reset the screen to a fresh "placing" phase
  // centered on the new target. Cumulative stats carry over via
  // colorMatchStateForTarget(target, prev).
  //
  // Guarded by the hex comparison so the effect doesn't re-fire on every
  // state change — only when the target itself changes.
  useEffect(() => {
    if (externalTarget != null && externalTarget.hex !== stateRef.current.target.hex) {
      onStateChange(colorMatchStateForTarget(externalTarget, stateRef.current));
    }
  }, [externalTarget, onStateChange]);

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

  // Card reveal / un-reveal animation. The mix chip deals in only when
  // phase === 'revealed' — i.e., once the stir completes and
  // swatchedHex is real. Sliding it in during 'mixing' would show the
  // target-hex placeholder, reading like "the target appeared twice"
  // for the brief stir window.
  useEffect(() => {
    const isRevealed = state.phase === 'revealed';
    if (isRevealed) {
      Animated.parallel([
        Animated.spring(rowOffset, {
          toValue: 0,
          useNativeDriver: true,
          friction: 8,
          tension: 60,
        }),
        Animated.spring(mixY, {
          toValue: 0,
          useNativeDriver: true,
          friction: 6,
          tension: 40,
        }),
        Animated.spring(mixRotateValue, {
          toValue: 0,
          useNativeDriver: true,
          friction: 7,
          tension: 50,
        }),
        Animated.timing(mixOpacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.timing(scoreOpacity, {
          toValue: 1,
          duration: 280,
          delay: 220,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      // Back to placing — collapse to single centered target chip.
      Animated.parallel([
        Animated.timing(rowOffset, {
          toValue: ROW_OFFSET_CENTERED,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.timing(mixY, {
          toValue: DEAL_START_TRANSLATE_Y,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.timing(mixRotateValue, {
          toValue: DEAL_START_ROTATE_DEG,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.timing(mixOpacity, { toValue: 0, duration: 180, useNativeDriver: true }),
        Animated.timing(scoreOpacity, { toValue: 0, duration: 180, useNativeDriver: true }),
      ]).start();
    }
  }, [state.phase, rowOffset, mixY, mixRotateValue, mixOpacity, scoreOpacity]);

  const onEngineReady = useCallback(() => {
    const engine = engineRef.current;
    if (engine == null) return;
    const map = new Map<string, number>();
    for (const swatch of PALETTE) map.set(swatch.id, engine.registerPigment(swatch.color));
    pigmentIdsRef.current = map;
    setDebugEngine(engine);
  }, []);

  useEffect(() => {
    if (state.dollops.length === 0 && state.phase === 'placing') {
      engineRef.current?.clear();
    }
  }, [state.dollops.length, state.phase]);

  // Tool ↔ engine wiring. When the user picks up the knife, suspend particle
  // deposition so paint from earlier brushwork doesn't keep re-dumping its
  // original pigment K into the canvas every frame and undo the knife's mix.
  // When they pick the brush back up, resume.
  useEffect(() => {
    engineRef.current?.setPigmentEmission(tool === 'brush');
  }, [tool]);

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
      const swatch = activePaletteRef.current[selectedRef.current];
      const pigId = swatch ? pigmentIdsRef.current.get(swatch.id) : undefined;
      if (!swatch || pigId == null) return;
      if (hasPrev) {
        const prev = prevRef.current;
        engine.splatPigmentSegment(prev.x, prev.y, xN, yN, pigId);
      } else {
        engine.splatPigment({ x: xN, y: yN, dx: 0, dy: 0, pigmentId: pigId });
      }
      const nextState = addDollopStamp(stateRef.current, swatch.id);
      onStateChange(nextState);
      // Refresh the analytical truth-K for the new recipe so ambient recipe-pull
      // during knife strokes drifts toward the up-to-date mix — not the stale
      // target frozen at vortex start. `mixedTruthK` returns null when the
      // recipe is empty; passing null disables the pull.
      engine.setRecipeTargetK(mixedTruthK(nextState));
    },
    [onStateChange],
  );

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .minDistance(0)
        .onBegin((e) => {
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
    if (engine == null) {
      stirTimersRef.current.push(
        setTimeout(() => onStateChange(finalizeMix(stateRef.current)), 80),
      );
      return;
    }

    // Tell the engine where the canvas should converge: per-frame `RECIPE_PULL`
    // lerps every painted pixel toward this K while the vortex spins. During
    // normal painting RECIPE_PULL is intentionally tiny (0.02) so the canvas
    // doesn't visibly drift between strokes — but during the explicit stir
    // we want strong convergence, so we crank it 6× then restore at the end.
    // At 0.12/frame the canvas reaches ~98% of truth in ~30 frames (~500 ms),
    // visibly mixing in over the first half of the vortex.
    const truthK = mixedTruthK(stateRef.current);
    if (truthK != null) {
      engine.setRecipeTargetK(truthK);
      engine.updateConfig({ RECIPE_PULL: 0.12 });
    }

    for (let tick = 0; tick < VORTEX_TICKS; tick++) {
      stirTimersRef.current.push(
        setTimeout(() => {
          const tProgress = tick / VORTEX_TICKS;
          // Ease-in / ease-out intensity envelope, peaks mid-stir.
          const intensity = 4 * tProgress * (1 - tProgress);
          // Phase shift per tick so the ring rotates between frames.
          const phase = tProgress * Math.PI * 2;
          for (let ring = 0; ring < VORTEX_RINGS; ring++) {
            const r = VORTEX_RADIUS * ((ring + 0.5) / VORTEX_RINGS);
            // Forced-vortex profile: tangential speed strongest near center,
            // zero at outer rim. Real rigid-body rotation feel.
            const vMag = VORTEX_PEAK_VELOCITY * (1 - r / VORTEX_RADIUS) * intensity;
            for (let s = 0; s < VORTEX_RING_SAMPLES; s++) {
              const ang = phase + (s / VORTEX_RING_SAMPLES) * Math.PI * 2;
              const cx = 0.5 + Math.cos(ang) * r;
              const cy = 0.5 + Math.sin(ang) * r;
              const tang = ang + Math.PI / 2;
              const dx = Math.cos(tang) * vMag;
              const dy = Math.sin(tang) * vMag;
              engine.splat({ x: cx, y: cy, dx, dy, color: { r: 0, g: 0, b: 0 } }, false);
            }
          }
        }, tick * VORTEX_TICK_MS),
      );
    }

    stirTimersRef.current.push(
      setTimeout(() => {
        // Disable the per-frame pull so subsequent gestures don't keep tugging
        // and restore RECIPE_PULL to its low painting-time value so the play
        // phase doesn't drag every pixel toward the truth K.
        if (truthK != null) {
          engine.setRecipeTargetK(null);
          engine.updateConfig({ RECIPE_PULL: 0.02 });
        }
        onStateChange(finalizeMix(stateRef.current));
      }, VORTEX_DURATION_MS),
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

  const score = scoreColorMatchState(state);
  const targetDisplayName = useMemo(
    () => deriveTargetName(state.target.hex, state.target.name),
    [state.target.hex, state.target.name],
  );
  const yourMixDisplayName = useMemo(() => deriveMixName(state.swatchedHex), [state.swatchedHex]);
  const targetRecipe = useMemo(() => recipeLines(state.target.recipe), [state.target.recipe]);
  const yourMixRecipe = useMemo(
    () => recipeLines(mixInputsFromDollops(state.dollops)),
    [state.dollops],
  );
  const canFullyMix = state.dollops.length > 0 && state.phase !== 'mixing';
  const mixRotateString = mixRotateValue.interpolate({
    inputRange: [0, 30],
    outputRange: ['0deg', '30deg'],
  });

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

        {/* Cards row + score card. The 2-chip row is translateX'd:
            pre-reveal it's offset so the target chip appears centered with
            the right slot empty; on reveal the row recenters so both chips
            sit symmetrically. The right chip also springs in from below.
            Score card sits in-flow below the chips so it never occludes
            either recipe. */}
        <View pointerEvents="box-none" style={styles.cardsArea}>
          <Animated.View
            style={[styles.cardsRow, { transform: [{ translateX: rowOffset }] }]}
            pointerEvents="box-none"
          >
            <View style={styles.chipWrapper} pointerEvents="box-none">
              <PaintChip
                hex={state.target.hex}
                name={targetDisplayName}
                // Don't expose the target recipe until the player has
                // committed (full-mix tapped). 'placing' = hidden ("cheat
                // sheet" would be in plain view); 'mixing' and 'revealed'
                // both show it. Re-mixes stay in non-placing so the
                // recipe remains visible across them.
                recipe={state.phase === 'placing' ? [] : targetRecipe}
                recipePlaceholder={null}
              />
            </View>
            <Animated.View
              style={[
                styles.chipWrapper,
                styles.chipWrapperRight,
                {
                  opacity: mixOpacity,
                  transform: [{ translateY: mixY }, { rotate: mixRotateString }],
                },
              ]}
              pointerEvents="box-none"
            >
              <PaintChip
                hex={state.swatchedHex ?? state.target.hex}
                name={yourMixDisplayName}
                recipe={yourMixRecipe}
                tentative={state.phase === 'mixing'}
              />
            </Animated.View>
          </Animated.View>
          {!hideInternalScoreBadge && (
            <Animated.View
              pointerEvents="none"
              style={[styles.scoreBadge, { opacity: scoreOpacity }]}
            >
              <Text style={styles.scoreNumber}>{Math.round(score.score)}</Text>
              <Text style={styles.scoreLabel}>match · ΔE {score.deltaE.toFixed(1)}</Text>
              {state.hint != null && <Text style={styles.hintText}>{state.hint}</Text>}
            </Animated.View>
          )}
        </View>

        {/* Persistent top-bar buttons: new-color (top-left), reset (top-right).
            New-color is hidden when allowNewTarget=false (TodaysMix /
            ValueLesson); long-press on Reset only rerolls when allowed. */}
        {allowNewTarget && <NewColorButton onPress={onNewTarget} />}
        <ResetButton onTap={onResetTap} onLongPress={allowNewTarget ? onNewTarget : onResetTap} />
        <ToolStack
          tool={tool}
          disabled={state.phase === 'mixing'}
          canFullyMix={canFullyMix}
          swirlSpin={swirlSpin}
          onToggleKnife={onToggleKnife}
          onFullyMix={onFullyMix}
        />

        {/* Zen toast: large semi-transparent text in canvas center, only
            while placing and before the first dollop is placed. */}
        {toastMounted && state.phase === 'placing' && state.dollops.length === 0 && (
          <Animated.View pointerEvents="none" style={[styles.toastWrap, { opacity: toastOpacity }]}>
            <Text style={styles.toastText}>Start mixing.</Text>
          </Animated.View>
        )}
      </View>

      <PaletteBlock
        selectedIdx={selectedIdx}
        tool={tool}
        disabled={state.phase === 'mixing'}
        onPickPigment={onPickPigment}
        palette={activePalette}
      />
      {/* Tuning HUD. Web-only, gated by ?dev=1 query string. Hot-updates
          the running engine; never renders on native. phase="mix" seeds
          sliders from MIX_PRESET so rheology knobs match what's running. */}
      <DebugConfigPanel engine={debugEngine} phase="mix" />
    </View>
  );
}

// ─── Paint chip ────────────────────────────────────────────────────────────

interface RecipeLine {
  pigmentId: string;
  hex: string;
  text: string;
}

function PaintChip({
  hex,
  name,
  recipe,
  recipePlaceholder = null,
  tentative = false,
}: {
  hex: string;
  /** Display name + whether it came from the curated catalog (a real
   *  paint name) or from the procedural describeHex fallback. The two
   *  are styled differently so the player can tell at a glance which
   *  is which. */
  name: DisplayName;
  recipe: ReadonlyArray<RecipeLine>;
  /** Optional italic hint shown in the recipe slot when `recipe` is empty.
   *  E.g. "mix to reveal" for the target chip pre-reveal. */
  recipePlaceholder?: string | null;
  tentative?: boolean;
}) {
  return (
    <View style={[styles.chip, tentative && styles.chipTentative]}>
      <View style={[styles.chipColor, { backgroundColor: hex }]} />
      <View style={styles.chipBody}>
        <Text
          style={[
            styles.chipName,
            name.isPainterly ? styles.chipNamePainterly : styles.chipNameDescriptive,
          ]}
          numberOfLines={2}
        >
          {name.text}
        </Text>
        <View style={styles.chipRecipe}>
          {recipe.length === 0 ? (
            <Text style={styles.chipRecipeHint}>{recipePlaceholder ?? '—'}</Text>
          ) : (
            recipe.map((line) => (
              <View key={line.pigmentId} style={styles.chipRecipeRow}>
                <View style={[styles.chipRecipeDot, { backgroundColor: line.hex }]} />
                <Text style={styles.chipRecipeText} numberOfLines={1}>
                  {line.text}
                </Text>
              </View>
            ))
          )}
        </View>
      </View>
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

// ─── New-color button (top-left, persistent) ──────────────────────────────
// Plus glyph reads as "give me another one." Distinct from the reset's ↺
// (which clears the current mix) so the two affordances don't collide.

function NewColorButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      style={styles.newColorButton}
      accessibilityLabel="new color — generate a new target to match"
    >
      <Text style={styles.newColorIcon}>{'+'}</Text>
    </Pressable>
  );
}

// ─── Palette block: extensible grid + knife column + swirl ────────────────

function PaletteBlock({
  selectedIdx,
  tool,
  disabled,
  onPickPigment,
  palette,
}: {
  selectedIdx: number;
  tool: ColorMatchTool;
  disabled: boolean;
  onPickPigment: (idx: number) => void;
  palette: ReadonlyArray<Swatch>;
}) {
  // Read-out of the currently-selected tool. Shown above the tray so
  // the player can see which pigment / tool they're painting with as
  // they're working on the canvas.
  const selectedSwatch = palette[selectedIdx];
  const selectedLabel =
    tool === 'knife'
      ? 'Palette Knife — smears, no paint'
      : selectedSwatch
        ? `${selectedSwatch.name} · ${selectedSwatch.id}`
        : '';
  // PaletteTray pattern (designsystem.md §8): full-width shelf laying the
  // active palette out as a 6-column grid — two rows for the default
  // 12-pigment set; subsets (e.g. ValueLesson) fill from the top-left.
  const trayRows: Swatch[][] = [];
  for (let i = 0; i < palette.length; i += TRAY_COLUMNS) {
    trayRows.push(palette.slice(i, i + TRAY_COLUMNS));
  }
  return (
    <View style={styles.paletteTray}>
      <Text style={styles.selectedPigmentLabel} numberOfLines={1}>
        {selectedLabel}
      </Text>
      <View style={styles.trayGrid}>
        {trayRows.map((row, rowIdx) => (
          <View
            key={rowIdx}
            style={[
              styles.trayRow,
              row.length === TRAY_COLUMNS ? styles.trayRowFull : styles.trayRowPartial,
            ]}
          >
            {row.map((swatch) => {
              const idx = palette.findIndex((s) => s.id === swatch.id);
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
          </View>
        ))}
      </View>
    </View>
  );
}

// ─── Tool stack: palette knife + fully-mix swirl ──────────────────────────
// Relocated out of the palette tray to a vertical stack at the top-right of
// the mixing surface, under the reset control (designsystem.md §8 PaletteTray
// — the bottom shelf is pigments only).

function ToolStack({
  tool,
  disabled,
  canFullyMix,
  swirlSpin,
  onToggleKnife,
  onFullyMix,
}: {
  tool: ColorMatchTool;
  disabled: boolean;
  canFullyMix: boolean;
  swirlSpin: Animated.Value;
  onToggleKnife: () => void;
  onFullyMix: () => void;
}) {
  const swirlRotation = swirlSpin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  return (
    <View style={styles.toolStack} pointerEvents="box-none">
      <Pressable
        onPress={onToggleKnife}
        disabled={disabled}
        style={[
          styles.toolButton,
          tool === 'knife' && styles.toolButtonActive,
          disabled && styles.dim,
        ]}
        accessibilityLabel="palette knife — smear paint without depositing"
      >
        <Image source={KnifeImage} resizeMode="contain" style={styles.toolKnifeImage} />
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
  // Per-swatch name + CI code labels were removed to compress the palette
  // vertically (the canvas was losing ~100pt to text we already render in
  // the `selectedPigmentLabel` line above the grid). The pigment name +
  // code still appear there on tap — no info loss.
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
    </View>
  );
}

// ─── Helpers ───────────────────────────────────────────────────────────────

// Name lookup. Returns { text, isPainterly }:
//   • Painterly = catalog match within ΔE ≤ 2.5 (a real paint name like
//     "Pale Goldenrod" or "Burnt Sienna"). Rendered in italic to signal
//     "this is a proper paint identity."
//   • Not painterly = a procedural fallback ("cool yellow", "deep cool
//     red", "Your Mix"). Rendered in regular weight + dimmer color to
//     signal "this is an approximate descriptor, not the paint's name."
const CATALOG_NAME_THRESHOLD_DELTA_E = 2.5;
const YOUR_MIX_FALLBACK_NAME = 'Your Mix';

interface DisplayName {
  readonly text: string;
  readonly isPainterly: boolean;
}

function deriveTargetName(hex: string, curated?: string): DisplayName {
  // A caller-supplied curated name (e.g. the daily target's "Burnt sienna")
  // is treated as the painterly truth — no catalog lookup, no procedural
  // fallback. This prevents the curated name from flipping to a generic
  // describeHex result ("orange") when the hex sits outside the catalog
  // ΔE threshold.
  if (curated != null && curated.trim().length > 0) {
    return { text: curated, isPainterly: true };
  }
  const catalog = nameForHex(hex, { maxDeltaE: CATALOG_NAME_THRESHOLD_DELTA_E });
  if (catalog != null) return { text: catalog, isPainterly: true };
  return { text: describeHex(hex), isPainterly: false };
}

function deriveMixName(hex: string | null): DisplayName {
  if (hex == null) return { text: YOUR_MIX_FALLBACK_NAME, isPainterly: false };
  const catalog = nameForHex(hex, { maxDeltaE: CATALOG_NAME_THRESHOLD_DELTA_E });
  if (catalog != null) return { text: catalog, isPainterly: true };
  return { text: YOUR_MIX_FALLBACK_NAME, isPainterly: false };
}

// Reduce a raw recipe (pigmentId + grams) into the lines we render on the
// paint chip. Each line reads like a real paint recipe: "3× Raw Umber"
// instead of "33% PBr7". Steps:
//   1. Sort by weight descending so the dominant pigment leads.
//   2. Round each gram value to the nearest integer (they may be floats
//      from the SubtractiveMixer's recipe persistence).
//   3. Reduce by the GCD so the parts are minimal small integers
//      (4 + 2 → 2 parts + 1 part, not "4 parts" + "2 parts").
//   4. Cap any single part at 9 — beyond that the ratio is hard to read;
//      we re-scale and round if needed.
//   5. Render the pigment NAME from paint-data, not the CI code.
function recipeLines(
  inputs: ReadonlyArray<{ pigmentId: string; grams: number }>,
): ReadonlyArray<RecipeLine> {
  if (inputs.length === 0) return [];
  const sorted = inputs.slice().sort((a, b) => b.grams - a.grams);
  const intGrams = sorted.map((m) => Math.max(1, Math.round(m.grams)));
  const g = intGrams.reduce((acc, n) => gcd(acc, n), intGrams[0]!);
  let parts = intGrams.map((n) => Math.max(1, Math.round(n / g)));
  const maxPart = Math.max(...parts);
  if (maxPart > 9) {
    const scale = 9 / maxPart;
    parts = parts.map((p) => Math.max(1, Math.round(p * scale)));
  }
  return sorted.map((m, i) => {
    const swatch = swatchFor(m.pigmentId);
    return {
      pigmentId: m.pigmentId,
      hex: swatch?.hex ?? '#888888',
      text: `${parts[i]}× ${pigmentDisplayName(swatch)}`,
    };
  });
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y > 0) {
    [x, y] = [y, x % y];
  }
  return x || 1;
}

// Paint-shop-friendly display name for a pigment in a recipe line.
// Falls back to swatch.name. The mapping shortens technical names that
// don't fit ("Benzimidazolone Yellow Light" → "Yellow Light") and
// disambiguates same-family pigments by bias ("Phthalo Green Blue
// Shade" → "Phthalo Green (cool)", "Phthalo Green Yellow Shade" →
// "Phthalo Green (warm)") so the recipe text reads at chip width.
const RECIPE_DISPLAY_NAMES: Record<string, string> = {
  PY175: 'Yellow Light',
  PY154: 'Yellow Medium',
  PR112: 'Naphthol Red',
  PR122: 'Quinacridone Magenta',
  'PB15:0': 'Phthalo Blue (warm)',
  'PB15:3': 'Phthalo Blue (cool)',
  PG7: 'Phthalo Green (cool)',
  PG36: 'Phthalo Green (warm)',
};

function pigmentDisplayName(swatch: Swatch | undefined): string {
  if (!swatch) return '—';
  return RECIPE_DISPLAY_NAMES[swatch.id] ?? swatch.name;
}

// ─── Styles ───────────────────────────────────────────────────────────────

// Mirrors `colors.paper` in apps/mobile/src/theme.ts (the canonical app
// surface picked in PR #83 / §7). The legacy value was #F3E5D3 — a
// noticeably darker tan that didn't match the rest of the chrome and
// made the canvas read murky against the brighter chip cards. Updated
// 2026-05-29 per Dania: the canvas color should be the design-system
// paper, full stop.
const PAPER_BG = '#FAF7F2';
const INK = '#1c1c1a';
const PAPER_CARD = 'rgba(252, 250, 244, 0.97)';

const SWATCH_BUTTON = 44;
// Cell is sized to the button itself (no caption text); the dollop chips
// rest on the tray with even spacing handled by the grid.
const SWATCH_CELL_HEIGHT = SWATCH_BUTTON;

// PaletteTray pattern (designsystem.md §8). Tray sits on paper-warm with a
// `line` top divider — NOT pure white (§1 forbids it). Six pigments per row.
const PAPER_WARM = '#E5DECF';
const LINE = '#D4CDB8';
const TRAY_COLUMNS = 6;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: PAPER_BG },

  canvasFull: { flex: 1, position: 'relative', overflow: 'hidden' },
  canvasFill: { ...StyleSheet.absoluteFillObject },

  // Cards area: row of paint chips + score card below. Persistent across
  // all phases; the right chip animates in on reveal, and the score card
  // fades in beneath the chips once the reveal lands.
  cardsArea: {
    position: 'absolute',
    top: 18,
    left: 0,
    right: 0,
    alignItems: 'center',
    gap: 12,
  },
  cardsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    // Reserve room for both chips even when only one is visible — this
    // is what lets the target chip start centered (translateX = 0)
    // before sliding left into its 2-card position.
    minHeight: CHIP_COLOR_HEIGHT + CHIP_BODY_HEIGHT,
  },
  chipWrapper: {
    width: CHIP_WIDTH,
    alignItems: 'center',
  },
  chipWrapperRight: {
    marginLeft: CHIPS_GAP,
  },

  // Paint chip — color block on top, paper-toned body with name + recipe.
  chip: {
    width: CHIP_WIDTH,
    backgroundColor: PAPER_CARD,
    borderRadius: 10,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
    elevation: 3,
  },
  chipTentative: { opacity: 0.7 },
  chipColor: {
    width: '100%',
    height: CHIP_COLOR_HEIGHT,
  },
  chipBody: {
    height: CHIP_BODY_HEIGHT,
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 8,
  },
  chipName: {
    fontSize: 13,
    marginTop: 2,
  },
  // Real paint names from the catalog: italic + bold + full-strength
  // ink color. Reads as a proper noun / paint identity.
  chipNamePainterly: {
    fontStyle: 'italic',
    fontWeight: '700',
    color: INK,
  },
  // Procedural fallback labels (describeHex output, "Your Mix"): regular
  // weight + dimmer ink. Reads as a descriptive guess, not a paint name.
  chipNameDescriptive: {
    fontStyle: 'normal',
    fontWeight: '500',
    color: 'rgba(28,28,26,0.65)',
  },
  chipRecipe: { marginTop: 4, gap: 2 },
  chipRecipeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  chipRecipeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    borderWidth: 0.5,
    borderColor: 'rgba(0,0,0,0.2)',
  },
  chipRecipeText: {
    fontSize: 9,
    color: 'rgba(28,28,26,0.7)',
    fontVariant: ['tabular-nums'],
    flex: 1,
  },
  chipRecipeHint: {
    fontSize: 11,
    fontStyle: 'italic',
    color: 'rgba(28,28,26,0.4)',
    marginTop: 2,
  },

  // Score card — semi-transparent paper card centered under the chips,
  // in-flow inside `cardsArea`. Previous placement was an absolutely-
  // positioned card in the top-right that overlapped the "Your Mix"
  // chip and hid the recipe text underneath it.
  scoreBadge: {
    minWidth: 140,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: 'rgba(252, 250, 244, 0.92)',
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 3,
  },
  scoreNumber: {
    fontSize: 32,
    fontWeight: '800',
    color: INK,
    fontVariant: ['tabular-nums'],
    lineHeight: 36,
  },
  scoreLabel: {
    fontSize: 9,
    letterSpacing: 1.2,
    color: 'rgba(28,28,26,0.55)',
    fontWeight: '700',
    marginTop: 0,
    fontVariant: ['tabular-nums'],
    textTransform: 'uppercase',
  },
  hintText: {
    fontSize: 11,
    color: 'rgba(28,28,26,0.78)',
    fontStyle: 'italic',
    marginTop: 4,
    textAlign: 'center',
  },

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

  // Persistent new-color button (top-left). Mirrors the reset button so
  // the two top-bar affordances feel like a matched pair.
  newColorButton: {
    position: 'absolute',
    top: 18,
    left: 14,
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
  newColorIcon: {
    fontSize: 28,
    color: INK,
    fontWeight: '300',
    lineHeight: 30,
    marginTop: -2,
  },

  dim: { opacity: 0.35 },

  // Zen toast — semi-transparent watermark text, centered.
  toastWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '52%',
    alignItems: 'center',
  },
  toastText: {
    fontSize: 30,
    color: 'rgba(28,28,26,0.4)',
    fontStyle: 'italic',
    letterSpacing: 0.3,
  },

  // Palette block — cool / warm / neutral rows with knife + swirl tools
  // on the right. A small label sits above the grid showing which
  // pigment (or "Palette Knife") is currently selected.
  // PaletteTray — full-width bottom shelf the dollops rest on.
  paletteTray: {
    width: '100%',
    flexDirection: 'column',
    alignItems: 'stretch',
    backgroundColor: PAPER_WARM,
    borderTopWidth: 1,
    borderTopColor: LINE,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 20,
    gap: 8,
  },
  trayGrid: { width: '100%', rowGap: 4 },
  trayRow: { width: '100%', flexDirection: 'row', alignItems: 'center', columnGap: 8 },
  // Full rows span edge-to-edge; partial rows (subset palettes) stay centered.
  trayRowFull: { justifyContent: 'space-between' },
  trayRowPartial: { justifyContent: 'center' },
  selectedPigmentLabel: {
    fontSize: 11,
    color: 'rgba(28,28,26,0.78)',
    fontStyle: 'italic',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    maxWidth: 320,
  },
  swatchCell: {
    width: SWATCH_BUTTON,
    height: SWATCH_CELL_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Dollop chip (designsystem.md §4): asymmetric corners, never a perfect
  // circle/rectangle. Subtle per-corner variance reads as hand-mixed matter.
  swatchButton: {
    width: SWATCH_BUTTON,
    height: SWATCH_BUTTON,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 20,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 14,
    borderWidth: 2,
    borderColor: 'rgba(0,0,0,0.12)',
  },
  swatchButtonSelected: { borderColor: INK, borderWidth: 3 },

  // Tool stack — palette knife + swirl, top-right under the reset control.
  toolStack: {
    position: 'absolute',
    top: 70,
    right: 14,
    alignItems: 'center',
    gap: 10,
  },
  toolButton: {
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
  toolButtonActive: { backgroundColor: PAPER_WARM, borderWidth: 2, borderColor: INK },
  toolKnifeImage: { width: 30, height: 30, opacity: 0.85 },
  swirlButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#2a4d6e',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
    elevation: 3,
  },
  swirlIcon: { fontSize: 26, color: '#FCFBF7' },
});
