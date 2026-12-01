import React, { useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  ZoomIn,
} from 'react-native-reanimated';
import { SaseFlask } from '@/components/ui/SaseFlask';
import { Text } from '@/components/ui/Text';
import { CountUp } from '@/components/wrapped/CountUp';
import {
  inkColor,
  inkOn,
  STORY_ACTIONS_SPACE,
  STORY_TOP_SPACE,
  surfaceColor,
  type WrappedColor,
  type WrappedInk,
} from '@/components/wrapped/wrappedLayout';
import { SHARE_CARD_ASPECT, WrappedShareCard } from '@/components/wrapped/WrappedShareCard';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { PlaySound, WrappedSound } from '@/hooks/useWrappedSounds';
import {
  formatWrappedDate,
  PERSONAS,
  seasonWord,
  TOP_TYPE_HEADLINES,
  topPercent,
  TYPE_LABELS,
  type WrappedSceneKind,
} from '@/lib/wrapped';
import { borderWidth, type Colors, radius, space } from '@/theme';
import { fonts, textStyles } from '@/theme/typography';
import type { WrappedSummary } from '@/types/wrapped';

export interface WrappedSceneProps {
  kind: WrappedSceneKind;
  summary: WrappedSummary;
  firstName: string;
  ink: WrappedInk;
  reducedMotion: boolean;
  play: PlaySound;
  /** The summary's share card, captured when the member taps Share. */
  shareCardRef?: React.Ref<View>;
}

type SceneBodyProps = Omit<WrappedSceneProps, 'kind'>;

/** Content enters bottom-up in a stagger; the same motion on every scene ties them together. */
function enter(delay: number, reducedMotion: boolean) {
  return reducedMotion
    ? FadeIn.delay(delay / 2).duration(200)
    : FadeInDown.delay(delay).springify().damping(16).stiffness(150);
}

function pop(delay: number, reducedMotion: boolean) {
  return reducedMotion
    ? FadeIn.delay(delay / 2).duration(200)
    : ZoomIn.delay(delay).springify().damping(12).stiffness(170);
}

/** Plays a sound once, timed to land with an element's entrance. */
function useSoundAt(play: PlaySound, sound: WrappedSound, delayMs: number, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const timer = setTimeout(() => play(sound), delayMs);
    return () => clearTimeout(timer);
  }, [play, sound, delayMs, enabled]);
}

/** Type sizes scale with the screen so the big moments stay big on every phone. */
function useSizes() {
  const { width } = useWindowDimensions();
  return useMemo(
    () =>
      StyleSheet.create({
        hero: {
          fontFamily: fonts.display.bold,
          fontSize: width * 0.56,
          // Room above the digits: a tighter line box clips their tops on iOS.
          lineHeight: width * 0.68,
          includeFontPadding: false,
        },
        // Oswald's capitals rise above a line box much under 1.2× and get clipped on iOS.
        headline: {
          fontFamily: fonts.display.bold,
          fontSize: width * 0.15,
          lineHeight: width * 0.18,
          textTransform: 'uppercase',
        },
        headlineSm: {
          fontFamily: fonts.display.bold,
          fontSize: width * 0.125,
          lineHeight: width * 0.15,
          textTransform: 'uppercase',
        },
        sticker: {
          fontFamily: fonts.display.bold,
          fontSize: width * 0.095,
          lineHeight: width * 0.115,
          textTransform: 'uppercase',
        },
        tileNumber: {
          fontFamily: fonts.display.bold,
          fontSize: width * 0.09,
          lineHeight: width * 0.108,
        },
        heroSm: {
          fontFamily: fonts.display.bold,
          fontSize: width * 0.4,
          lineHeight: width * 0.49,
          includeFontPadding: false,
        },
        photo: {
          width: width * 0.68,
          height: width * 0.5,
        },
      }),
    [width],
  );
}

export function WrappedScene({ kind, ...props }: WrappedSceneProps) {
  switch (kind) {
    case 'intro':
      return <IntroScene {...props} />;
    case 'empty':
      return <EmptyScene {...props} />;
    case 'events':
      return <EventsScene {...props} />;
    case 'topType':
      return <TopTypeScene {...props} />;
    case 'programs':
      return <ProgramsScene {...props} />;
    case 'firstEvent':
      return <FirstEventScene {...props} />;
    case 'points':
      return <PointsScene {...props} />;
    case 'persona':
      return <PersonaScene {...props} />;
    case 'summary':
      return <SummaryScene {...props} />;
  }
}

function IntroScene({ summary, ink, reducedMotion, play }: SceneBodyProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const sizes = useSizes();
  const color = inkColor(colors, ink);
  useSoundAt(play, 'sparkle', 450);

  return (
    <View style={[styles.scene, styles.middle]}>
      <Animated.View entering={enter(150, reducedMotion)}>
        <Text style={sizes.headline} color={color} accessibilityRole="header">
          Your {summary.termName ?? 'semester'}, wrapped.
        </Text>
      </Animated.View>
      <Animated.View entering={enter(380, reducedMotion)}>
        <Text variant="body" color={color}>
          Every GBM, social and late-night workshop you showed up to. Let’s look back.
        </Text>
      </Animated.View>
      <Animated.View entering={FadeIn.delay(1100)} style={styles.hint}>
        <Text variant="bodySmStrong" color={color}>
          Tap to begin →
        </Text>
      </Animated.View>
    </View>
  );
}

function EmptyScene({ summary, ink, reducedMotion }: SceneBodyProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const sizes = useSizes();
  const color = inkColor(colors, ink);

  return (
    <View style={[styles.scene, styles.middle]}>
      <Animated.View entering={enter(150, reducedMotion)}>
        <Text style={sizes.headline} color={color} accessibilityRole="header">
          Your {seasonWord(summary.termName)} story starts at the next event.
        </Text>
      </Animated.View>
      <Animated.View entering={enter(380, reducedMotion)}>
        <Text variant="body" color={color}>
          Check in at a SASE event and this fills up with your semester.
        </Text>
      </Animated.View>
    </View>
  );
}

function EventsScene({ summary, ink, reducedMotion, play }: SceneBodyProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const sizes = useSizes();
  const color = inkColor(colors, ink);
  const season = seasonWord(summary.termName);
  const n = summary.eventsAttended;

  return (
    <View style={styles.scene}>
      <Animated.View entering={enter(120, reducedMotion)}>
        <CountUp
          value={n}
          delayMs={350}
          instant={reducedMotion}
          onTick={() => play('tick')}
          onDone={() => play('pop')}
          style={sizes.hero}
          color={inkColor(colors, 'navy')}
          testID="wrapped-events-count"
        />
      </Animated.View>
      <Animated.View entering={enter(260, reducedMotion)}>
        <Text style={sizes.headline} color={color} accessibilityRole="header">
          {n === 1 ? 'event' : 'events'} this {season}
        </Text>
      </Animated.View>
      {summary.eventsHeld > 0 && (
        <Animated.View entering={enter(1500, reducedMotion)} style={styles.stack}>
          <Text variant="title" style={styles.lead} color={color}>
            That’s {Math.min(n, summary.eventsHeld)} of the {summary.eventsHeld} events SASE held so
            far.
          </Text>
          <View style={[styles.chip, { backgroundColor: surfaceColor(colors, 'navy') }]}>
            <Text variant="bodySmStrong" color={inkColor(colors, 'white')}>
              {Math.min(n, summary.eventsHeld)} of {summary.eventsHeld} events
            </Text>
          </View>
        </Animated.View>
      )}
    </View>
  );
}

/** A bar that grows from the left; the bars of one ranking grow one after another. */
function GrowBar({
  fraction,
  delay,
  fill,
  track,
  thick,
  reducedMotion,
}: {
  fraction: number;
  delay: number;
  fill: string;
  track: string;
  thick: boolean;
  reducedMotion: boolean;
}) {
  const styles = useThemedStyles(createStyles);
  const grow = useSharedValue(reducedMotion ? fraction : 0);

  useEffect(() => {
    grow.set(
      reducedMotion
        ? fraction
        : withDelay(delay, withSpring(fraction, { damping: 16, stiffness: 120 })),
    );
  }, [fraction, delay, reducedMotion, grow]);

  const style = useAnimatedStyle(() => ({ transform: [{ scaleX: Math.max(grow.value, 0.02) }] }));

  return (
    <View style={[styles.barTrack, thick && styles.barThick, { backgroundColor: track }]}>
      <Animated.View style={[styles.barFill, { backgroundColor: fill }, style]} />
    </View>
  );
}

function TopTypeScene({ summary, ink, reducedMotion, play }: SceneBodyProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const sizes = useSizes();
  const color = inkColor(colors, ink);
  const rows = summary.typeCounts.slice(0, 4);
  const max = Math.max(1, ...rows.map((row) => row.count));
  useSoundAt(play, 'pop', 900);

  if (!summary.topType) return null;

  return (
    <View style={styles.scene}>
      <Animated.View entering={enter(120, reducedMotion)}>
        <Text style={sizes.headline} color={color} accessibilityRole="header">
          {TOP_TYPE_HEADLINES[summary.topType]}
        </Text>
      </Animated.View>
      <View style={styles.ranking}>
        {rows.map((row, i) => (
          <Animated.View
            key={row.type}
            entering={enter(500 + i * 140, reducedMotion)}
            style={styles.rankRow}
          >
            <View style={styles.rankLabel}>
              <Text style={i === 0 ? sizes.tileNumber : styles.rankNumber} color={color}>
                {i + 1}
              </Text>
              <Text variant={i === 0 ? 'title' : 'bodyStrong'} color={color} style={styles.grow}>
                {TYPE_LABELS[row.type]}
              </Text>
              <Text variant="bodySmStrong" color={color}>
                {row.count} {row.count === 1 ? 'event' : 'events'}
              </Text>
            </View>
            <GrowBar
              fraction={row.count / max}
              delay={700 + i * 140}
              fill={i === 0 ? surfaceColor(colors, 'white') : surfaceColor(colors, 'navy')}
              track={colors.surface.media.scrim}
              thick={i === 0}
              reducedMotion={reducedMotion}
            />
          </Animated.View>
        ))}
      </View>
    </View>
  );
}

const STICKER_COLORS: WrappedColor[] = ['orange', 'green', 'pink', 'blue'];
const STICKER_TILT = [-6, 5, -3, 4];

function Sticker({
  label,
  index,
  reducedMotion,
}: {
  label: string;
  index: number;
  reducedMotion: boolean;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const sizes = useSizes();
  const bg = STICKER_COLORS[index % STICKER_COLORS.length];

  return (
    // The tilt sits on an outer view: the entrance animation owns the inner transform.
    <View
      style={{
        transform: [{ rotate: `${STICKER_TILT[index % STICKER_TILT.length]}deg` }],
        alignSelf: index % 2 === 0 ? 'flex-start' : 'flex-end',
      }}
    >
      <Animated.View
        entering={pop(500 + index * 240, reducedMotion)}
        style={[styles.sticker, { backgroundColor: surfaceColor(colors, bg) }]}
      >
        <Text style={sizes.sticker} color={inkColor(colors, inkOn(bg))}>
          {label}
        </Text>
      </Animated.View>
    </View>
  );
}

function ProgramsScene({ summary, ink, reducedMotion, play }: SceneBodyProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const sizes = useSizes();
  const color = inkColor(colors, ink);
  const programs = summary.programs.slice(0, 4);
  const n = summary.programs.length;

  const stickerCount = programs.length;
  useEffect(() => {
    const timers = Array.from({ length: stickerCount }, (_, i) =>
      setTimeout(() => play('pop'), 560 + i * 240),
    );
    return () => timers.forEach(clearTimeout);
  }, [stickerCount, play]);

  return (
    <View style={styles.scene}>
      <Animated.View entering={enter(120, reducedMotion)}>
        <Text style={sizes.headlineSm} color={color} accessibilityRole="header">
          You were part of {n} {n === 1 ? 'program' : 'programs'} this{' '}
          {seasonWord(summary.termName)}.
        </Text>
      </Animated.View>
      <View style={styles.stickers}>
        {programs.map((name, i) => (
          <Sticker key={name} label={name} index={i} reducedMotion={reducedMotion} />
        ))}
      </View>
      <Animated.View entering={enter(700 + programs.length * 240, reducedMotion)}>
        <Text variant="title" style={styles.lead} color={color}>
          {n > 1 ? 'One program wasn’t enough for you.' : 'Glad to have you on the team.'}
        </Text>
      </Animated.View>
    </View>
  );
}

function FirstEventScene({ summary, ink, reducedMotion, play }: SceneBodyProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const sizes = useSizes();
  const color = inkColor(colors, ink);
  const more = summary.eventsAttended - 1;
  useSoundAt(play, 'pop', 620);

  if (!summary.firstEventAt || !summary.firstEventTitle) return null;

  return (
    <View style={styles.scene}>
      <Animated.View entering={enter(120, reducedMotion)}>
        <Text style={sizes.headlineSm} color={inkColor(colors, 'white')} accessibilityRole="header">
          It all started {formatWrappedDate(summary.firstEventAt)}.
        </Text>
      </Animated.View>
      <View style={styles.tilt}>
        <Animated.View entering={pop(450, reducedMotion)} style={styles.polaroid}>
          {summary.firstEventPhotoUrl ? (
            <Image
              source={{ uri: summary.firstEventPhotoUrl }}
              style={[sizes.photo, styles.photo]}
              contentFit="cover"
              cachePolicy="memory-disk"
              accessibilityLabel={`Photo from ${summary.firstEventTitle}`}
            />
          ) : (
            <View style={[sizes.photo, styles.photo, styles.photoEmpty]}>
              <SaseFlask
                width={space['1200']}
                height={space['1200'] * 1.37}
                fill={surfaceColor(colors, 'blue')}
              />
            </View>
          )}
          <Text variant="title" color={inkColor(colors, 'navy')} numberOfLines={2}>
            {summary.firstEventTitle}
          </Text>
        </Animated.View>
      </View>
      <Animated.View entering={enter(900, reducedMotion)}>
        <Text variant="title" style={styles.lead} color={color}>
          Your first check-in of the {seasonWord(summary.termName)}.
          {more > 0 ? ` ${more} more followed.` : ''}
        </Text>
      </Animated.View>
    </View>
  );
}

const STAT_STICKERS: { color: WrappedColor; tilt: number }[] = [
  { color: 'navy', tilt: -5 },
  { color: 'pink', tilt: 4 },
];

/** A stat as a tilted sticker, slapped on after the count lands. */
function StatSticker({
  value,
  caption,
  index,
  reducedMotion,
}: {
  value: string;
  caption: string;
  index: number;
  reducedMotion: boolean;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const sizes = useSizes();
  const { color, tilt } = STAT_STICKERS[index % STAT_STICKERS.length];
  const ink = inkColor(colors, inkOn(color));

  return (
    // The tilt sits on an outer view: the entrance animation owns the inner transform.
    <View
      style={[
        styles.statStickerTilt,
        { transform: [{ rotate: `${tilt}deg` }] },
        index % 2 === 1 && styles.statStickerOffset,
      ]}
    >
      <Animated.View
        entering={pop(1700 + index * 220, reducedMotion)}
        style={[styles.statSticker, { backgroundColor: surfaceColor(colors, color) }]}
      >
        <Text style={sizes.tileNumber} color={ink} numberOfLines={1} adjustsFontSizeToFit>
          {value}
        </Text>
        <Text variant="bodySmStrong" color={ink}>
          {caption}
        </Text>
      </Animated.View>
    </View>
  );
}

function PointsScene({ summary, ink, reducedMotion, play }: SceneBodyProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const sizes = useSizes();
  const color = inkColor(colors, ink);
  const percent = topPercent(summary.attendanceRank, summary.attendees);

  const stickers: [string, string][] = [];
  if (summary.attendanceRank !== null) {
    stickers.push([`#${summary.attendanceRank}`, `of ${summary.attendees} members`]);
  }
  if (percent !== null) stickers.push([`Top ${percent}%`, 'of everyone who checked in']);

  const stickerCount = stickers.length;
  useEffect(() => {
    const timers = Array.from({ length: stickerCount }, (_, i) =>
      setTimeout(() => play('pop'), 1760 + i * 220),
    );
    return () => timers.forEach(clearTimeout);
  }, [stickerCount, play]);

  return (
    <View style={styles.scene}>
      <Animated.View entering={enter(100, reducedMotion)}>
        <Text style={sizes.headline} color={color} accessibilityRole="header">
          You attended
        </Text>
      </Animated.View>
      <Animated.View entering={enter(240, reducedMotion)}>
        <CountUp
          value={summary.points}
          delayMs={450}
          instant={reducedMotion}
          onTick={() => play('tick')}
          onDone={() => play('pop')}
          style={sizes.heroSm}
          color={color}
          testID="wrapped-points-count"
        />
      </Animated.View>
      <Animated.View entering={enter(380, reducedMotion)}>
        <Text style={sizes.headlineSm} color={color}>
          points worth of events
        </Text>
      </Animated.View>
      {stickerCount > 0 && (
        <View style={styles.statStickers}>
          {stickers.map(([value, caption], i) => (
            <StatSticker
              key={value}
              value={value}
              caption={caption}
              index={i}
              reducedMotion={reducedMotion}
            />
          ))}
        </View>
      )}
    </View>
  );
}

function PersonaScene({ summary, ink, reducedMotion, play }: SceneBodyProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const sizes = useSizes();
  useSoundAt(play, 'sparkle', 500);

  if (!summary.topType) return null;
  const persona = PERSONAS[summary.topType];

  // The badge is the backdrop's orb and star, which settle at the top of this scene.
  return (
    <View style={[styles.scene, styles.lower]}>
      <Animated.View entering={enter(500, reducedMotion)}>
        <Text style={sizes.headline} color={inkColor(colors, 'white')} accessibilityRole="header">
          {persona.name}
        </Text>
      </Animated.View>
      <Animated.View entering={enter(750, reducedMotion)}>
        <Text variant="title" style={styles.lead} color={inkColor(colors, ink)}>
          {persona.blurb}
        </Text>
      </Animated.View>
    </View>
  );
}

function SummaryScene({ summary, play, shareCardRef }: SceneBodyProps) {
  const styles = useThemedStyles(createStyles);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  useSoundAt(play, 'chime', 350);

  // As big as fits between the story header and the Share / Done buttons.
  const room = height - insets.top - STORY_TOP_SPACE - insets.bottom - STORY_ACTIONS_SPACE;
  const cardWidth = Math.min(width - space['600'] * 2, room / SHARE_CARD_ASPECT);

  return (
    <View style={styles.summary}>
      <WrappedShareCard summary={summary} width={cardWidth} captureRef={shareCardRef} />
    </View>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    scene: {
      flex: 1,
      paddingHorizontal: space['600'],
      gap: space['300'],
    },
    middle: {
      justifyContent: 'center',
      paddingBottom: space['1200'] * 2,
    },
    lower: {
      justifyContent: 'flex-end',
      paddingBottom: space['1200'] * 3,
    },
    hint: {
      position: 'absolute',
      left: space['600'],
      bottom: space['1200'],
    },
    stack: {
      marginTop: space['600'],
      gap: space['400'],
      alignItems: 'flex-start',
    },
    lead: {
      fontFamily: fonts.sans.semibold,
    },
    chip: {
      paddingHorizontal: space['400'],
      paddingVertical: space['200'],
      borderRadius: radius.full,
    },
    grow: {
      flex: 1,
    },
    ranking: {
      marginTop: space['800'],
      gap: space['400'],
    },
    rankRow: {
      gap: space['150'],
    },
    rankLabel: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: space['300'],
    },
    rankNumber: {
      ...textStyles.title,
      fontFamily: fonts.display.bold,
    },
    barTrack: {
      height: space['250'],
      borderRadius: radius.full,
      overflow: 'hidden',
    },
    barThick: {
      height: space['300'],
    },
    barFill: {
      flex: 1,
      borderRadius: radius.full,
      transformOrigin: 'left center',
    },
    statStickers: {
      marginTop: space['400'],
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: space['300'],
    },
    statStickerTilt: {
      flex: 1,
    },
    statStickerOffset: {
      marginTop: space['300'],
    },
    statSticker: {
      paddingHorizontal: space['500'],
      paddingVertical: space['300'],
      gap: space['050'],
      borderRadius: radius.lg,
      borderWidth: borderWidth.lg,
      borderColor: colors.border.saseBlue.primary,
    },
    summary: {
      flex: 1,
      alignItems: 'center',
    },
    stickers: {
      marginVertical: space['800'],
      gap: space['400'],
    },
    sticker: {
      paddingHorizontal: space['600'],
      paddingVertical: space['250'],
      borderRadius: radius.full,
      borderWidth: borderWidth.lg,
      borderColor: colors.border.saseBlue.primary,
    },
    tilt: {
      alignSelf: 'center',
      marginVertical: space['800'],
      transform: [{ rotate: '-4deg' }],
    },
    polaroid: {
      padding: space['300'],
      paddingBottom: space['400'],
      gap: space['300'],
      borderRadius: radius.md,
      backgroundColor: colors.surface.media.light,
    },
    photo: {
      borderRadius: radius.sm,
    },
    photoEmpty: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface.saseBlue.secondary,
    },
  });
