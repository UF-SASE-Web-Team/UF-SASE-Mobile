import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Circle, Path } from 'react-native-svg';
import { Text } from '@/components/ui/Text';
import { inkColor } from '@/components/wrapped/wrappedLayout';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { useWrappedSeason } from '@/hooks/useWrappedSeason';
import { fonts } from '@/theme/typography';
import { type Colors, iconSize, radius, space } from '@/theme';

const STAR = 'M50 0 C54 34 66 46 100 50 C66 54 54 66 50 100 C46 66 34 54 0 50 C34 46 46 34 50 0 Z';
const ART = space['1200'] + space['400'];

interface WrappedEntryCardProps {
  testID?: string;
}

/**
 * The way into SASE Wrapped: a small, loud card in the story's own colors.
 * Shown only during the Wrapped season.
 */
export function WrappedEntryCard({ testID = 'wrapped-entry' }: WrappedEntryCardProps) {
  const season = useWrappedSeason();
  if (!season) return null;
  return <EntryCard term={season.termName} testID={testID} />;
}

function EntryCard({ term, testID }: { term: string; testID: string }) {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const white = inkColor(colors, 'white');

  return (
    <Pressable
      onPress={() => router.push('/wrapped')}
      accessibilityRole="button"
      accessibilityLabel={`Open your ${term} Wrapped`}
      testID={testID}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.text}>
        <Text style={styles.title} color={white}>
          {term} Wrapped
        </Text>
        <Text variant="bodySmStrong" color={white}>
          Your semester at SASE, in one story.
        </Text>
      </View>
      {/* The story's shapes around a play button, kept inside the card. */}
      <View style={styles.art}>
        <Svg width={ART} height={ART} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
          <Circle cx={50} cy={52} r={34} fill={colors.surface.saseBlue.primary} />
          <Circle
            cx={24}
            cy={74}
            r={16}
            fill="none"
            stroke={colors.surface.accent.quaternary}
            strokeWidth={7}
          />
          <Path
            d={STAR}
            fill={colors.surface.accent.tertiary}
            transform="translate(66 4) scale(0.3)"
          />
        </Svg>
        <Ionicons name="play" size={iconSize.md} color={white} style={styles.play} />
      </View>
    </Pressable>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space['300'],
      padding: space['500'],
      borderRadius: radius.lg,
      overflow: 'hidden',
      backgroundColor: colors.surface.saseBlue.secondary,
    },
    art: {
      width: ART,
      height: ART,
      alignItems: 'center',
      justifyContent: 'center',
    },
    // Optically centered: a play triangle looks left-heavy when centered exactly.
    play: {
      marginLeft: space['050'],
    },
    text: {
      flex: 1,
      gap: space['100'],
    },
    title: {
      fontFamily: fonts.display.bold,
      fontSize: space['800'] - space['100'],
      lineHeight: space['800'] + space['050'],
      textTransform: 'uppercase',
    },
    pressed: {
      opacity: 0.85,
    },
  });
