import { useCallback, useEffect, useRef } from 'react';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';

// Synthesised for the app (no third-party samples).
const SOURCES = {
  whoosh: require('@/assets/sounds/whoosh.wav'),
  pop: require('@/assets/sounds/pop.wav'),
  tick: require('@/assets/sounds/tick.wav'),
  sparkle: require('@/assets/sounds/sparkle.wav'),
  chime: require('@/assets/sounds/chime.wav'),
} as const;

export type WrappedSound = keyof typeof SOURCES;
export type PlaySound = (sound: WrappedSound) => void;

/**
 * Sound effects for the Wrapped story. They respect the silent switch and mix
 * with whatever the member is already listening to; `muted` silences them.
 */
export function useWrappedSounds(muted: boolean): PlaySound {
  const whoosh = useAudioPlayer(SOURCES.whoosh);
  const pop = useAudioPlayer(SOURCES.pop);
  const tick = useAudioPlayer(SOURCES.tick);
  const sparkle = useAudioPlayer(SOURCES.sparkle);
  const chime = useAudioPlayer(SOURCES.chime);
  const mutedRef = useRef(muted);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(
      () => {},
    );
  }, []);

  return useCallback(
    (sound: WrappedSound) => {
      if (mutedRef.current) return;
      const player = { whoosh, pop, tick, sparkle, chime }[sound];
      try {
        player.seekTo(0).catch(() => {});
        player.play();
      } catch {
        // A sound effect is never worth an error.
      }
    },
    [whoosh, pop, tick, sparkle, chime],
  );
}
