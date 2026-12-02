import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Text } from '@/components/ui/Text';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { type Colors, borderWidth, iconSize, radius, space } from '@/theme';

type Accent = 'primary' | 'secondary' | 'tertiary' | 'quaternary';

/**
 * Each answer has its own colour, shape and letter, so colour is never the
 * only way to tell them apart (and they match the projector).
 */
export const QUIZ_ANSWER_LOOKS: {
  letter: string;
  icon: keyof typeof Ionicons.glyphMap;
  accent: Accent;
}[] = [
  { letter: 'A', icon: 'triangle', accent: 'primary' },
  { letter: 'B', icon: 'diamond', accent: 'secondary' },
  { letter: 'C', icon: 'ellipse', accent: 'tertiary' },
  { letter: 'D', icon: 'square', accent: 'quaternary' },
];

interface QuizAnswerGridProps {
  options: string[];
  /** The player's pick for this question, if any. */
  selectedOption: number | null;
  /** Set once revealed: highlights the right answer and shows counts. */
  correctOption?: number | null;
  optionCounts?: number[] | null;
  disabled?: boolean;
  onSelect?: (index: number) => void;
}

export function QuizAnswerGrid({
  options,
  selectedOption,
  correctOption = null,
  optionCounts = null,
  disabled = false,
  onSelect,
}: QuizAnswerGridProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const revealed = correctOption !== null;

  return (
    <View style={styles.grid} accessibilityRole="radiogroup">
      {options.map((option, index) => {
        const look = QUIZ_ANSWER_LOOKS[index];
        const isSelected = selectedOption === index;
        const isCorrect = revealed && correctOption === index;
        const faded = revealed ? !isCorrect : selectedOption !== null && !isSelected;
        const count = optionCounts?.[index];
        const labelParts = [`Answer ${look.letter}: ${option}`];
        if (isSelected) labelParts.push('your answer');
        if (isCorrect) labelParts.push('correct answer');
        if (revealed && count !== undefined) labelParts.push(`${count} picked`);

        return (
          <Pressable
            key={look.letter}
            accessibilityRole="radio"
            accessibilityLabel={labelParts.join(', ')}
            accessibilityState={{ disabled: disabled || revealed, selected: isSelected }}
            disabled={disabled || revealed}
            onPress={() => onSelect?.(index)}
            testID={`quiz-answer-${index}`}
            style={({ pressed }) => [
              styles.tile,
              { backgroundColor: colors.surface.accentSubtle[look.accent] },
              isSelected && styles.tileSelected,
              isCorrect && styles.tileCorrect,
              faded && styles.tileFaded,
              pressed && styles.tilePressed,
            ]}
          >
            <View style={styles.tileHeader}>
              <Ionicons
                name={look.icon}
                size={iconSize.md}
                color={colors.content.accent[look.accent]}
              />
              <Text variant="bodyStrong" color={colors.content.onAccentSubtle[look.accent]}>
                {look.letter}
              </Text>
              {isCorrect ? (
                <Ionicons
                  name="checkmark-circle"
                  size={iconSize.md}
                  color={colors.content.onSuccess.primary}
                  style={styles.trailingIcon}
                />
              ) : isSelected ? (
                <Ionicons
                  name="lock-closed"
                  size={iconSize.sm}
                  color={colors.content.onAccentSubtle[look.accent]}
                  style={styles.trailingIcon}
                />
              ) : null}
            </View>
            <Text
              variant="bodyStrong"
              color={colors.content.onAccentSubtle[look.accent]}
              numberOfLines={3}
            >
              {option}
            </Text>
            {revealed && count !== undefined ? (
              <Text variant="bodySm" color={colors.content.onAccentSubtle[look.accent]}>
                {count} picked
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: space['300'],
    },
    tile: {
      flexBasis: '47%',
      flexGrow: 1,
      minHeight: 112,
      gap: space['150'],
      padding: space['300'],
      borderRadius: radius.md,
      borderWidth: borderWidth.lg,
      borderColor: 'transparent',
    },
    tileHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space['150'],
    },
    trailingIcon: {
      marginLeft: 'auto',
    },
    tileSelected: {
      borderColor: colors.border.base.strong,
    },
    tileCorrect: {
      borderColor: colors.border.success.primary,
    },
    tileFaded: {
      opacity: 0.45,
    },
    tilePressed: {
      opacity: 0.8,
    },
  });
