import React, { useEffect, useState } from 'react';
import { type StyleProp, type TextStyle } from 'react-native';
import { Text } from '@/components/ui/Text';

interface CountUpProps {
  value: number;
  /** When to start counting, after the number has slid in. */
  delayMs?: number;
  durationMs?: number;
  /** Show the final number straight away. */
  instant?: boolean;
  color?: string;
  style?: StyleProp<TextStyle>;
  testID?: string;
}

/** A number that counts up from zero, easing out as it lands. */
export function CountUp({
  value,
  delayMs = 0,
  durationMs = 1100,
  instant = false,
  color,
  style,
  testID,
}: CountUpProps) {
  const [shown, setShown] = useState(0);
  const skip = instant || value <= 0;

  useEffect(() => {
    if (skip) return;
    let frame = 0;
    let start = 0;
    let last = -1;
    const step = (now: number) => {
      if (!start) start = now;
      const t = Math.min(1, (now - start) / durationMs);
      const next = Math.round(value * (1 - Math.pow(1 - t, 3)));
      if (next !== last) {
        last = next;
        setShown(next);
      }
      if (t < 1) frame = requestAnimationFrame(step);
    };
    const timer = setTimeout(() => {
      frame = requestAnimationFrame(step);
    }, delayMs);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [value, delayMs, durationMs, skip]);

  return (
    <Text color={color} style={style} testID={testID} accessibilityLabel={String(value)}>
      {skip ? value : shown}
    </Text>
  );
}
