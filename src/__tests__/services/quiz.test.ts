import { supabase } from '@/lib/supabase';
import {
  getEventQuiz,
  joinQuizByCode,
  getQuizLeaderboard,
  getQuizTick,
  joinQuizSession,
  saveQuiz,
  submitQuizAnswer,
} from '@/services/quiz';

const rpc = supabase.rpc as jest.Mock;

describe('quiz service', () => {
  beforeEach(() => rpc.mockReset());

  it('joins a game and reads its state without any correct answer', async () => {
    rpc.mockResolvedValue({
      data: {
        session_id: 's1',
        event_id: 'e1',
        title: 'Trivia',
        status: 'question',
        question_count: 3,
        participant_count: 12,
        position: 0,
        question: { prompt: 'Q?', options: ['a', 'b'], time_limit_seconds: 15 },
        question_started_at: '2026-12-02T20:00:05Z',
        question_ends_at: '2026-12-02T20:00:20Z',
        correct_option: null,
        option_counts: null,
        server_now: '2026-12-02T20:00:00Z',
        poll_ms: 3000,
      },
      error: null,
    });

    const state = await joinQuizSession('s1');

    expect(rpc).toHaveBeenCalledWith('join_quiz_session', { p_session_id: 's1' });
    expect(state).toMatchObject({
      status: 'question',
      position: 0,
      question: { prompt: 'Q?', options: ['a', 'b'], timeLimitSeconds: 15 },
      correctOption: null,
      pollMs: 3000,
    });
  });

  it('passes server errors through, e.g. not checked in', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'Check in to this GBM to play' } });
    await expect(getQuizTick('s1')).rejects.toEqual({ message: 'Check in to this GBM to play' });
  });

  it('submits an answer by question position', async () => {
    rpc.mockResolvedValue({ data: { accepted: false, selected_option: 2 }, error: null });

    await expect(submitQuizAnswer('s1', 1, 0)).resolves.toEqual({
      accepted: false,
      selectedOption: 2,
    });
    expect(rpc).toHaveBeenCalledWith('submit_quiz_answer', {
      p_session_id: 's1',
      p_position: 1,
      p_option: 0,
    });
  });

  it('maps the quiz leaderboard to leaderboard rows', async () => {
    rpc.mockResolvedValue({
      data: [
        {
          member_rank: 1,
          user_id: 'u1',
          full_name: 'Alice',
          username: 'alice',
          avatar_url: null,
          points: 1900,
          is_me: true,
        },
      ],
      error: null,
    });

    await expect(getQuizLeaderboard('s1', 5)).resolves.toEqual([
      {
        rank: 1,
        userId: 'u1',
        fullName: 'Alice',
        username: 'alice',
        avatarUrl: null,
        points: 1900,
        isMe: true,
      },
    ]);
  });

  it('returns null when a GBM has no quiz yet', async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await expect(getEventQuiz('e1')).resolves.toBeNull();
  });

  it('saves a trimmed quiz in the shape the database expects', async () => {
    rpc.mockResolvedValue({ data: 'quiz-1', error: null });

    await saveQuiz('e1', {
      title: ' Trivia ',
      questions: [
        {
          prompt: ' Q? ',
          options: [' a', 'b '],
          correctOption: 1,
          timeLimitSeconds: 30,
          explanation: ' Because. ',
        },
      ],
    });

    expect(rpc).toHaveBeenCalledWith('save_quiz', {
      p_event_id: 'e1',
      p_title: 'Trivia',
      p_questions: [
        {
          prompt: 'Q?',
          options: ['a', 'b'],
          correct_option: 1,
          time_limit_seconds: 30,
          explanation: 'Because.',
        },
      ],
    });
  });

  it('joins a game hosted without a GBM by its code', async () => {
    rpc.mockResolvedValue({
      data: { session_id: 's9', event_id: null, status: 'lobby', title: 'Anytime' },
      error: null,
    });

    const state = await joinQuizByCode(' 053213 ');

    expect(rpc).toHaveBeenCalledWith('join_quiz_by_code', { p_code: '053213' });
    expect(state).toMatchObject({ sessionId: 's9', status: 'lobby' });
  });
});
