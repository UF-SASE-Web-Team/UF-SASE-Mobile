import {
  bestClockSync,
  msUntil,
  nextPollDelayMs,
  quizPhase,
  serverOffsetMs,
} from '@/lib/quizClock';
import type { QuizState } from '@/types/quiz';

const NOW = Date.parse('2026-12-02T20:00:00.000Z');
const at = (offsetMs: number) => new Date(NOW + offsetMs).toISOString();

function state(overrides: Partial<QuizState> = {}): QuizState {
  return {
    sessionId: 's1',
    eventId: 'e1',
    title: 'Trivia',
    status: 'question',
    questionCount: 3,
    participantCount: 10,
    position: 0,
    question: { prompt: 'Q', options: ['a', 'b'], timeLimitSeconds: 20 },
    questionStartedAt: at(5_000),
    questionEndsAt: at(25_000),
    correctOption: null,
    explanation: null,
    optionCounts: null,
    serverNow: at(0),
    pollMs: 2000,
    ...overrides,
  };
}

describe('quizClock', () => {
  it('measures the server clock from the middle of the request', () => {
    expect(serverOffsetMs(at(3_000), NOW - 100, NOW + 100)).toBe(3_000);
    expect(serverOffsetMs('not a date', NOW, NOW)).toBe(0);
  });

  it('keeps the clock estimate from the quickest request', () => {
    const quick = { offsetMs: 3_000, roundTripMs: 80 };
    const slow = { offsetMs: 3_400, roundTripMs: 900 };
    expect(bestClockSync(null, slow)).toBe(slow);
    expect(bestClockSync(slow, quick)).toBe(quick);
    expect(bestClockSync(quick, slow)).toBe(quick);
  });

  it('counts down to server times on the phone clock', () => {
    expect(msUntil(at(10_000), 0, NOW)).toBe(10_000);
    // Phone is 2s behind the server.
    expect(msUntil(at(10_000), 2_000, NOW)).toBe(8_000);
    expect(msUntil(null, 0, NOW)).toBe(0);
  });

  it('splits an open question into get-ready, answering and time-up', () => {
    expect(quizPhase(state(), 0, NOW)).toBe('get-ready');
    expect(quizPhase(state(), 0, NOW + 6_000)).toBe('answering');
    expect(quizPhase(state(), 0, NOW + 26_000)).toBe('time-up');
    expect(quizPhase(state({ status: 'reveal' }), 0, NOW)).toBe('reveal');
    expect(quizPhase(state({ status: 'lobby', position: null }), 0, NOW)).toBe('lobby');
  });

  it('polls at the server interval with jitter, and half as often once answered', () => {
    const middle = () => 0.5;
    expect(
      nextPollDelayMs(state(), { answered: false, offsetMs: 0, now: NOW, random: middle }),
    ).toBe(2000);
    expect(
      nextPollDelayMs(state(), { answered: true, offsetMs: 0, now: NOW, random: middle }),
    ).toBe(4000);
    // After the deadline it goes back to the normal rate to catch the reveal.
    expect(
      nextPollDelayMs(state(), { answered: true, offsetMs: 0, now: NOW + 30_000, random: middle }),
    ).toBe(2000);
    expect(
      nextPollDelayMs(state(), { answered: false, offsetMs: 0, now: NOW, random: () => 0 }),
    ).toBe(1600);
    expect(
      nextPollDelayMs(state(), { answered: false, offsetMs: 0, now: NOW, random: () => 1 }),
    ).toBe(2400);
  });

  it('never polls faster than once a second, whatever the server says', () => {
    expect(
      nextPollDelayMs(state({ pollMs: 100 }), { answered: false, offsetMs: 0, random: () => 0.5 }),
    ).toBe(1000);
  });
});
