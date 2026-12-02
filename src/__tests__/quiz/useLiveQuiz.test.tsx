import React from 'react';
import { AppState, Text, TouchableOpacity, View } from 'react-native';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { useLiveQuiz } from '@/hooks/useLiveQuiz';
import * as quizService from '@/services/quiz';
import type { QuizState } from '@/types/quiz';

jest.mock('@/services/quiz');

const service = quizService as jest.Mocked<typeof quizService>;

function quizState(overrides: Partial<QuizState> = {}): QuizState {
  const now = Date.now();
  return {
    sessionId: 's1',
    eventId: 'e1',
    title: 'Trivia',
    status: 'lobby',
    questionCount: 2,
    participantCount: 5,
    position: null,
    question: null,
    questionStartedAt: null,
    questionEndsAt: null,
    correctOption: null,
    explanation: null,
    optionCounts: null,
    serverNow: new Date(now).toISOString(),
    pollMs: 2000,
    ...overrides,
  };
}

function openQuestion(position = 0): QuizState {
  const now = Date.now();
  return quizState({
    status: 'question',
    position,
    question: { prompt: 'Q?', options: ['a', 'b', 'c'], timeLimitSeconds: 20, pointsMultiplier: 1 },
    questionStartedAt: new Date(now - 1000).toISOString(),
    questionEndsAt: new Date(now + 19_000).toISOString(),
  });
}

function TestConsumer() {
  const quiz = useLiveQuiz('s1');
  return (
    <View>
      <Text testID="phase">{quiz.phase ?? 'none'}</Text>
      <Text testID="selected">{String(quiz.selectedOption)}</Text>
      <Text testID="error">{quiz.joinError ? 'join-error' : 'ok'}</Text>
      <TouchableOpacity testID="answer-1" onPress={() => quiz.submitAnswer(1)} />
      <TouchableOpacity testID="answer-2" onPress={() => quiz.submitAnswer(2)} />
    </View>
  );
}

const flush = () => act(async () => {});
const advance = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

describe('useLiveQuiz', () => {
  let appStateListener: ((state: string) => void) | null = null;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Math, 'random').mockReturnValue(0.5);
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      appStateListener = listener as (state: string) => void;
      return { remove: jest.fn() } as never;
    });
    service.getMyQuizResult.mockResolvedValue({
      joined: true,
      position: null,
      selectedOption: null,
      isCorrect: null,
      points: null,
      score: 0,
      correctCount: 0,
      rank: null,
      participantCount: 5,
    });
    service.getQuizLeaderboard.mockResolvedValue([]);
  });

  afterEach(async () => {
    await cleanup();
    jest.useRealTimers();
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it('joins, then follows the game by polling', async () => {
    service.joinQuizSession.mockResolvedValue(quizState());
    service.getQuizTick.mockImplementation(async () => openQuestion());

    await render(<TestConsumer />);
    await flush();
    expect(screen.getByTestId('phase')).toHaveTextContent('lobby');
    expect(service.getQuizTick).not.toHaveBeenCalled();

    await advance(2000);
    expect(service.getQuizTick).toHaveBeenCalledWith('s1');
    expect(screen.getByTestId('phase')).toHaveTextContent('answering');
  });

  it('locks in one answer per question', async () => {
    service.joinQuizSession.mockImplementation(async () => openQuestion());
    service.getQuizTick.mockImplementation(async () => openQuestion());
    service.submitQuizAnswer.mockResolvedValue({ accepted: true, selectedOption: 1 });

    await render(<TestConsumer />);
    await flush();

    await fireEvent.press(screen.getByTestId('answer-1'));
    await flush();
    await fireEvent.press(screen.getByTestId('answer-2'));
    await flush();

    expect(service.submitQuizAnswer).toHaveBeenCalledTimes(1);
    expect(service.submitQuizAnswer).toHaveBeenCalledWith('s1', 0, 1);
    expect(screen.getByTestId('selected')).toHaveTextContent('1');
  });

  it('unlocks the answer if the server rejects it', async () => {
    service.joinQuizSession.mockImplementation(async () => openQuestion());
    service.getQuizTick.mockImplementation(async () => openQuestion());
    service.submitQuizAnswer.mockRejectedValue(new Error('Time is up'));

    await render(<TestConsumer />);
    await flush();
    await fireEvent.press(screen.getByTestId('answer-1'));
    await flush();

    expect(screen.getByTestId('selected')).toHaveTextContent('null');
  });

  it('shows the join error, e.g. when not checked in', async () => {
    service.joinQuizSession.mockRejectedValue(new Error('Check in to this GBM to play'));

    await render(<TestConsumer />);
    await flush();

    expect(screen.getByTestId('error')).toHaveTextContent('join-error');
    await advance(10_000);
    expect(service.getQuizTick).not.toHaveBeenCalled();
  });

  it('stops polling in the background and catches up on return', async () => {
    service.joinQuizSession.mockResolvedValue(quizState());
    service.getQuizTick.mockImplementation(async () => quizState());

    await render(<TestConsumer />);
    await flush();

    await act(async () => appStateListener?.('background'));
    await advance(10_000);
    expect(service.getQuizTick).not.toHaveBeenCalled();

    await act(async () => appStateListener?.('active'));
    await flush();
    expect(service.getQuizTick).toHaveBeenCalledTimes(1);
  });
});
