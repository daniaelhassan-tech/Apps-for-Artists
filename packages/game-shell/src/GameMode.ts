import type { ComponentType } from 'react';

/**
 * Manifest metadata the app shell reads to render mode tiles and gate IAP unlock.
 * Modes provide this; the shell renders it without ever importing the mode's gameplay code.
 */
export interface GameModeManifest {
  /** Display title shown in the mode selector. */
  title: string;
  /** One-line description for the tile. */
  shortDescription: string;
  /**
   * RevenueCat product identifier, or null if the mode is free.
   * The shell uses this to check entitlement before rendering Component.
   */
  iapSku: string | null;
}

/**
 * Props the shell passes to a mode's Component. The shell owns state persistence
 * and completion routing; the mode owns rendering and reducer logic.
 */
export interface GameModeProps<TState, TScore> {
  state: TState;
  onStateChange: (next: TState) => void;
  onComplete: (finalScore: TScore) => void;
}

/**
 * The contract every game mode implements. Modes live under `modes/<id>/` and are
 * registered in `modes/index.ts`. The shell (apps/mobile) iterates over the
 * registry and never imports a specific mode — this is the invariant that lets
 * future modes ship without touching shell code.
 */
export interface GameMode<TState, TScore> {
  /** Stable unique id (used as a route segment and analytics key). */
  readonly id: string;
  readonly manifest: GameModeManifest;
  /**
   * Pure, deterministic, seeded state generator. Same seed must yield the same
   * initial state — enables reproducible challenges and shareable seeds.
   */
  initialState(seed: number): TState;
  /** Pure scoring function. Safe to call repeatedly with no side effects. */
  score(state: TState): TScore;
  /** React component that renders the gameplay. */
  Component: ComponentType<GameModeProps<TState, TScore>>;
}
