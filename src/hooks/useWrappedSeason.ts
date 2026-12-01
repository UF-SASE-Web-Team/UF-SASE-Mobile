import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { getWrappedSeason } from '@/services/wrapped';
import type { WrappedSeason } from '@/types/wrapped';

/**
 * The term whose Wrapped is open, or null outside the season. Checked each time
 * the screen comes into focus, so the card appears and goes on its own.
 */
export function useWrappedSeason(): WrappedSeason | null {
  const [season, setSeason] = useState<WrappedSeason | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getWrappedSeason()
        .then((result) => {
          if (active) setSeason(result);
        })
        // A failed check keeps whatever was showing; the card is never worth an error.
        .catch(() => {});
      return () => {
        active = false;
      };
    }, []),
  );

  return season;
}
