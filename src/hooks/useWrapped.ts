import { useCallback, useEffect, useState } from 'react';
import { getFriendlyErrorMessage } from '@/lib/errors';
import { getWrapped } from '@/services/wrapped';
import type { WrappedSummary } from '@/types/wrapped';

const LOAD_ERROR = 'Couldn’t load your Wrapped. Please try again.';

export function useWrapped() {
  const [summary, setSummary] = useState<WrappedSummary | null>(null);
  /** True when the recap loaded but Wrapped is out of season. */
  const [closed, setClosed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getWrapped();
      setSummary(result);
      setClosed(result === null);
      setError(null);
    } catch (cause) {
      setError(getFriendlyErrorMessage(cause, LOAD_ERROR));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getWrapped()
      .then((result) => {
        if (!active) return;
        setSummary(result);
        setClosed(result === null);
      })
      .catch((cause) => {
        if (active) setError(getFriendlyErrorMessage(cause, LOAD_ERROR));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return { summary, closed, error, loading, reload: load };
}
