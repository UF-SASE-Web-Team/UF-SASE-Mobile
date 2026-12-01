import React, { useEffect, useState } from 'react';
import { type StyleProp, type TextStyle } from 'react-native';
import { Text } from '@/components/ui/Text';

interface CountUpProps {
  value: number;
  /** When to start counting, after the number has slid in. */
  delayMs?: number;
  durationMs?: number;
  /** Called as the number climbs, at most every ~90 ms. */
  onTick?: () => void;
  /** Called once the final number is shown. */
  onDone?: () => void;
  /** Show the final number straight away. */
  instant?: boolean;
  color?: string;
  style?: StyleProp<TextStyle>;
  testID?: string;
}

const TICK_EVERY_MS = 90;

/** A number that counts up from zero, easing out as it lands. */
export function CountUp({
  value,
  delayMs = 0,
  durationMs = 1100,
  onTick,
  onDone,
  instant = false,
  color,
  style,
  testID,
}: CountUpProps) {
  const [shown, setShown] = useState(0);
  const skip = instant || value <= 0;

  useEffect(() => {
    if (skip) {
      onDone?.();
      return;
    }
    let frame = 0;
    let start = 0;
    let lastTick = 0;
    let last = -1;
    const step = (now: number) => {
      if (!start) start = now;
      const t = Math.min(1, (now - start) / durationMs);
      const next = Math.round(value * (1 - Math.pow(1 - t, 3)));
      if (next !== last) {
        last = next;
        setShown(next);
        if (now - lastTick >= TICK_EVERY_MS && t < 1) {
          lastTick = now;
          onTick?.();
        }
      }
      if (t < 1) frame = requestAnimationFrame(step);
      else onDone?.();
    };
    const timer = setTimeout(() => {
      frame = requestAnimationFrame(step);
    }, delayMs);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
    // Callbacks are fire-and-forget; restarting the count when they change would replay it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, delayMs, durationMs, skip]);

  return (
    <Text color={color} style={style} testID={testID} accessibilityLabel={String(value)}>
      {skip ? value : shown}
    </Text>
  );
}
