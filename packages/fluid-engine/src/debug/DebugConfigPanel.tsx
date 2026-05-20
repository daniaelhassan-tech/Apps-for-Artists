/*
 * DebugConfigPanel — a `?dev=1`-gated sidebar of live FluidConfig sliders
 * that hot-update the running engine. Replaces the standalone
 * apps/web-demo/index.html tuning harness which kept drifting from the real
 * shipped engine.
 *
 * Gating: web only, query string must contain `dev=` (any value). On native
 * `Platform.OS !== 'web'` short-circuits and the component returns null.
 * The wrapping page can also explicitly opt in via the `force` prop for
 * cases where the gate is wired upstream.
 *
 * Hot-update path: every slider commits to local state AND calls
 * `engine.updateConfig({ KNOB: value })` so the running sim mutates in place
 * on the next frame — no remount, no flash. The phase toggle calls
 * `engine.setPhase` and the homogenize button calls `engine.homogenize`.
 *
 * "Copy values" emits a single JS object literal of the diff against
 * `PAINT_CONFIG`, ready to paste back into `config.ts`.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactElement,
} from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { configForPhase, PAINT_CONFIG, type FluidConfig, type Phase } from '../config';
import type { FluidEngineHandle } from '../types';

export type DebugConfigPanelProps = {
  /** Imperative handle on the live engine. Null until the canvas reports ready. */
  engine: FluidEngineHandle | null;
  /**
   * Override the `?dev=` query-string gate. Useful when the wrapping app has
   * already decided to render the panel and wants to skip the URL check.
   */
  force?: boolean;
  /** Optional callback fired with the truth-K of the current swatched mix, for the homogenize button. */
  onRequestHomogenize?: () => void;
  /** Whether the engine is currently in `play` phase, for the toggle's UI. */
  phase?: Phase;
};

type KnobDef = {
  readonly key: keyof FluidConfig;
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
};

// Subset that's worth tuning live. Skips legacy/no-op knobs and resolution
// knobs (require a remount to take effect anyway).
const KNOBS: readonly KnobDef[] = [
  { key: 'SPLAT_INTENSITY', label: 'splat intensity', min: 0.1, max: 3, step: 0.05 },
  { key: 'SPLAT_RADIUS', label: 'splat radius', min: 0.03, max: 0.4, step: 0.01 },
  { key: 'SPLAT_FORCE', label: 'splat force', min: 0, max: 6000, step: 50 },
  { key: 'VELOCITY_DISSIPATION', label: 'velocity dissipation', min: 0, max: 8, step: 0.1 },
  { key: 'PARTICLE_VELOCITY_GAIN', label: 'particle vel. gain', min: 0, max: 1, step: 0.01 },
  { key: 'KNIFE_SMEAR_GAIN', label: 'knife smear gain', min: 0, max: 2, step: 0.05 },
  // ── Bingham / non-Newtonian rheology ──
  // SHEAR_THIN: extra drag at low velocity; paint thickens when still.
  // YIELD_STRESS: minimum force to push paint at all; small nudges do nothing.
  // THICKNESS_DRAG: drag scales with local alpha (thickness) — thick paint
  //   resists the knife. Strongest knob for "heavy-body acrylic" feel.
  { key: 'SHEAR_THIN', label: 'shear thin', min: 0, max: 40, step: 0.5 },
  { key: 'YIELD_STRESS', label: 'yield stress', min: 0, max: 800, step: 10 },
  { key: 'THICKNESS_DRAG', label: 'thickness drag', min: 0, max: 8, step: 0.1 },
  // Per-frame pull toward the analytical mix truth during knife strokes.
  // 0 = no pull (visual = pure particle K-avg); ~0.1 = converges in ~0.5s.
  { key: 'RECIPE_PULL', label: 'recipe pull', min: 0, max: 0.3, step: 0.005 },
  // Knife-mix: per-frame local subtractive blend under the moving knife.
  // 0 = off (no in-place mixing); ~0.25 = visible streaky mix after a few
  // passes. Composes with recipe-pull (which biases toward analytical truth).
  { key: 'KNIFE_MIX_RATE', label: 'knife mix rate', min: 0, max: 1, step: 0.02 },
  // Streak amplitude on the knife-mix rate. 0 = uniform mix across the knife
  // footprint; 1 = strongly mottled with visible streaks. ~0.4 = palette-knife.
  { key: 'KNIFE_MIX_STREAK', label: 'knife mix streak', min: 0, max: 1, step: 0.02 },
  // Length of the knife-mix sample line in UV units, oriented perpendicular
  // to motion. 0.05 ≈ 50 px at 1024 dye res. Shorter = tighter, more visible
  // streaks; longer = broader cross-knife averaging.
  { key: 'KNIFE_MIX_LENGTH', label: 'knife mix length', min: 0, max: 0.2, step: 0.005 },
  { key: 'CURL', label: 'curl (vorticity)', min: 0, max: 50, step: 0.5 },
  { key: 'MASS_DECAY', label: 'mass decay', min: 0, max: 4, step: 0.05 },
  { key: 'SPRITE_PX', label: 'sprite px', min: 2, max: 24, step: 1 },
  { key: 'OPACITY_K', label: 'opacity K', min: 0.2, max: 4, step: 0.05 },
  { key: 'ABSORB_SCALE', label: 'absorb scale', min: 0.2, max: 3, step: 0.05 },
  { key: 'SHADING_STRENGTH', label: 'shading', min: 0, max: 1, step: 0.05 },
  { key: 'WET_SHEEN', label: 'wet sheen', min: 0, max: 2, step: 0.05 },
  // Mountain/peaks-and-valleys texture on dense paint piles. 0 = pure sqrt
  // heightfield; ~0.5–1 = palette-knife; ~1.5 = heavy impasto (default);
  // >2 = chunky/chaotic. Range opened past 1.5 for further exploration.
  { key: 'HEIGHT_NOISE', label: 'height noise', min: 0, max: 3, step: 0.05 },
  { key: 'IDLE_FREEZE_MS', label: 'idle freeze (ms)', min: 60, max: 1500, step: 20 },
];

function isDevGateActive(force: boolean | undefined): boolean {
  if (force) return true;
  if (Platform.OS !== 'web') return false;
  if (typeof window === 'undefined') return false;
  return /\bdev(=|$|&)/.test(window.location.search);
}

export function DebugConfigPanel(props: DebugConfigPanelProps): ReactElement | null {
  const { engine, force, onRequestHomogenize, phase } = props;
  const gated = useMemo(() => isDevGateActive(force), [force]);
  // Initialize slider values from the *effective* config for the current
  // phase, so what the user sees matches what the engine is actually running.
  const seedValues = useCallback((p: Phase | undefined): Record<string, number> => {
    const effective = p != null ? configForPhase(PAINT_CONFIG, p) : PAINT_CONFIG;
    const seed: Record<string, number> = {};
    for (const k of KNOBS) seed[k.key] = effective[k.key] as number;
    return seed;
  }, []);
  // Locally tracked phase: parent-driven when `phase` prop is set, plus the
  // dev panel's own override for quick A/B comparison without going through
  // the game's state machine. Initializes from prop and follows changes.
  const [localPhase, setLocalPhase] = useState<Phase>(phase ?? 'mix');
  const [values, setValues] = useState<Record<string, number>>(() => seedValues(phase));
  const [collapsed, setCollapsed] = useState(false);

  // When the parent changes `phase`, snap slider values to the new preset and
  // mirror the local phase. User's prior tweaks are lost on phase change —
  // acceptable since each phase is its own tuning context.
  const lastPhaseRef = useRef<Phase | undefined>(phase);
  useEffect(() => {
    if (phase != null && phase !== lastPhaseRef.current) {
      lastPhaseRef.current = phase;
      setLocalPhase(phase);
      setValues(seedValues(phase));
    }
  }, [phase, seedValues]);

  const onChange = useCallback(
    (key: keyof FluidConfig, raw: string) => {
      const v = Number.parseFloat(raw);
      if (!Number.isFinite(v)) return;
      setValues((prev) => ({ ...prev, [key]: v }));
      engine?.updateConfig({ [key]: v } as Partial<FluidConfig>);
    },
    [engine],
  );

  const onCopyValues = useCallback(() => {
    if (typeof navigator === 'undefined' || navigator.clipboard == null) return;
    const diff: Partial<FluidConfig> = {};
    for (const k of KNOBS) {
      if ((values[k.key] as number) !== (PAINT_CONFIG[k.key] as number)) {
        (diff as Record<string, number>)[k.key] = values[k.key] as number;
      }
    }
    navigator.clipboard.writeText(JSON.stringify(diff, null, 2)).catch(() => {});
  }, [values]);

  const onResetDefaults = useCallback(() => {
    // Reset to the current phase's preset, not raw PAINT_CONFIG — so toggling
    // phase + reset is consistent.
    const reset = seedValues(localPhase);
    setValues(reset);
    engine?.updateConfig(reset as Partial<FluidConfig>);
  }, [engine, localPhase, seedValues]);

  const onTogglePhase = useCallback(() => {
    const cycle: Phase[] = ['add', 'mix', 'play'];
    const idx = cycle.indexOf(localPhase);
    const next: Phase = cycle[(idx + 1) % cycle.length] ?? 'mix';
    setLocalPhase(next);
    setValues(seedValues(next));
    engine?.setPhase(next);
  }, [engine, localPhase, seedValues]);

  if (!gated) return null;

  return (
    <View style={styles.root} pointerEvents="box-none">
      <View style={styles.panel}>
        <Pressable onPress={() => setCollapsed((c) => !c)} style={styles.header}>
          <Text style={styles.headerText}>dev · fluid config</Text>
          <Text style={styles.headerHint}>{collapsed ? '▸' : '▾'}</Text>
        </Pressable>
        {!collapsed && (
          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
            <View style={styles.phaseRow}>
              <Text style={styles.phaseLabel}>phase</Text>
              <Pressable onPress={onTogglePhase} style={styles.phaseToggle}>
                <Text style={styles.phaseToggleText}>{localPhase} (tap)</Text>
              </Pressable>
            </View>

            {onRequestHomogenize != null && (
              <Pressable onPress={onRequestHomogenize} style={styles.actionBtn}>
                <Text style={styles.actionText}>homogenize now → truth color</Text>
              </Pressable>
            )}

            {KNOBS.map((k) => {
              const v = values[k.key] as number;
              return (
                <View key={k.key} style={styles.row}>
                  <View style={styles.rowHead}>
                    <Text style={styles.rowLabel}>{k.label}</Text>
                    <Text style={styles.rowValue}>{v.toFixed(k.step < 1 ? 2 : 0)}</Text>
                  </View>
                  <input
                    type="range"
                    min={k.min}
                    max={k.max}
                    step={k.step}
                    value={v}
                    onChange={(e) => onChange(k.key, (e.target as HTMLInputElement).value)}
                    style={inputRangeStyle}
                  />
                </View>
              );
            })}

            <View style={styles.actionsRow}>
              <Pressable onPress={onResetDefaults} style={styles.actionBtn}>
                <Text style={styles.actionText}>reset</Text>
              </Pressable>
              <Pressable onPress={onCopyValues} style={styles.actionBtn}>
                <Text style={styles.actionText}>copy values</Text>
              </Pressable>
            </View>
            <Text style={styles.footer}>
              copied JSON is a diff vs PAINT_CONFIG — paste into packages/fluid-engine/src/config.ts
            </Text>
          </ScrollView>
        )}
      </View>
    </View>
  );
}

const inputRangeStyle: CSSProperties = {
  width: '100%',
  accentColor: '#fff',
  margin: 0,
};

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    // Sits below the reveal overlay zone unconditionally so the panel never
    // jumps between mix and play phases. Mix-phase top-left is just the
    // small target card + clear/new-target pills — nothing the panel covers
    // at right: 12 anyway.
    top: 280,
    right: 12,
    bottom: 12,
    width: 280,
    zIndex: 1000,
  },
  panel: {
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 10,
    overflow: 'hidden',
    flex: 1,
  },
  header: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerText: { color: '#fff', fontSize: 12, fontWeight: '600', letterSpacing: 0.5 },
  headerHint: { color: '#fff', fontSize: 14, opacity: 0.85 },
  body: { flex: 1 },
  bodyContent: { paddingHorizontal: 12, paddingBottom: 12 },
  row: { marginVertical: 6 },
  rowHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 2 },
  rowLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 11 },
  rowValue: { color: '#fff', fontSize: 11, fontVariant: ['tabular-nums'] },
  phaseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  phaseLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 11, letterSpacing: 0.5 },
  phaseToggle: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 6,
  },
  phaseToggleText: { color: '#fff', fontSize: 11, fontWeight: '600' },
  actionsRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  actionBtn: {
    flex: 1,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 6,
    alignItems: 'center',
    marginTop: 8,
  },
  actionText: { color: '#fff', fontSize: 11, fontWeight: '500' },
  footer: { color: 'rgba(255,255,255,0.6)', fontSize: 10, marginTop: 6, lineHeight: 14 },
});
