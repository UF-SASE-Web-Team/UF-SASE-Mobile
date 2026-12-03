import React from 'react';
import { StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { SlideInDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { QuizShape } from '@/components/quiz/QuizAnswerGrid';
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

const DECOR_SIZE = space['1200'] * 2;

interface QuizResultCardProps {
  result: QuizMyResult;
  answered: boolean;
}

/** How the player did on the question just revealed: a green or red panel. */
export function QuizResultCard({ result, answered }: QuizResultCardProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();

  const correct = result.isCorrect === true;
  const ink = correct ? colors.content.onSuccess.primary : colors.content.onDanger.primary;
  const onBlock = colors.content.onMedia.primary;
  const title = correct ? 'Correct' : answered ? 'Incorrect' : "Time's up";

  return (
    <Animated.View
      entering={SlideInDown.duration(320)}
      style={[
        styles.panel,
        correct ? styles.panelCorrect : styles.panelWrong,
        { paddingBottom: insets.bottom },
      ]}
      accessibilityLiveRegion="polite"
      testID="quiz-result-card"
    >
      <View style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants">
        <QuizShape shape="triangle" size={DECOR_SIZE} color={onBlock} style={styles.decorTop} />
        <QuizShape shape="circle" size={DECOR_SIZE} color={onBlock} style={styles.decorSide} />
        <QuizShape shape="diamond" size={DECOR_SIZE} color={onBlock} style={styles.decorBottom} />
      </View>

      <Animated.View
        entering={ZoomIn.delay(200).duration(260)}
        style={[styles.badge, correct ? styles.blockCorrect : styles.blockWrong]}
      >
        <Ionicons name={correct ? 'checkmark' : 'close'} size={iconSize.lg} color={onBlock} />
      </Animated.View>
      <Text variant="bodyStrong" color={ink}>
        {title}
      </Text>
      <View style={[styles.points, correct ? styles.blockCorrect : styles.blockWrong]}>
        <Text variant="title" color={onBlock}>
          +
        </Text>
        <CountUp
          value={result.points ?? 0}
          delayMs={300}
          durationMs={700}
          color={onBlock}
          style={textStyles.title}
        />
      </View>
      {result.rank ? (
        <Text variant="bodySm" color={ink}>
          You&apos;re in{' '}
          <Text variant="bodySmStrong" color={ink}>
            {ordinal(result.rank)} place
          </Text>
        </Text>
      ) : null}
    </Animated.View>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    panel: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: space['200'],
      overflow: 'hidden',
      borderTopLeftRadius: radius.lg,
      borderTopRightRadius: radius.lg,
    },
    panelCorrect: {
      backgroundColor: colors.surface.success.primary,
    },
    panelWrong: {
      backgroundColor: colors.surface.danger.primary,
    },
    blockCorrect: {
      backgroundColor: colors.surface.success.secondary,
    },
    blockWrong: {
      backgroundColor: colors.surface.danger.secondary,
    },
    badge: {
      width: iconSize.xl,
      height: iconSize.xl,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.full,
    },
    points: {
      flexDirection: 'row',
      paddingHorizontal: space['600'],
      paddingVertical: space['150'],
      borderRadius: radius.sm,
    },
    decorTop: {
      position: 'absolute',
      top: -space['500'],
      left: -space['600'],
      opacity: 0.14,
      transform: [{ rotate: '-18deg' }],
    },
    decorSide: {
      position: 'absolute',
      right: -space['1000'],
      bottom: space['1200'] * 2,
      opacity: 0.14,
    },
    decorBottom: {
      position: 'absolute',
      left: space['400'],
      bottom: -space['800'],
      opacity: 0.14,
      transform: [{ rotate: '45deg' }, { scale: 0.8 }],
    },
  });
