import { useEffect, useMemo } from 'react';

import { HapticsAudio } from './HapticsAudio';
import type { HapticsAudioHandle, HapticsAudioOptions } from './types';

/**
 * Returns a stable HapticsAudioHandle for the component lifecycle.
 * Preloads on mount, unloads on unmount. Safe to call without
 * preloading first — trigger() will lazy-preload.
 */
export function useHapticsAudio(opts?: HapticsAudioOptions): HapticsAudioHandle {
  // Options are read once at mount; changing them after mount has no effect.
  // Re-mount if you need to flip enable flags at runtime.
  const handle = useMemo(() => new HapticsAudio(opts), []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    void handle.preload();
    return () => {
      void handle.unload();
    };
  }, [handle]);

  return handle;
}
