/*
 * <ModeHost mode={…} /> — the mount point apps/mobile/App.tsx uses.
 *
 * Owns the lifecycle that any mode needs but shouldn't have to implement
 * itself:
 *   - Hydrate state on mount from MMKV (fallback to `mode.initialState(seed)`)
 *   - Persist on every onStateChange call
 *   - Route onComplete (mode-finished signal; mostly a hook for analytics later)
 *
 * Modes never touch persistence directly — they just receive
 * `GameModeProps<TState, TScore>` and call `onStateChange` / `onComplete`.
 * This keeps the contract minimal and lets the shell evolve persistence
 * (MMKV today, encrypted MMKV later, cloud sync someday) without modes
 * caring.
 */

import { useCallback, useRef, useState, type ReactElement } from 'react';

import type { GameMode } from './GameMode';
import { loadState, saveState } from './persistence';

export interface ModeHostProps<TState, TScore> {
  mode: GameMode<TState, TScore>;
  /**
   * Seed for `mode.initialState(seed)` when no persisted state exists.
   * Defaults to a stable per-day seed so first-launch is consistent.
   */
  seed?: number;
  /**
   * Optional analytics hook fired when a mode signals completion.
   * Logs to console by default — wire to a real sink once analytics lands.
   */
  onComplete?: (modeId: string, score: TScore) => void;
}

export function ModeHost<TState, TScore>({
  mode,
  seed,
  onComplete,
}: ModeHostProps<TState, TScore>): ReactElement {
  const initialSeed = seed ?? defaultSeed();
  const [state, setState] = useState<TState>(() => {
    const persisted = loadState<TState>(mode.id);
    return persisted ?? mode.initialState(initialSeed);
  });

  // Persist on every state transition. Synchronous and cheap (MMKV
  // microseconds; in-memory fallback nanoseconds).
  const modeIdRef = useRef(mode.id);
  modeIdRef.current = mode.id;
  const handleStateChange = useCallback((next: TState) => {
    setState(next);
    saveState(modeIdRef.current, next);
  }, []);

  const handleComplete = useCallback(
    (score: TScore) => {
      if (onComplete != null) {
        onComplete(mode.id, score);
        return;
      }
      // eslint-disable-next-line no-console
      console.log('[ModeHost] mode complete:', mode.id, score);
    },
    [mode.id, onComplete],
  );

  const Component = mode.Component;
  return <Component state={state} onStateChange={handleStateChange} onComplete={handleComplete} />;
}

/**
 * UTC-day seed. Same day → same first-launch target. Different day →
 * different. Cheap deterministic source that doesn't require Math.random
 * at module-load time.
 */
function defaultSeed(): number {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth() + 1;
  const d = now.getUTCDate();
  return y * 10000 + m * 100 + d;
}
