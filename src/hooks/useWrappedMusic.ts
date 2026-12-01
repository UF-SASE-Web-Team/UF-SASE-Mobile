import { useEffect, useRef } from 'react';
import { type AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';

// "Pop - Pop Music" by Tatamusic (Pixabay Content License), trimmed to a loop.
const MUSIC = require('@/assets/sounds/music.m4a');
/** Background level: under the member's own audio, never loud. */
const MUSIC_VOLUME = 0.2;

/**
 * Background music for the Wrapped story. It loops from the moment the story
 * opens until it closes, respects the silent switch, mixes with whatever the
 * member is already listening to, and pauses while `muted`.
 */
export function useWrappedMusic(muted: boolean) {
  const musicRef = useRef<AudioPlayer | null>(null);

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(
      () => {},
    );
  }, []);

  // The loop is made once when the story opens and released (stopping the
  // music) when it closes.
  useEffect(() => {
    let player: AudioPlayer | null = null;
    try {
      player = createAudioPlayer(MUSIC);
      player.loop = true;
      player.volume = MUSIC_VOLUME;
      musicRef.current = player;
    } catch {
      // Music is never worth an error.
    }
    return () => {
      musicRef.current = null;
      player?.remove();
    };
  }, []);

  useEffect(() => {
    const player = musicRef.current;
    if (!player) return;
    try {
      if (muted) player.pause();
      else player.play();
    } catch {
      // Music is never worth an error.
    }
  }, [muted]);
}
