/*
 * Public types for @afa/haptics-audio.
 *
 * The package speaks in semantic events ("paintTap", "paintDragTick",
 * "paintLift", "stirStart", "stirEnd"). Consumers wire these to gestures;
 * the package owns the mapping from events to haptic style + audio asset.
 */

export type FeedbackEvent = 'paintTap' | 'paintDragTick' | 'paintLift' | 'stirStart' | 'stirEnd';

export interface HapticsAudioHandle {
  /**
   * Fire a feedback event. `intensity` is 0..1 and may modulate haptic
   * style (light vs. medium) and audio gain. Best-effort: errors are
   * swallowed so feedback failures don't break gameplay.
   */
  trigger(event: FeedbackEvent, intensity?: number): void;
  /**
   * Eagerly load audio buffers. Safe to call multiple times; no-ops after
   * the first successful preload. Call from a game-start screen so the
   * first stroke doesn't pay decode cost.
   */
  preload(): Promise<void>;
  /** Release audio resources. Call on unmount. */
  unload(): Promise<void>;
}

export interface HapticsAudioOptions {
  /** Master enable. Default true. */
  enabled?: boolean;
  /** Mute audio while keeping haptics on (or vice versa). Both default true. */
  audioEnabled?: boolean;
  hapticsEnabled?: boolean;
  /** Min ms between consecutive dragTick fires. Defaults to 80 (~12Hz). */
  dragTickMinIntervalMs?: number;
}
