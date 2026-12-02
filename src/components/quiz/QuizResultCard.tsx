import React from 'react';
import { StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Text } from '@/components/ui/Text';
import { CountUp } from '@/components/wrapped/CountUp';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { type Colors, iconSize, radius, space } from '@/theme';
import { textStyles } from '@/theme/typography';
import type { QuizMyResult } from '@/types/quiz';

/** "1st", "2nd", "23rd". */
export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

interface QuizResultCardProps {
  /** Null while the result is still loading. */
  result: QuizMyResult | null;
  answered: boolean;
}

/** How the player did on the question just revealed. */
export function QuizResultCard({ result, answered }: QuizResultCardProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const correct = result?.isCorrect === true;
  // Text sits on the success surface when right, so it uses its content colour.
  const ink = correct ? colors.content.onSuccess.primary : colors.content.onBase.primary;
  const subInk = correct ? colors.content.onSuccess.primary : colors.content.onBase.secondary;
  const title = !result
    ? 'Checking your answer…'
    : correct
      ? 'Correct!'
      : answered
        ? 'Not quite'
        : 'No answer';

  return (
    <View
      style={[styles.card, result && (correct ? styles.cardCorrect : styles.cardWrong)]}
      accessibilityLiveRegion="polite"
      testID="quiz-result-card"
    >
      <View style={styles.header}>
        {result ? (
          <Ionicons
            name={correct ? 'checkmark-circle' : 'close-circle'}
            size={iconSize.lg}
            color={subInk}
          />
        ) : null}
        <Text variant="title" color={ink}>
          {title}
        </Text>
      </View>

      {result ? (
        <View style={styles.stats}>
          <View style={styles.stat}>
            <Text variant="bodySm" color={subInk}>
              This question
            </Text>
            <CountUp
              value={result.points ?? 0}
              durationMs={700}
              color={ink}
              style={textStyles.title}
            />
          </View>
          <View style={styles.stat}>
            <Text variant="bodySm" color={subInk}>
              Total score
            </Text>
            <Text variant="title" color={ink}>
              {result.score.toLocaleString()}
            </Text>
          </View>
          <View style={styles.stat}>
            <Text variant="bodySm" color={subInk}>
              Rank
            </Text>
            <Text variant="title" color={ink}>
              {result.rank ? ordinal(result.rank) : '—'}
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    card: {
      gap: space['300'],
      padding: space['400'],
      borderRadius: radius.lg,
      backgroundColor: colors.surface.base.secondary,
    },
    cardCorrect: {
      backgroundColor: colors.surface.success.primary,
    },
    cardWrong: {
      backgroundColor: colors.surface.base.tertiary,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space['200'],
    },
    stats: {
      flexDirection: 'row',
      gap: space['300'],
    },
    stat: {
      flex: 1,
      gap: space['050'],
    },
  });
