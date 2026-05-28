/*
 * @afa/haptics-audio — public surface
 *
 * Consumers should only import from this module. Implementation details
 * under src/ may change without notice.
 *
 * Usage:
 *
 *   const feedback = useHapticsAudio();
 *   <Pressable onPressIn={() => feedback.trigger('paintTap', 1.0)}>
 *     ...
 *   </Pressable>
 */

export { HapticsAudio } from './HapticsAudio';
export { useHapticsAudio } from './useHapticsAudio';
export type { FeedbackEvent, HapticsAudioHandle, HapticsAudioOptions } from './types';
