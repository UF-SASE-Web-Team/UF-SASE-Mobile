import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { getFriendlyErrorMessage } from '@/lib/errors';
import { nextPollDelayMs, quizPhase, serverOffsetMs, type QuizPhase } from '@/lib/quizClock';
import {
  getMyQuizResult,
  getQuizLeaderboard,
  getQuizTick,
  joinQuizSession,
  submitQuizAnswer,
} from '@/services/quiz';
import type { QuizLeaderboardEntry, QuizMyResult, QuizState } from '@/types/quiz';

/** Longest wait between polls while the connection keeps failing. */
const MAX_BACKOFF_MS = 10_000;
/** Spread per-player follow-up requests so 300 phones don't ask at once. */
const FOLLOW_UP_JITTER_MS = 1500;

const REVEALED: QuizState['status'][] = ['reveal', 'leaderboard', 'ended'];
const SHOWS_LEADERBOARD: QuizState['status'][] = ['leaderboard', 'ended'];

/**
 * Plays a live quiz: joins, keeps the game state fresh by polling (paused
 * while the app is in the background), and locks in answers. The server is
 * the only judge of timing and correctness.
 */
export function useLiveQuiz(sessionId: string | undefined) {
  const [state, setState] = useState<QuizState | null>(null);
  const [offsetMs, setOffsetMs] = useState(0);
  const [me, setMe] = useState<QuizMyResult | null>(null);
  const [leaderboard, setLeaderboard] = useState<QuizLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [joinError, setJoinError] = useState<unknown>(null);
  const [connectionIssue, setConnectionIssue] = useState(false);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [answerError, setAnswerError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const stateRef = useRef<QuizState | null>(null);
  const offsetRef = useRef(0);
  const answeredPositionRef = useRef<number | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const followUpTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const failuresRef = useRef(0);
  const foregroundRef = useRef(AppState.currentState !== 'background');
  const mountedRef = useRef(true);
  const resultKeyRef = useRef<string | null>(null);
  const leaderboardKeyRef = useRef<string | null>(null);
  const pollRef = useRef<() => void>(() => {});

  const applyState = useCallback((next: QuizState, sentAt: number, receivedAt: number) => {
    const offset = serverOffsetMs(next.serverNow, sentAt, receivedAt);
    offsetRef.current = offset;
    setOffsetMs(offset);
    if (stateRef.current?.position !== next.position) {
      answeredPositionRef.current = null;
      setSelectedOption(null);
      setAnswerError(null);
    }
    stateRef.current = next;
    setState(next);
    setNow(Date.now());
  }, []);

  const clearPoll = () => {
    if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
    pollTimerRef.current = null;
  };

  const schedulePoll = useCallback((delayMs: number) => {
    clearPoll();
    if (!mountedRef.current || !foregroundRef.current) return;
    if (stateRef.current?.status === 'ended') return;
    pollTimerRef.current = setTimeout(() => pollRef.current(), delayMs);
  }, []);

  const poll = useCallback(async () => {
    if (!sessionId) return;
    const sentAt = Date.now();
    try {
      const next = await getQuizTick(sessionId);
      if (!mountedRef.current) return;
      failuresRef.current = 0;
      setConnectionIssue(false);
      applyState(next, sentAt, Date.now());
      schedulePoll(
        nextPollDelayMs(next, {
          answered: answeredPositionRef.current === next.position,
          offsetMs: offsetRef.current,
        }),
      );
    } catch {
      if (!mountedRef.current) return;
      failuresRef.current += 1;
      if (failuresRef.current >= 2) setConnectionIssue(true);
      const base = stateRef.current?.pollMs ?? 2000;
      schedulePoll(Math.min(MAX_BACKOFF_MS, base * 2 ** failuresRef.current));
    }
  }, [applyState, schedulePoll, sessionId]);

  useEffect(() => {
    pollRef.current = () => {
      void poll();
    };
  }, [poll]);

  /** After joining: restore an answer already locked in, then start polling. */
  const afterJoin = useCallback(
    async (joined: QuizState, sentAt: number) => {
      if (!sessionId || !mountedRef.current) return;
      applyState(joined, sentAt, Date.now());
      const result = await getMyQuizResult(sessionId).catch(() => null);
      if (!mountedRef.current) return;
      if (result) {
        setMe(result);
        if (REVEALED.includes(joined.status)) resultKeyRef.current = String(joined.position);
        if (result.position === joined.position && result.selectedOption !== null) {
          answeredPositionRef.current = joined.position;
          setSelectedOption(result.selectedOption);
        }
      }
      schedulePoll(nextPollDelayMs(joined, { answered: false, offsetMs: offsetRef.current }));
    },
    [applyState, schedulePoll, sessionId],
  );

  const join = useCallback(() => {
    if (!sessionId) return;
    const sentAt = Date.now();
    joinQuizSession(sessionId)
      .then((joined) => afterJoin(joined, sentAt))
      .catch((err) => {
        if (mountedRef.current) setJoinError(err);
      })
      .finally(() => {
        if (mountedRef.current) setLoading(false);
      });
  }, [afterJoin, sessionId]);

  useEffect(() => {
    mountedRef.current = true;
    join();
    return () => {
      mountedRef.current = false;
      clearPoll();
      followUpTimersRef.current.forEach(clearTimeout);
      followUpTimersRef.current = [];
    };
  }, [join]);

  // Stop polling in the background; catch up straight away on return.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      const foreground = next === 'active';
      if (foreground === foregroundRef.current) return;
      foregroundRef.current = foreground;
      if (!foreground) {
        clearPoll();
      } else if (stateRef.current) {
        void poll();
      }
    });
    return () => subscription.remove();
  }, [poll]);

  // Once per question: the player's result after the reveal, and the
  // leaderboard between questions and at the end.
  const status = state?.status;
  const position = state?.position ?? null;
  useEffect(() => {
    if (!sessionId || !status) return;
    const key = String(position);
    const later = (task: () => Promise<void>) => {
      const timer = setTimeout(() => void task(), Math.random() * FOLLOW_UP_JITTER_MS);
      followUpTimersRef.current.push(timer);
    };

    if (REVEALED.includes(status) && resultKeyRef.current !== key) {
      resultKeyRef.current = key;
      later(async () => {
        const result = await getMyQuizResult(sessionId).catch(() => null);
        if (result && mountedRef.current) setMe(result);
      });
    }
    if (SHOWS_LEADERBOARD.includes(status) && leaderboardKeyRef.current !== key) {
      leaderboardKeyRef.current = key;
      later(async () => {
        const rows = await getQuizLeaderboard(sessionId).catch(() => null);
        if (rows && mountedRef.current) setLeaderboard(rows);
      });
    }
  }, [position, sessionId, status]);

  // Re-render a few times a second during a question, so answers open and
  // close on time between polls.
  useEffect(() => {
    if (status !== 'question') return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [status]);

  const phase: QuizPhase | null = useMemo(
    () => (state ? quizPhase(state, offsetMs, now) : null),
    [now, offsetMs, state],
  );

  const submitAnswer = useCallback(
    async (option: number) => {
      const current = stateRef.current;
      if (!sessionId || !current || current.position === null) return;
      if (quizPhase(current, offsetRef.current) !== 'answering') return;
      if (answeredPositionRef.current === current.position) return;

      const answeredPosition = current.position;
      answeredPositionRef.current = answeredPosition;
      setSelectedOption(option);
      setAnswerError(null);
      try {
        const receipt = await submitQuizAnswer(sessionId, answeredPosition, option);
        if (!mountedRef.current || stateRef.current?.position !== answeredPosition) return;
        if (!receipt.accepted && receipt.selectedOption !== null) {
          setSelectedOption(receipt.selectedOption);
        }
      } catch (err) {
        if (!mountedRef.current || stateRef.current?.position !== answeredPosition) return;
        answeredPositionRef.current = null;
        setSelectedOption(null);
        setAnswerError(getFriendlyErrorMessage(err, "Couldn't send your answer. Try again."));
      }
    },
    [sessionId],
  );

  const retry = useCallback(() => {
    setLoading(true);
    setJoinError(null);
    join();
  }, [join]);

  return {
    state,
    phase,
    offsetMs,
    me,
    leaderboard,
    loading,
    joinError,
    connectionIssue,
    selectedOption,
    answerError,
    submitAnswer,
    retry,
  };
}
