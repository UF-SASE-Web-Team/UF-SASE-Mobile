import React from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { useTheme } from '@/context/ThemeContext';
import { iconSize, radius, space } from '@/theme';

type Accent = 'primary' | 'secondary' | 'tertiary' | 'quaternary';
type Shape = 'triangle' | 'diamond' | 'circle' | 'square';

/**
 * Each answer has its own colour, shape and letter, so colour is never the
 * only way to tell them apart (and they match the projector).
 */
export const QUIZ_ANSWER_LOOKS: { letter: string; shape: Shape; accent: Accent }[] = [
  { letter: 'A', shape: 'triangle', accent: 'primary' },
  { letter: 'B', shape: 'diamond', accent: 'secondary' },
  { letter: 'C', shape: 'circle', accent: 'tertiary' },
  { letter: 'D', shape: 'square', accent: 'quaternary' },
];

const SHAPE_ICONS: Record<Shape, keyof typeof Ionicons.glyphMap> = {
  triangle: 'triangle',
  // A square turned on its corner; the icon set's own diamond is a gemstone.
  diamond: 'square',
  circle: 'ellipse',
  square: 'square',
};

interface QuizShapeProps {
  shape: Shape;
  size: number;
  color: string;
  style?: StyleProp<TextStyle>;
}

/** One of the four answer shapes. */
export function QuizShape({ shape, size, color, style }: QuizShapeProps) {
  return (
    <Ionicons
      name={SHAPE_ICONS[shape]}
      size={size}
      color={color}
      style={[shape === 'diamond' && styles.diamond, style]}
    />
  );
}

interface QuizAnswerGridProps {
  /** Read out with the answers; the phone itself only shows the shapes. */
  prompt: string;
  options: string[];
  disabled?: boolean;
  onSelect?: (index: number) => void;
}

/**
 * The answer buttons. The question and answer text are on the projector, so
 * each button is just its colour and shape; screen readers still get the text.
 */
export function QuizAnswerGrid({
  prompt,
  options,
  disabled = false,
  onSelect,
}: QuizAnswerGridProps) {
  const { colors } = useTheme();
  const rows: number[][] = [];
  options.forEach((_, index) => {
    if (index % 2 === 0) rows.push([index]);
    else rows[rows.length - 1].push(index);
  });

  return (
    <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel={prompt}>
      {rows.map((row) => (
        <View key={row[0]} style={styles.row}>
          {row.map((index) => {
            const look = QUIZ_ANSWER_LOOKS[index];
            return (
              <Animated.View
                key={look.letter}
                entering={ZoomIn.delay(index * 70).duration(260)}
                style={styles.cell}
              >
                <Pressable
                  accessibilityRole="radio"
                  accessibilityLabel={`Answer ${look.letter}: ${options[index]}`}
                  accessibilityState={{ disabled }}
                  disabled={disabled}
                  onPress={() => onSelect?.(index)}
                  testID={`quiz-answer-${index}`}
                  style={({ pressed }) => [
                    styles.tile,
                    {
                      backgroundColor: colors.surface.accent[look.accent],
                      borderBottomColor: colors.border.accent[look.accent],
                    },
                    pressed && styles.tilePressed,
                  ]}
                >
                  <QuizShape
                    shape={look.shape}
                    size={iconSize.xl}
                    color={colors.content.onMedia.primary}
                  />
                </Pressable>
              </Animated.View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flex: 1,
    gap: space['250'],
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    gap: space['250'],
  },
  cell: {
    flex: 1,
  },
  tile: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderBottomWidth: space['150'],
  },
  // The tile sinks onto its darker edge while held.
  tilePressed: {
    marginTop: space['150'],
    borderBottomWidth: 0,
  },
  diamond: {
    transform: [{ rotate: '45deg' }, { scale: 0.8 }],
  },
});
