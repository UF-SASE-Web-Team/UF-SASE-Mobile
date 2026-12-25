import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Text } from '@/components/ui/Text';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { msUntil } from '@/lib/quizClock';
import { type Colors, radius, space } from '@/theme';

/** Under this many seconds left, the bar changes colour. */
const HURRY_SECONDS = 5;

interface QuizCountdownBarProps {
  endsAt: string | null;
  totalSeconds: number;
  /** Server time minus phone time, so every phone counts down together. */
  offsetMs: number;
}

/** Time left to answer, drawn from the server's deadline. */
export function QuizCountdownBar({ endsAt, totalSeconds, offsetMs }: QuizCountdownBarProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(1);
  const totalMs = Math.max(1, totalSeconds * 1000);
  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(0, Math.ceil(msUntil(endsAt, offsetMs) / 1000)),
  );

  useEffect(() => {
    const remaining = Math.max(0, msUntil(endsAt, offsetMs));
    progress.value = Math.min(1, remaining / totalMs);
    if (!reducedMotion) {
      progress.value = withTiming(0, { duration: remaining, easing: Easing.linear });
    }
    const timer = setInterval(() => {
      const left = Math.max(0, msUntil(endsAt, offsetMs));
      setSecondsLeft(Math.ceil(left / 1000));
      if (reducedMotion) progress.value = Math.min(1, left / totalMs);
    }, 250);
    return () => {
      clearInterval(timer);
      cancelAnimation(progress);
    };
  }, [endsAt, offsetMs, progress, reducedMotion, totalMs]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));
  const hurry = secondsLeft <= HURRY_SECONDS;

  return (
    <View
      style={styles.row}
      accessibilityRole="progressbar"
      accessibilityLabel="Time left to answer"
      accessibilityValue={{
        min: 0,
        max: totalSeconds,
        now: secondsLeft,
        text: `${secondsLeft} seconds`,
      }}
    >
      <View style={styles.track}>
        <Animated.View style={[styles.fill, hurry && styles.fillHurry, fillStyle]} />
      </View>
      <Text
        variant="bodyStrong"
        color={hurry ? colors.content.accent.primary : colors.content.onSaseBlue.secondary}
        style={styles.seconds}
      >
        {secondsLeft}s
      </Text>
    </View>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space['300'],
    },
    track: {
      flex: 1,
      height: space['200'],
      borderRadius: radius.full,
      overflow: 'hidden',
      backgroundColor: colors.surface.saseBlue.overlay,
    },
    fill: {
      height: '100%',
      borderRadius: radius.full,
      backgroundColor: colors.surface.saseBlue.primary,
    },
    fillHurry: {
      backgroundColor: colors.surface.accent.primary,
    },
    seconds: {
      minWidth: space['1000'],
      textAlign: 'right',
    },
  });
