import type { LeaderboardEntry } from '@/types/points';
import type { Database } from '@/types/supabase';

export type QuizStatus = Database['public']['Enums']['quiz_session_status'];

type LiveQuizSessionRow =
  Database['public']['Functions']['get_live_quiz_sessions']['Returns'][number];

/** A game in progress, for showing "Join live quiz" on its GBM. */
export interface LiveQuizSession {
  sessionId: LiveQuizSessionRow['session_id'];
  eventId: LiveQuizSessionRow['event_id'];
  status: LiveQuizSessionRow['status'];
  title: LiveQuizSessionRow['title'];
}

/** The question everyone sees. The correct answer is never included. */
export type QuizPointsMultiplier = 0 | 1 | 2;

export interface QuizQuestionView {
  prompt: string;
  options: string[];
  timeLimitSeconds: number;
  /** 0 = no points, 1 = standard, 2 = double points. */
  pointsMultiplier: QuizPointsMultiplier;
}

/** What every player sees about a game (get_quiz_tick / join_quiz_session). */
export interface QuizState {
  sessionId: string;
  eventId: string;
  title: string;
  status: QuizStatus;
  questionCount: number;
  participantCount: number;
  /** Zero-based; null in the lobby. */
  position: number | null;
  /** Present while a question is open or revealed. */
  question: QuizQuestionView | null;
  questionStartedAt: string | null;
  questionEndsAt: string | null;
  /** Only once the question is revealed. */
  correctOption: number | null;
  /** Why that's the answer; only once revealed, if the quiz has one. */
  explanation: string | null;
  /** Answers per option, only once revealed. */
  optionCounts: number[] | null;
  serverNow: string;
  pollMs: number;
}

/** The player's own standing (get_my_quiz_result). */
export interface QuizMyResult {
  joined: boolean;
  position: number | null;
  /** What they picked for the current question, if anything. */
  selectedOption: number | null;
  /** Null until the current question is revealed. */
  isCorrect: boolean | null;
  points: number | null;
  score: number;
  correctCount: number;
  rank: number | null;
  participantCount: number;
}

export interface QuizAnswerReceipt {
  /** False when an earlier answer to this question already counted. */
  accepted: boolean;
  selectedOption: number | null;
}

export type QuizLeaderboardEntry = LeaderboardEntry;

/** A question as an officer writes it. */
export interface QuizDraftQuestion {
  prompt: string;
  options: string[];
  correctOption: number;
  timeLimitSeconds: number;
  explanation: string | null;
  pointsMultiplier: QuizPointsMultiplier;
}

export interface QuizDraft {
  title: string;
  questions: QuizDraftQuestion[];
}
