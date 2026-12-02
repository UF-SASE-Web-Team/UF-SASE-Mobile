import { emptyQuizDraft, removeQuizOption, validateQuizDraft } from '@/lib/quizDraft';
import type { QuizDraftQuestion } from '@/types/quiz';

const question = (overrides: Partial<QuizDraftQuestion> = {}): QuizDraftQuestion => ({
  prompt: 'What city is UF in?',
  options: ['Tampa', 'Gainesville', 'Orlando'],
  correctOption: 1,
  timeLimitSeconds: 20,
  explanation: null,
  pointsMultiplier: 1,
  ...overrides,
});

describe('quizDraft', () => {
  it('accepts a complete quiz', () => {
    expect(validateQuizDraft({ title: 'Trivia', questions: [question()] })).toEqual({});
  });

  it('flags a missing title, empty question and blank answers by question', () => {
    const errors = validateQuizDraft({
      title: '  ',
      questions: [question(), question({ prompt: '' }), question({ options: ['A', ' '] })],
    });
    expect(Object.keys(errors).sort()).toEqual(['q1', 'q2', 'title']);
  });

  it('needs at least one question', () => {
    expect(validateQuizDraft({ title: 'Trivia', questions: [] })).toHaveProperty('questions');
  });

  it('starts new quizzes invalid until the first question is written', () => {
    expect(validateQuizDraft(emptyQuizDraft())).toHaveProperty('q0');
  });

  it('keeps the correct answer on the same text when an answer is removed', () => {
    expect(removeQuizOption(question(), 0)).toMatchObject({
      options: ['Gainesville', 'Orlando'],
      correctOption: 0,
    });
    expect(removeQuizOption(question(), 2).correctOption).toBe(1);
    // Removing the correct answer falls back to the first.
    expect(removeQuizOption(question(), 1).correctOption).toBe(0);
  });

  it('never drops below two answers', () => {
    const two = question({ options: ['A', 'B'], correctOption: 0 });
    expect(removeQuizOption(two, 1)).toBe(two);
  });
});
