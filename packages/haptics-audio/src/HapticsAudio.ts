/*
 * HapticsAudio — non-React implementation of the feedback handle.
 *
 * Owns the mapping from semantic events to (haptic style, audio sample).
 * The hook layer (useHapticsAudio) just wraps an instance of this class
 * in React lifecycle.
 *
 * Audio is played through `expo-audio` (expo-av was removed in Expo SDK 54).
 * Each sample gets a long-lived AudioPlayer created up front; triggering a
 * sound seeks to 0 and plays, which lets the same buffer re-fire rapidly
 * without re-decoding.
 */

import { AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Haptics from 'expo-haptics';

import { ASSETS } from './assets';
import type { FeedbackEvent, HapticsAudioHandle, HapticsAudioOptions } from './types';

const DEFAULT_DRAG_TICK_INTERVAL_MS = 80;

export class HapticsAudio implements HapticsAudioHandle {
  private readonly enabled: boolean;
  private readonly audioEnabled: boolean;
  private readonly hapticsEnabled: boolean;
  private readonly dragTickMinIntervalMs: number;

  private players: Partial<Record<FeedbackEvent, AudioPlayer>> = {};
  private preloaded = false;
  private lastDragTickMs = 0;

  constructor(opts: HapticsAudioOptions = {}) {
    this.enabled = opts.enabled ?? true;
    this.audioEnabled = opts.audioEnabled ?? true;
    this.hapticsEnabled = opts.hapticsEnabled ?? true;
    this.dragTickMinIntervalMs = opts.dragTickMinIntervalMs ?? DEFAULT_DRAG_TICK_INTERVAL_MS;
  }

  async preload(): Promise<void> {
    if (this.preloaded || !this.enabled || !this.audioEnabled) return;
    try {
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: false,
        interruptionModeAndroid: 'duckOthers',
      });
      for (const key of Object.keys(ASSETS) as FeedbackEvent[]) {
        const asset = ASSETS[key];
        if (asset == null) continue;
        const player = createAudioPlayer(asset);
        player.volume = 0.6;
        this.players[key] = player;
      }
      this.preloaded = true;
    } catch {
      // Audio is best-effort. A failed preload should not break gameplay.
      this.preloaded = false;
    }
  }

  async unload(): Promise<void> {
    for (const player of Object.values(this.players)) {
      try {
        player?.remove();
      } catch {
        // ignore
      }
    }
    this.players = {};
    this.preloaded = false;
  }

  trigger(event: FeedbackEvent, intensity: number = 1.0): void {
    if (!this.enabled) return;
    if (event === 'paintDragTick') {
      const now = Date.now();
      if (now - this.lastDragTickMs < this.dragTickMinIntervalMs) return;
      this.lastDragTickMs = now;
    }
    if (this.hapticsEnabled) this.fireHaptic(event, intensity);
    if (this.audioEnabled) void this.fireAudio(event, intensity);
  }

  private fireHaptic(event: FeedbackEvent, intensity: number): void {
    try {
      switch (event) {
        case 'paintTap':
        case 'stirEnd':
          void Haptics.impactAsync(
            intensity >= 0.7
              ? Haptics.ImpactFeedbackStyle.Medium
              : Haptics.ImpactFeedbackStyle.Light,
          );
          return;
        case 'paintDragTick':
          // Very light — fires up to ~12×/sec; medium would feel chaotic.
          void Haptics.selectionAsync();
          return;
        case 'paintLift':
        case 'stirStart':
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          return;
      }
    } catch {
      // Haptics may be unavailable (e.g., simulator). Ignore.
    }
  }

  private async fireAudio(event: FeedbackEvent, intensity: number): Promise<void> {
    // Lazy preload on first trigger if the consumer skipped preload().
    if (!this.preloaded) {
      await this.preload();
      if (!this.preloaded) return;
    }
    // stir events reuse paintTap/Lift samples until they get their own.
    const key: FeedbackEvent =
      event === 'stirStart' ? 'paintTap' : event === 'stirEnd' ? 'paintLift' : event;
    const player = this.players[key];
    if (player == null) return;
    try {
      player.volume = Math.max(0, Math.min(1, intensity * 0.6));
      player.seekTo(0);
      player.play();
    } catch {
      // ignore — best-effort playback
    }
  }
}
