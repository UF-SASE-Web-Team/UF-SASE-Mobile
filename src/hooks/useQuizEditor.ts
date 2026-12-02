import { useEffect, useRef, useState } from 'react';
import { getFriendlyErrorMessage } from '@/lib/errors';
import {
  QUIZ_LIMITS,
  emptyQuizDraft,
  emptyQuizQuestion,
  removeQuizOption,
  validateQuizDraft,
} from '@/lib/quizDraft';
import { deleteQuiz, getEventQuiz, saveQuiz } from '@/services/quiz';
import type { QuizDraftQuestion, QuizPointsMultiplier } from '@/types/quiz';

/** A question being edited, with a stable key for the list. */
export interface EditorQuestion extends QuizDraftQuestion {
  key: string;
}

/** Loads, edits, saves and deletes the live quiz for one GBM. */
export function useQuizEditor(eventId: string | undefined) {
  const nextKey = useRef(0);
  const withKey = (question: QuizDraftQuestion): EditorQuestion => ({
    ...question,
    key: `q-${nextKey.current++}`,
  });

  const [title, setTitle] = useState('');
  const [questions, setQuestions] = useState<EditorQuestion[] | null>(null);
  const [exists, setExists] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);

  useEffect(() => {
    if (!eventId) return;
    let active = true;
    getEventQuiz(eventId)
      .then((quiz) => {
        if (!active) return;
        const draft = quiz ?? emptyQuizDraft();
        setExists(Boolean(quiz));
        setTitle(draft.title);
        setQuestions(draft.questions.map(withKey));
      })
      .catch((cause) => {
        if (active) setLoadError(getFriendlyErrorMessage(cause, 'Could not load the quiz.'));
      });
    return () => {
      active = false;
    };
  }, [eventId]);

  const touched = () => setSaveError(null);

  const changeTitle = (value: string) => {
    setTitle(value);
    setErrors(({ title: _cleared, ...rest }) => rest);
    touched();
  };

  const updateQuestion = (index: number, update: (question: EditorQuestion) => EditorQuestion) => {
    setQuestions((current) =>
      current ? current.map((question, i) => (i === index ? update(question) : question)) : current,
    );
    setErrors(({ [`q${index}`]: _cleared, ...rest }) => rest);
    touched();
  };

  const changePrompt = (index: number, prompt: string) =>
    updateQuestion(index, (question) => ({ ...question, prompt }));

  const changeOption = (index: number, optionIndex: number, text: string) =>
    updateQuestion(index, (question) => ({
      ...question,
      options: question.options.map((option, i) => (i === optionIndex ? text : option)),
    }));

  const addOption = (index: number) =>
    updateQuestion(index, (question) =>
      question.options.length >= QUIZ_LIMITS.maxOptions
        ? question
        : { ...question, options: [...question.options, ''] },
    );

  const removeOption = (index: number, optionIndex: number) =>
    updateQuestion(index, (question) => ({
      ...question,
      ...removeQuizOption(question, optionIndex),
    }));

  const markCorrect = (index: number, optionIndex: number) =>
    updateQuestion(index, (question) => ({ ...question, correctOption: optionIndex }));

  const changeTimeLimit = (index: number, timeLimitSeconds: number) =>
    updateQuestion(index, (question) => ({ ...question, timeLimitSeconds }));

  const changePoints = (index: number, pointsMultiplier: QuizPointsMultiplier) =>
    updateQuestion(index, (question) => ({ ...question, pointsMultiplier }));

  const changeExplanation = (index: number, explanation: string) =>
    updateQuestion(index, (question) => ({ ...question, explanation }));

  const addQuestion = () => {
    setQuestions((current) =>
      current && current.length < QUIZ_LIMITS.maxQuestions
        ? [...current, withKey(emptyQuizQuestion())]
        : current,
    );
    touched();
  };

  const removeQuestion = (index: number) => {
    setQuestions((current) => (current ? current.filter((_, i) => i !== index) : current));
    setErrors({});
    touched();
  };

  const moveQuestion = (index: number, direction: -1 | 1) => {
    setQuestions((current) => {
      if (!current) return current;
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setErrors({});
    touched();
  };

  /** Returns true when saved. */
  const save = async (): Promise<boolean> => {
    if (!eventId || !questions) return false;
    const draft = { title, questions };
    const problems = validateQuizDraft(draft);
    setErrors(problems);
    if (Object.keys(problems).length > 0) {
      setSaveError('Fix the highlighted questions, then save.');
      return false;
    }
    setBusy('save');
    setSaveError(null);
    try {
      await saveQuiz(eventId, draft);
      setExists(true);
      return true;
    } catch (cause) {
      setSaveError(getFriendlyErrorMessage(cause, 'Could not save the quiz.'));
      return false;
    } finally {
      setBusy(null);
    }
  };

  /** Returns true when deleted. */
  const remove = async (): Promise<boolean> => {
    if (!eventId) return false;
    setBusy('delete');
    try {
      await deleteQuiz(eventId);
      return true;
    } catch (cause) {
      setSaveError(getFriendlyErrorMessage(cause, 'Could not delete the quiz.'));
      return false;
    } finally {
      setBusy(null);
    }
  };

  return {
    title,
    questions,
    exists,
    loadError,
    errors,
    saveError,
    busy,
    changeTitle,
    changePrompt,
    changeOption,
    addOption,
    removeOption,
    markCorrect,
    changeTimeLimit,
    changePoints,
    changeExplanation,
    addQuestion,
    removeQuestion,
    moveQuestion,
    save,
    remove,
  };
}
