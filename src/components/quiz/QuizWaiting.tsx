import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, {
  Easing,
  ZoomIn,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { QUIZ_ANSWER_LOOKS, QuizShape } from '@/components/quiz/QuizAnswerGrid';
import { Text } from '@/components/ui/Text';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { type Colors, iconSize, radius, space } from '@/theme';

const RING_SIZE = iconSize.xl * 2;
const RING_WIDTH = space['100'];
const DISC_SIZE = RING_SIZE - space['300'] * 2;

interface QuizWaitingProps {
  /** The answer the player picked, or null if they ran out of time. */
  selectedOption: number | null;
  title: string;
  /** What a screen reader hears instead of the bare title. */
  accessibilityLabel?: string;
}

/** Shown between answering and the reveal: the player's pick inside a spinner. */
export function QuizWaiting({ selectedOption, title, accessibilityLabel }: QuizWaitingProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
  const turn = useSharedValue(0);
  const look = selectedOption === null ? null : QUIZ_ANSWER_LOOKS[selectedOption];

  useEffect(() => {
    if (reducedMotion) return;
    turn.value = withRepeat(withTiming(1, { duration: 1000, easing: Easing.linear }), -1);
    return () => cancelAnimation(turn);
  }, [reducedMotion, turn]);

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${turn.value * 360}deg` }],
  }));

  return (
    <View
      style={styles.container}
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={accessibilityLabel ?? title}
      testID="quiz-waiting"
    >
      <View style={styles.spinner}>
        <Animated.View style={[styles.ring, ringStyle]} />
        <Animated.View
          entering={ZoomIn.duration(260)}
          style={[styles.disc, look && { backgroundColor: colors.surface.accent[look.accent] }]}
        >
          {look ? (
            <QuizShape
              shape={look.shape}
              size={iconSize.lg}
              color={colors.content.onMedia.primary}
            />
          ) : (
            <Ionicons
              name="hourglass"
              size={iconSize.lg}
              color={colors.content.onSaseBlue.secondary}
            />
          )}
        </Animated.View>
      </View>
      <View style={styles.text}>
        <Text variant="title" color={colors.content.onSaseBlue.secondary} style={styles.centered}>
          {title}
        </Text>
        <Text variant="bodySm" color={colors.content.onSaseBlue.secondary} style={styles.centered}>
          Waiting for the reveal…
        </Text>
      </View>
    </View>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: space['600'],
    },
    spinner: {
      width: RING_SIZE,
      height: RING_SIZE,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ring: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      borderRadius: radius.full,
      borderWidth: RING_WIDTH,
      borderColor: colors.surface.saseBlue.overlay,
      borderTopColor: colors.surface.saseBlue.primary,
    },
    disc: {
      width: DISC_SIZE,
      height: DISC_SIZE,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.full,
      backgroundColor: colors.surface.saseBlue.overlay,
    },
    text: {
      gap: space['100'],
    },
    centered: {
      textAlign: 'center',
    },
  });
