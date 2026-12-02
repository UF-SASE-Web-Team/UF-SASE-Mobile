import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { getLiveQuizSessions } from '@/services/quiz';
import type { EventRow } from '@/types/events';
import type { LiveQuizSession } from '@/types/quiz';

/** While a GBM is happening, look for a newly opened quiz this often. */
const REFRESH_MS = 20_000;

/**
 * Live quizzes for the GBMs happening now, keyed by event id. Checks only
 * while a GBM is in its check-in window and the screen is focused, so phones
 * don't poll the rest of the week.
 */
export function useLiveQuizSessions(activeEvents: Pick<EventRow, 'id' | 'type'>[]) {
  const [sessions, setSessions] = useState<LiveQuizSession[]>([]);
  const gbmIds = useMemo(
    () =>
      activeEvents
        .filter((event) => event.type === 'gbm')
        .map((event) => event.id)
        .sort()
        .join(','),
    [activeEvents],
  );
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    try {
      const live = await getLiveQuizSessions();
      if (mountedRef.current) setSessions(live);
    } catch {
      // A missed check just means the join button shows on the next one.
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!gbmIds) {
        setSessions([]);
        return;
      }
      void refresh();
      const timer = setInterval(() => void refresh(), REFRESH_MS);
      return () => clearInterval(timer);
    }, [gbmIds, refresh]),
  );

  const byEventId = useMemo(() => {
    const ids = new Set(gbmIds.split(','));
    const map = new Map<string, LiveQuizSession>();
    for (const session of sessions) {
      if (ids.has(session.eventId)) map.set(session.eventId, session);
    }
    return map;
  }, [gbmIds, sessions]);

  return { liveQuizByEventId: byEventId, refreshLiveQuizzes: refresh };
}
