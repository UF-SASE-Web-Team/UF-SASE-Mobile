import React, { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { SaseFlask } from '@/components/ui/SaseFlask';
import { useTheme } from '@/context/ThemeContext';
import {
  SHAPES,
  surfaceColor,
  type SceneLook,
  type ShapeId,
  type ShapePose,
} from '@/components/wrapped/wrappedLayout';

/** Shapes are drawn at this size and scaled, so moves stay on the UI thread. */
const BASE = 100;
const SPRING = { damping: 15, stiffness: 95, mass: 0.9 };
/** Delay between shapes starting to move, so they travel as a group. */
const STAGGER_MS = 45;
const COLOR_MS = 520;

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** A four-point sparkle centered in a 100 × 100 box. */
const STAR = 'M50 0 C54 34 66 46 100 50 C66 54 54 66 50 100 C46 66 34 54 0 50 C34 46 46 34 50 0 Z';
const SPARKLES: { cx: number; cy: number; r: number }[] = [
  { cx: 34, cy: 58, r: 30 },
  { cx: 70, cy: 18, r: 12 },
  { cx: 82, cy: 78, r: 14 },
];
const BUBBLES: { cx: number; cy: number; r: number; w: number }[] = [
  { cx: 48, cy: 46, r: 26, w: 4 },
  { cx: 18, cy: 40, r: 12, w: 3 },
  { cx: 62, cy: 74, r: 15, w: 3.5 },
  { cx: 22, cy: 10, r: 6, w: 2.5 },
  { cx: 86, cy: 52, r: 6, w: 2.5 },
  { cx: 90, cy: 26, r: 4, w: 2 },
];

/** A sparkle path scaled to sit at (cx, cy) with radius r inside the 100 box. */
function sparkleAt(cx: number, cy: number, r: number) {
  const s = (r * 2) / 100;
  return STAR.replace(
    /(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g,
    (_, x, y) => `${(cx - r + Number(x) * s).toFixed(2)} ${(cy - r + Number(y) * s).toFixed(2)}`,
  );
}

interface ShapeProps {
  id: ShapeId;
  pose: ShapePose;
  index: number;
  reducedMotion: boolean;
}

/** One persistent shape: it springs to each scene's pose and drifts while idle. */
function Shape({ id, pose, index, reducedMotion }: ShapeProps) {
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const color = surfaceColor(colors, pose.color);

  const x = useSharedValue(pose.x * width);
  const y = useSharedValue(pose.y * height);
  const scale = useSharedValue((pose.size * width) / BASE);
  const rotate = useSharedValue(pose.rotate);
  const opacity = useSharedValue(pose.opacity);
  const fromColor = useSharedValue(color);
  const toColor = useSharedValue(color);
  const colorProgress = useSharedValue(1);
  const drift = useSharedValue(0);

  useEffect(() => {
    const move = (value: number) =>
      reducedMotion
        ? withTiming(value, { duration: 250 })
        : withDelay(index * STAGGER_MS, withSpring(value, SPRING));
    x.set(move(pose.x * width));
    y.set(move(pose.y * height));
    scale.set(move((pose.size * width) / BASE));
    rotate.set(move(pose.rotate));
    opacity.set(
      withDelay(
        reducedMotion ? 0 : index * STAGGER_MS,
        withTiming(pose.opacity, { duration: 400 }),
      ),
    );
  }, [pose, width, height, index, reducedMotion, x, y, scale, rotate, opacity]);

  useEffect(() => {
    // Start from wherever the color is now so a quick tap never jumps.
    fromColor.set(interpolateColor(colorProgress.get(), [0, 1], [fromColor.get(), toColor.get()]));
    toColor.set(color);
    colorProgress.set(0);
    colorProgress.set(withTiming(1, { duration: COLOR_MS, easing: Easing.inOut(Easing.quad) }));
  }, [color, fromColor, toColor, colorProgress]);

  useEffect(() => {
    if (reducedMotion) {
      drift.set(0);
      return;
    }
    drift.set(
      withRepeat(
        withTiming(1, { duration: 2600 + index * 420, easing: Easing.inOut(Easing.sin) }),
        -1,
        true,
      ),
    );
  }, [reducedMotion, index, drift]);

  const style = useAnimatedStyle(() => {
    const wobble = drift.value - 0.5;
    return {
      opacity: opacity.value,
      transform: [
        { translateX: x.value - BASE / 2 },
        { translateY: y.value - BASE / 2 + wobble * 14 },
        { rotate: `${rotate.value + wobble * 6}deg` },
        { scale: scale.value },
      ],
    };
  });

  const fill = { from: fromColor, to: toColor, progress: colorProgress };

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.shape, style]}
      testID={`wrapped-shape-${id}`}
    >
      <ShapeBody id={id} fill={fill} flaskColor={color} />
    </Animated.View>
  );
}

/** A color fading from `from` to `to`; read on the UI thread by each shape. */
interface FadingColor {
  from: SharedValue<string>;
  to: SharedValue<string>;
  progress: SharedValue<number>;
}

function ShapeBody({
  id,
  fill,
  flaskColor,
}: {
  id: ShapeId;
  fill: FadingColor;
  flaskColor: string;
}) {
  const viewFill = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      fill.progress.value,
      [0, 1],
      [fill.from.value, fill.to.value],
    ),
  }));
  const viewStroke = useAnimatedStyle(() => ({
    borderColor: interpolateColor(fill.progress.value, [0, 1], [fill.from.value, fill.to.value]),
  }));
  const svgFill = useAnimatedProps(() => ({
    fill: interpolateColor(fill.progress.value, [0, 1], [fill.from.value, fill.to.value]),
  }));
  const svgStroke = useAnimatedProps(() => ({
    stroke: interpolateColor(fill.progress.value, [0, 1], [fill.from.value, fill.to.value]),
  }));

  switch (id) {
    case 'orb':
      return <Animated.View style={[styles.orb, viewFill]} />;
    case 'pill':
      return <Animated.View style={[styles.pill, viewFill]} />;
    case 'ring':
      return <Animated.View style={[styles.ring, viewStroke]} />;
    case 'star':
      return (
        <Svg width={BASE} height={BASE} viewBox="0 0 100 100">
          <AnimatedPath d={STAR} animatedProps={svgFill} />
        </Svg>
      );
    case 'sparkles':
      return (
        <Svg width={BASE} height={BASE} viewBox="0 0 100 100">
          {SPARKLES.map((s) => (
            <AnimatedPath
              key={`${s.cx}-${s.cy}`}
              d={sparkleAt(s.cx, s.cy, s.r)}
              animatedProps={svgFill}
            />
          ))}
        </Svg>
      );
    case 'bubbles':
      return (
        <Svg width={BASE} height={BASE} viewBox="0 0 100 100">
          {BUBBLES.map((b) => (
            <AnimatedCircle
              key={`${b.cx}-${b.cy}`}
              cx={b.cx}
              cy={b.cy}
              r={b.r}
              strokeWidth={b.w}
              fill="none"
              animatedProps={svgStroke}
            />
          ))}
        </Svg>
      );
    case 'flask':
      return (
        <View style={styles.flask}>
          <SaseFlask width={(BASE * 626) / 858} height={BASE} fill={flaskColor} />
        </View>
      );
  }
}

interface WrappedBackdropProps {
  look: SceneLook;
  reducedMotion: boolean;
}

/**
 * The scene background and its shapes. The same shapes live through the whole
 * story; each scene only gives them new poses and colors, so moving between
 * scenes feels like one connected piece rather than a slideshow.
 */
export function WrappedBackdrop({ look, reducedMotion }: WrappedBackdropProps) {
  const { colors } = useTheme();
  const background = surfaceColor(colors, look.background);
  const from = useSharedValue(background);
  const to = useSharedValue(background);
  const progress = useSharedValue(1);

  useEffect(() => {
    from.set(interpolateColor(progress.get(), [0, 1], [from.get(), to.get()]));
    to.set(background);
    progress.set(0);
    progress.set(withTiming(1, { duration: COLOR_MS, easing: Easing.inOut(Easing.quad) }));
  }, [background, from, to, progress]);

  const backgroundStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [from.value, to.value]),
  }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, backgroundStyle]} pointerEvents="none">
      {SHAPES.map((id, index) => (
        <Shape
          key={id}
          id={id}
          pose={look.shapes[id]}
          index={index}
          reducedMotion={reducedMotion}
        />
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  shape: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: BASE,
    height: BASE,
  },
  orb: {
    width: BASE,
    height: BASE,
    borderRadius: BASE / 2,
  },
  pill: {
    width: BASE,
    height: BASE * 0.42,
    marginTop: BASE * 0.29,
    borderRadius: BASE / 2,
  },
  ring: {
    width: BASE,
    height: BASE,
    borderRadius: BASE / 2,
    borderWidth: BASE / 7,
  },
  flask: {
    width: BASE,
    height: BASE,
    alignItems: 'center',
  },
});
