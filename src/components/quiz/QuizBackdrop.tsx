import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from '@/context/ThemeContext';

/**
 * Faint outlines of the four answer shapes behind the quiz screens (the same
 * backdrop as the projector's lobby). Drawn in a 390 × 844 box and stretched
 * to cover the screen.
 */
export function QuizBackdrop() {
  const { colors } = useTheme();
  const stroke = colors.content.onSaseBlue.secondary;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" testID="quiz-backdrop">
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 390 844"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        stroke={stroke}
        strokeOpacity={0.1}
        strokeWidth={7}
        strokeLinejoin="round"
      >
        <Path d="M318 96l66 114H252z" />
        <Rect x={-34} y={150} width={104} height={104} rx={10} rotation={-14} origin="18, 202" />
        <Path d="M96 404l52 52-52 52-52-52z" />
        <Circle cx={352} cy={470} r={58} />
        <Rect x={250} y={690} width={120} height={120} rx={12} rotation={12} origin="310, 750" />
        <Path d="M60 660l58 100H2z" />
      </Svg>
    </View>
  );
}
