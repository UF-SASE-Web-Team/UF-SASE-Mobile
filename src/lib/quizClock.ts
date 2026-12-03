import type { QuizState } from '@/types/quiz';

/**
 * Server time minus phone time, in ms. Uses the midpoint of the request so
 * network delay doesn't skew it.
 */
export function serverOffsetMs(serverNow: string, sentAt: number, receivedAt: number): number {
  const server = Date.parse(serverNow);
  if (Number.isNaN(server)) return 0;
  return server - (sentAt + receivedAt) / 2;
}

export interface ClockSync {
  offsetMs: number;
  /** How long the request that measured it took. */
  roundTripMs: number;
}

/**
 * The estimate to keep after a new measurement. A slow request can be off by
 * up to half its round trip, so the quickest one seen is the most accurate;
 * re-syncing on every poll would make the countdown jump around.
 */
export function bestClockSync(current: ClockSync | null, sample: ClockSync): ClockSync {
  return !current || sample.roundTripMs <= current.roundTripMs ? sample : current;
}

/** Milliseconds until a server timestamp, on the phone's clock. */
export function msUntil(iso: string | null, offsetMs: number, now: number = Date.now()): number {
  if (!iso) return 0;
  const at = Date.parse(iso);
  return Number.isNaN(at) ? 0 : at - (now + offsetMs);
}

/**
 * What the player screen should show. Splits the server's 'question' status
 * into the get-ready lead-in, answering, and time-up-waiting-for-reveal.
 */
export type QuizPhase =
  'lobby' | 'get-ready' | 'answering' | 'time-up' | 'reveal' | 'leaderboard' | 'ended';

export function quizPhase(state: QuizState, offsetMs: number, now: number = Date.now()): QuizPhase {
  if (state.status !== 'question') return state.status;
  if (msUntil(state.questionStartedAt, offsetMs, now) > 0) return 'get-ready';
  if (msUntil(state.questionEndsAt, offsetMs, now) > 0) return 'answering';
  return 'time-up';
}

/**
 * How long to wait before the next poll. Polls at the server's interval with
 * ±20% jitter (so phones don't arrive in waves), and half as often while the
 * player has answered and is just waiting out the clock.
 */
export function nextPollDelayMs(
  state: QuizState,
  options: { answered: boolean; offsetMs: number; now?: number; random?: () => number },
): number {
  const { answered, offsetMs, now = Date.now(), random = Math.random } = options;
  const base = Math.max(1000, state.pollMs);
  const waiting =
    state.status === 'question' && answered && msUntil(state.questionEndsAt, offsetMs, now) > 0;
  return Math.round((waiting ? base * 2 : base) * (0.8 + random() * 0.4));
}
