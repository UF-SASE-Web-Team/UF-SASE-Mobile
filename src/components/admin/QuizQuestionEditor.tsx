import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { QUIZ_ANSWER_LOOKS } from '@/components/quiz/QuizAnswerGrid';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Text } from '@/components/ui/Text';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { QUIZ_LIMITS, QUIZ_TIME_LIMITS } from '@/lib/quizDraft';
import { type Colors, borderWidth, iconSize, radius, space } from '@/theme';
import type { QuizDraftQuestion, QuizPointsMultiplier } from '@/types/quiz';

const POINT_OPTIONS = [
  { value: '1', label: 'Standard', accessibilityLabel: 'Standard points' },
  { value: '2', label: 'Double', accessibilityLabel: 'Double points' },
  { value: '0', label: 'None', accessibilityLabel: 'No points' },
] as const;

const TIME_OPTIONS = QUIZ_TIME_LIMITS.map((seconds) => ({
  value: String(seconds),
  label: `${seconds}s`,
  accessibilityLabel: `${seconds} seconds`,
}));

interface QuizQuestionEditorProps {
  index: number;
  total: number;
  question: QuizDraftQuestion;
  error?: string;
  disabled?: boolean;
  onChangePrompt: (prompt: string) => void;
  onChangeOption: (optionIndex: number, text: string) => void;
  onAddOption: () => void;
  onRemoveOption: (optionIndex: number) => void;
  onMarkCorrect: (optionIndex: number) => void;
  onChangeTimeLimit: (seconds: number) => void;
  onChangePoints: (multiplier: QuizPointsMultiplier) => void;
  onChangeExplanation: (text: string) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
}

/** One quiz question: prompt, 2-4 answers (one marked correct) and a time limit. */
export function QuizQuestionEditor({
  index,
  total,
  question,
  error,
  disabled,
  onChangePrompt,
  onChangeOption,
  onAddOption,
  onRemoveOption,
  onMarkCorrect,
  onChangeTimeLimit,
  onChangePoints,
  onChangeExplanation,
  onMove,
  onRemove,
}: QuizQuestionEditorProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const number = index + 1;
  // A custom limit saved from the website still shows as selected.
  const timeOptions = TIME_OPTIONS.some((o) => o.value === String(question.timeLimitSeconds))
    ? TIME_OPTIONS
    : [
        ...TIME_OPTIONS,
        {
          value: String(question.timeLimitSeconds),
          label: `${question.timeLimitSeconds}s`,
          accessibilityLabel: `${question.timeLimitSeconds} seconds`,
        },
      ];

  const iconButton = (
    icon: keyof typeof Ionicons.glyphMap,
    label: string,
    onPress: () => void,
    off = false,
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || off }}
      disabled={disabled || off}
      hitSlop={space['100']}
      onPress={onPress}
      style={(disabled || off) && styles.off}
    >
      <Ionicons name={icon} size={iconSize.md} color={colors.content.onBase.secondary} />
    </Pressable>
  );

  return (
    <View style={[styles.card, error && styles.cardError]} testID={`quiz-question-${index}`}>
      <View style={styles.header}>
        <Text variant="bodyStrong" style={styles.flex}>
          Question {number}
        </Text>
        {iconButton('arrow-up', `Move question ${number} up`, () => onMove(-1), index === 0)}
        {iconButton(
          'arrow-down',
          `Move question ${number} down`,
          () => onMove(1),
          index === total - 1,
        )}
        {iconButton('trash-outline', `Delete question ${number}`, onRemove, total <= 1)}
      </View>

      <Input
        accessibilityLabel={`Question ${number}`}
        placeholder="Ask a question"
        value={question.prompt}
        onChangeText={onChangePrompt}
        editable={!disabled}
        maxLength={QUIZ_LIMITS.prompt}
        multiline
      />

      <View style={styles.options}>
        {question.options.map((option, optionIndex) => {
          const look = QUIZ_ANSWER_LOOKS[optionIndex];
          const correct = question.correctOption === optionIndex;
          return (
            <View key={look.letter} style={styles.optionRow}>
              <Pressable
                accessibilityRole="radio"
                accessibilityLabel={`Answer ${look.letter} is correct`}
                accessibilityState={{ checked: correct, disabled }}
                disabled={disabled}
                hitSlop={space['100']}
                onPress={() => onMarkCorrect(optionIndex)}
              >
                <Ionicons
                  name={correct ? 'checkmark-circle' : 'ellipse-outline'}
                  size={iconSize.md}
                  color={
                    correct ? colors.content.onSuccess.primary : colors.content.onBase.secondary
                  }
                />
              </Pressable>
              <Ionicons
                name={look.icon}
                size={iconSize.sm}
                color={colors.content.accent[look.accent]}
              />
              <Input
                accessibilityLabel={`Question ${number}, answer ${look.letter}`}
                placeholder={`Answer ${look.letter}`}
                value={option}
                onChangeText={(text) => onChangeOption(optionIndex, text)}
                editable={!disabled}
                maxLength={QUIZ_LIMITS.option}
                containerStyle={styles.flex}
              />
              {iconButton(
                'close',
                `Remove answer ${look.letter}`,
                () => onRemoveOption(optionIndex),
                question.options.length <= QUIZ_LIMITS.minOptions,
              )}
            </View>
          );
        })}
        {question.options.length < QUIZ_LIMITS.maxOptions ? (
          <Button size="sm" variant="ghost" onPress={onAddOption} disabled={disabled}>
            Add answer
          </Button>
        ) : null}
      </View>

      <View style={styles.timeRow}>
        <Text variant="bodySmStrong">Time to answer</Text>
        <SegmentedControl
          options={timeOptions}
          value={String(question.timeLimitSeconds)}
          onChange={(value) => onChangeTimeLimit(Number(value))}
          disabled={disabled}
          accessibilityRole="radio"
        />
      </View>

      <View style={styles.timeRow}>
        <Text variant="bodySmStrong">Points</Text>
        <SegmentedControl
          options={POINT_OPTIONS}
          value={String(question.pointsMultiplier)}
          onChange={(value) => onChangePoints(Number(value) as QuizPointsMultiplier)}
          disabled={disabled}
          accessibilityRole="radio"
        />
      </View>

      <Input
        accessibilityLabel={`Question ${number} explanation`}
        placeholder="Explanation shown after the reveal (optional)"
        value={question.explanation ?? ''}
        onChangeText={onChangeExplanation}
        editable={!disabled}
        maxLength={QUIZ_LIMITS.explanation}
        multiline
      />

      {error ? (
        <Text variant="bodySm" color={colors.border.danger.primary} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    card: {
      gap: space['300'],
      padding: space['300'],
      borderRadius: radius.md,
      borderWidth: borderWidth.sm,
      borderColor: colors.border.base.subtle,
      backgroundColor: colors.surface.base.secondary,
    },
    cardError: {
      borderColor: colors.border.danger.primary,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space['300'],
    },
    flex: { flex: 1 },
    off: { opacity: 0.35 },
    options: { gap: space['200'] },
    optionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space['200'],
    },
    timeRow: { gap: space['150'] },
  });
