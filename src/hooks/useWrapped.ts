import { useCallback, useEffect, useState } from 'react';
import { getFriendlyErrorMessage } from '@/lib/errors';
import { getWrapped } from '@/services/wrapped';
import type { WrappedSummary } from '@/types/wrapped';

export function useWrapped() {
  const [summary, setSummary] = useState<WrappedSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setSummary(await getWrapped());
      setError(null);
    } catch (cause) {
      setError(getFriendlyErrorMessage(cause, 'Couldn’t load your Wrapped. Please try again.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getWrapped()
      .then((result) => {
        if (active) setSummary(result);
      })
      .catch((cause) => {
        if (active) {
          setError(getFriendlyErrorMessage(cause, 'Couldn’t load your Wrapped. Please try again.'));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return { summary, error, loading, reload: load };
}
