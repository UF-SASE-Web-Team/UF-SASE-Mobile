import type { QuizDraft, QuizDraftQuestion } from '@/types/quiz';

// Mirrors the checks in save_quiz so officers see problems before saving.
export const QUIZ_LIMITS = {
  title: 80,
  prompt: 200,
  option: 75,
  explanation: 300,
  minOptions: 2,
  maxOptions: 4,
  maxQuestions: 30,
} as const;

export const QUIZ_TIME_LIMITS = [10, 20, 30, 60] as const;
export const DEFAULT_QUIZ_TIME_LIMIT = 20;

export function emptyQuizQuestion(): QuizDraftQuestion {
  return {
    prompt: '',
    options: ['', ''],
    correctOption: 0,
    timeLimitSeconds: DEFAULT_QUIZ_TIME_LIMIT,
    explanation: null,
    pointsMultiplier: 1,
  };
}

export function emptyQuizDraft(): QuizDraft {
  return { title: 'GBM Trivia', questions: [emptyQuizQuestion()] };
}

/** Remove an answer, keeping the correct answer pointed at the same text. */
export function removeQuizOption(question: QuizDraftQuestion, index: number): QuizDraftQuestion {
  if (question.options.length <= QUIZ_LIMITS.minOptions) return question;
  const options = question.options.filter((_, i) => i !== index);
  let correctOption = question.correctOption;
  if (index === correctOption) correctOption = 0;
  else if (index < correctOption) correctOption -= 1;
  return { ...question, options, correctOption };
}

/**
 * Problems keyed 'title' or 'q<index>' (one message per question). Empty
 * when the quiz can be saved.
 */
export function validateQuizDraft(draft: QuizDraft): Record<string, string> {
  const errors: Record<string, string> = {};
  const title = draft.title.trim();
  if (!title) errors.title = 'Give the quiz a title.';
  else if (title.length > QUIZ_LIMITS.title) {
    errors.title = `Keep the title under ${QUIZ_LIMITS.title} characters.`;
  }

  if (draft.questions.length === 0) errors.questions = 'Add at least one question.';
  if (draft.questions.length > QUIZ_LIMITS.maxQuestions) {
    errors.questions = `A quiz can have up to ${QUIZ_LIMITS.maxQuestions} questions.`;
  }

  draft.questions.forEach((question, index) => {
    const prompt = question.prompt.trim();
    const options = question.options.map((option) => option.trim());
    let message: string | null = null;
    if (!prompt) message = 'Write the question.';
    else if (prompt.length > QUIZ_LIMITS.prompt) {
      message = `Keep the question under ${QUIZ_LIMITS.prompt} characters.`;
    } else if (options.length < QUIZ_LIMITS.minOptions || options.length > QUIZ_LIMITS.maxOptions) {
      message = 'Give 2 to 4 answers.';
    } else if (options.some((option) => !option)) message = 'Fill in every answer.';
    else if (options.some((option) => option.length > QUIZ_LIMITS.option)) {
      message = `Keep answers under ${QUIZ_LIMITS.option} characters.`;
    } else if (question.correctOption < 0 || question.correctOption >= options.length) {
      message = 'Mark the correct answer.';
    } else if ((question.explanation?.trim().length ?? 0) > QUIZ_LIMITS.explanation) {
      message = `Keep the explanation under ${QUIZ_LIMITS.explanation} characters.`;
    }
    if (message) errors[`q${index}`] = message;
  });

  return errors;
}
