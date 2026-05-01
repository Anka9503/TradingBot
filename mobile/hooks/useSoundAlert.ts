import { useEffect, useRef, useCallback } from 'react';
import { Audio } from 'expo-av';

export function useSoundAlert() {
  const soundRef = useRef<Audio.Sound | null>(null);

  useEffect(() => {
    return () => {
      soundRef.current?.unloadAsync();
    };
  }, []);

  const playSignalSound = useCallback(async () => {
    try {
      if (soundRef.current) {
        await soundRef.current.replayAsync();
      } else {
        const { sound } = await Audio.Sound.createAsync(
          require('../assets/sounds/notification.wav'),
          { shouldPlay: true }
        );
        soundRef.current = sound;
      }
    } catch {
      // Generate a beep via Audio API fallback - silently fail
    }
  }, []);

  return { playSignalSound };
}
