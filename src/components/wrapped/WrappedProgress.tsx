import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { space } from '@/theme';

interface WrappedProgressProps {
  count: number;
  index: number;
  /** How far through the current scene, 0 to 1. */
  progress: SharedValue<number>;
  color: string;
}

function Segment({
  state,
  progress,
  color,
}: {
  state: 'done' | 'current' | 'todo';
  progress: SharedValue<number>;
  color: string;
}) {
  const fill = useAnimatedStyle(() => ({
    transform: [{ scaleX: state === 'done' ? 1 : state === 'current' ? progress.value : 0 }],
  }));

  return (
    <View style={styles.segment}>
      <View style={[StyleSheet.absoluteFill, styles.track, { backgroundColor: color }]} />
      <Animated.View style={[styles.fill, { backgroundColor: color }, fill]} />
    </View>
  );
}

/** Story-style progress: one bar per scene, the current one filling as it plays. */
export function WrappedProgress({ count, index, progress, color }: WrappedProgressProps) {
  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Wrapped progress"
      accessibilityValue={{
        min: 1,
        max: count,
        now: index + 1,
        text: `Scene ${index + 1} of ${count}`,
      }}
    >
      {Array.from({ length: count }, (_, i) => (
        <Segment
          key={i}
          state={i < index ? 'done' : i === index ? 'current' : 'todo'}
          progress={progress}
          color={color}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: space['100'],
  },
  segment: {
    flex: 1,
    height: space['050'] * 1.5,
    borderRadius: space['050'],
    overflow: 'hidden',
  },
  // The track is the scene's ink at low strength; the fill is the same ink.
  track: {
    opacity: 0.3,
  },
  fill: {
    flex: 1,
    transformOrigin: 'left center',
  },
});
