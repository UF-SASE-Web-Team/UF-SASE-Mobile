// Live GBM quiz. The database decides everything (who may play, timing,
// scoring, what is revealed); these functions only shape requests and replies.

import { supabase } from '@/lib/supabase';
import type {
  LiveQuizSession,
  QuizPointsMultiplier,
  QuizAnswerReceipt,
  QuizDraft,
  QuizLeaderboardEntry,
  QuizMyResult,
  QuizState,
} from '@/types/quiz';

export const QUIZ_LEADERBOARD_SIZE = 5;

type JsonObject = Record<string, unknown>;

const asNumber = (value: unknown, fallback = 0): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;
const asNullableNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;
const asNullableString = (value: unknown): string | null =>
  typeof value === 'string' ? value : null;
const asMultiplier = (value: unknown): QuizPointsMultiplier =>
  value === 0 || value === 2 ? value : 1;

export function toQuizState(raw: unknown): QuizState {
  const data = (raw ?? {}) as JsonObject;
  const question = data.question as JsonObject | null | undefined;
  return {
    sessionId: String(data.session_id ?? ''),
    eventId: String(data.event_id ?? ''),
    title: String(data.title ?? ''),
    status: (data.status as QuizState['status']) ?? 'lobby',
    questionCount: asNumber(data.question_count),
    participantCount: asNumber(data.participant_count),
    position: asNullableNumber(data.position),
    question: question
      ? {
          prompt: String(question.prompt ?? ''),
          options: Array.isArray(question.options) ? question.options.map(String) : [],
          timeLimitSeconds: asNumber(question.time_limit_seconds, 20),
          pointsMultiplier: asMultiplier(question.points_multiplier),
        }
      : null,
    questionStartedAt: asNullableString(data.question_started_at),
    questionEndsAt: asNullableString(data.question_ends_at),
    correctOption: asNullableNumber(data.correct_option),
    explanation: asNullableString(data.explanation),
    optionCounts: Array.isArray(data.option_counts) ? data.option_counts.map(Number) : null,
    serverNow: asNullableString(data.server_now) ?? new Date().toISOString(),
    pollMs: asNumber(data.poll_ms, 2000),
  };
}

function toMyResult(raw: unknown): QuizMyResult {
  const data = (raw ?? {}) as JsonObject;
  return {
    joined: data.joined === true,
    position: asNullableNumber(data.position),
    selectedOption: asNullableNumber(data.selected_option),
    isCorrect: typeof data.is_correct === 'boolean' ? data.is_correct : null,
    points: asNullableNumber(data.points),
    score: asNumber(data.score),
    correctCount: asNumber(data.correct_count),
    rank: asNullableNumber(data.member_rank),
    participantCount: asNumber(data.participant_count),
  };
}

/** Games in progress right now. */
export async function getLiveQuizSessions(): Promise<LiveQuizSession[]> {
  const { data, error } = await supabase.rpc('get_live_quiz_sessions');
  if (error) throw error;
  return (data ?? []).map((row) => ({
    sessionId: row.session_id,
    eventId: row.event_id,
    status: row.status,
    title: row.title,
  }));
}

/** Join a game. Fails unless the member is checked in to its GBM. */
export async function joinQuizSession(sessionId: string): Promise<QuizState> {
  const { data, error } = await supabase.rpc('join_quiz_session', { p_session_id: sessionId });
  if (error) throw error;
  return toQuizState(data);
}

/** The game's current state. Phones repeat this every few seconds. */
export async function getQuizTick(sessionId: string): Promise<QuizState> {
  const { data, error } = await supabase.rpc('get_quiz_tick', { p_session_id: sessionId });
  if (error) throw error;
  return toQuizState(data);
}

export async function submitQuizAnswer(
  sessionId: string,
  position: number,
  option: number,
): Promise<QuizAnswerReceipt> {
  const { data, error } = await supabase.rpc('submit_quiz_answer', {
    p_session_id: sessionId,
    p_position: position,
    p_option: option,
  });
  if (error) throw error;
  const receipt = (data ?? {}) as JsonObject;
  return {
    accepted: receipt.accepted === true,
    selectedOption: asNullableNumber(receipt.selected_option),
  };
}

export async function getMyQuizResult(sessionId: string): Promise<QuizMyResult> {
  const { data, error } = await supabase.rpc('get_my_quiz_result', { p_session_id: sessionId });
  if (error) throw error;
  return toMyResult(data);
}

export async function getQuizLeaderboard(
  sessionId: string,
  limit: number = QUIZ_LEADERBOARD_SIZE,
): Promise<QuizLeaderboardEntry[]> {
  const { data, error } = await supabase.rpc('get_quiz_leaderboard', {
    p_session_id: sessionId,
    p_limit: limit,
  });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    rank: row.member_rank,
    userId: row.user_id,
    fullName: row.full_name,
    username: row.username ?? null,
    avatarUrl: row.avatar_url ?? null,
    points: row.points,
    isMe: row.is_me,
  }));
}

// Officers ------------------------------------------------------------------

/** The event's quiz with answers, for editing. Null when it has none. */
export async function getEventQuiz(eventId: string): Promise<QuizDraft | null> {
  const { data, error } = await supabase.rpc('get_event_quiz', { p_event_id: eventId });
  if (error) throw error;
  if (!data) return null;
  const quiz = data as JsonObject;
  const questions = Array.isArray(quiz.questions) ? (quiz.questions as JsonObject[]) : [];
  return {
    title: String(quiz.title ?? ''),
    questions: questions.map((q) => ({
      prompt: String(q.prompt ?? ''),
      options: Array.isArray(q.options) ? q.options.map(String) : [],
      correctOption: asNumber(q.correct_option),
      timeLimitSeconds: asNumber(q.time_limit_seconds, 20),
      explanation: asNullableString(q.explanation),
      pointsMultiplier: asMultiplier(q.points_multiplier),
    })),
  };
}

/** Create or replace the event's quiz. The database validates every question. */
export async function saveQuiz(eventId: string, draft: QuizDraft): Promise<void> {
  const { error } = await supabase.rpc('save_quiz', {
    p_event_id: eventId,
    p_title: draft.title.trim(),
    p_questions: draft.questions.map((q) => ({
      prompt: q.prompt.trim(),
      options: q.options.map((option) => option.trim()),
      correct_option: q.correctOption,
      time_limit_seconds: q.timeLimitSeconds,
      explanation: q.explanation?.trim() || null,
      points_multiplier: q.pointsMultiplier,
    })),
  });
  if (error) throw error;
}

export async function deleteQuiz(eventId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_quiz', { p_event_id: eventId });
  if (error) throw error;
}

/**
 * Sign the website's /live host page in as this officer, by the code it shows.
 * The database rejects wrong or expired codes and non-officers.
 */
export async function approveQuizHostPairing(code: string): Promise<void> {
  const { error } = await supabase.rpc('approve_quiz_host_pairing', { p_code: code.trim() });
  if (error) throw error;
}
