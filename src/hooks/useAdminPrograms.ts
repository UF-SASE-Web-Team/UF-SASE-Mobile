import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { getFriendlyErrorMessage } from '@/lib/errors';
import { listAdminPrograms } from '@/services/admin';
import type { AdminProgram } from '@/types/admin';

const LOAD_ERROR = 'Could not load programs.';

/** Every active program with its application window. Reloads whenever the screen is focused. */
export function useAdminPrograms() {
  const [programs, setPrograms] = useState<AdminProgram[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Coming back from the editor shows the saved changes.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      listAdminPrograms()
        .then((all) => {
          if (!active) return;
          setPrograms(all);
          setError(null);
        })
        .catch((cause) => {
          if (active) setError(getFriendlyErrorMessage(cause, LOAD_ERROR));
        });
      return () => {
        active = false;
      };
    }, []),
  );

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      setPrograms(await listAdminPrograms());
      setError(null);
    } catch (cause) {
      setError(getFriendlyErrorMessage(cause, LOAD_ERROR));
    } finally {
      setRefreshing(false);
    }
  }, []);

  return {
    programs: programs ?? [],
    loading: programs === null && !error,
    error,
    refreshing,
    refresh,
  };
}
