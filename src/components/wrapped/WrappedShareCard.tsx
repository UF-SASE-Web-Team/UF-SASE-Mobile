import React from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';
import { Image } from 'expo-image';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SaseFlask } from '@/components/ui/SaseFlask';
import { SaseLogo } from '@/components/ui/SaseLogo';
import { Text } from '@/components/ui/Text';
import {
  inkColor,
  inkOn,
  surfaceColor,
  type WrappedColor,
} from '@/components/wrapped/wrappedLayout';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { GRAPHICS } from '@/lib/assets';
import { profileAvatars } from '@/lib/profileAvatars';
import { PERSONAS, topPercent, wrappedShareTitle } from '@/lib/wrapped';
import { borderWidth, type Colors, radius, space } from '@/theme';
import { fonts } from '@/theme/typography';
import type { WrappedSummary } from '@/types/wrapped';

/** Instagram story shape. The card is captured at 1080 × 1920. */
export const SHARE_CARD_ASPECT = 16 / 9;

interface WrappedShareCardProps {
  summary: WrappedSummary;
  /** Card width in points; every size inside scales with it, so the picture matches the screen. */
  width: number;
  /** The view that gets captured as the shared picture. */
  captureRef?: React.Ref<ViewInstance>;
}

const TILE_COLORS: WrappedColor[] = ['orange', 'yellow', 'green'];
const LABEL_COLORS: WrappedColor[] = ['orange', 'green', 'pink', 'yellow'];
const STICKER_TILT = [-7, 5, -4, 6];

/** A program as a tilted name sticker. */
function ProgramSticker({ name, index, unit }: { name: string; index: number; unit: number }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const color = LABEL_COLORS[index % LABEL_COLORS.length];
  const tilt = STICKER_TILT[index % STICKER_TILT.length];

  return (
    // The tilt sits on an outer view: the entrance animation owns the inner transform.
    <View style={{ transform: [{ rotate: `${tilt}deg` }] }}>
      <View
        style={[
          styles.label,
          {
            paddingHorizontal: unit * 4.5,
            paddingVertical: unit * 2,
            backgroundColor: surfaceColor(colors, color),
          },
        ]}
      >
        <Text
          style={[styles.labelText, { fontSize: unit * 6.5, lineHeight: unit * 8 }]}
          color={inkColor(colors, inkOn(color))}
          numberOfLines={1}
        >
          {name}
        </Text>
      </View>
    </View>
  );
}

/**
 * The last scene: a story-shaped card a member can save or post. It shows
 * events, programs and rank, the member's programs
 * as stickers, and their persona.
 */
export function WrappedShareCard({ summary, width, captureRef }: WrappedShareCardProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const height = width * SHARE_CARD_ASPECT;
  const unit = width / 100;
  const navy = inkColor(colors, 'navy');
  const programs = summary.programs.slice(0, 4);
  const persona = summary.topType ? PERSONAS[summary.topType] : null;
  const personaAvatar = persona
    ? profileAvatars.find((option) => option.id === persona.avatar)
    : undefined;

  const tiles: [string, string][] = [
    [String(summary.eventsAttended), summary.eventsAttended === 1 ? 'Event' : 'Events'],
  ];
  if (summary.programs.length > 0) {
    tiles.push([
      String(summary.programs.length),
      summary.programs.length === 1 ? 'Program' : 'Programs',
    ]);
  }
  const percent = topPercent(summary.attendanceRank, summary.attendees);
  if (percent !== null) tiles.push([`Top ${percent}%`, 'Event attendance']);

  return (
    <Animated.View
      entering={FadeIn.delay(100).duration(450)}
      style={[styles.frame, { width, height }]}
    >
      <View
        ref={captureRef}
        collapsable={false}
        style={[styles.card, { width, height, padding: unit * 7, gap: unit * 4.5 }]}
        testID="wrapped-share-card"
      >
        {/* Decoration, behind everything: the story's shapes, and stars from the SASE app art. */}
        <View
          style={[
            styles.blob,
            {
              width: unit * 70,
              height: unit * 70,
              right: -unit * 26,
              top: -unit * 22,
              backgroundColor: surfaceColor(colors, 'pink'),
            },
          ]}
        />
        <View
          style={[
            styles.blob,
            {
              width: unit * 95,
              height: unit * 40,
              left: -unit * 30,
              bottom: -unit * 8,
              transform: [{ rotate: '-18deg' }],
              backgroundColor: surfaceColor(colors, 'yellow'),
            },
          ]}
        />
        <Image
          source={GRAPHICS.starRight}
          style={[
            styles.decor,
            { width: unit * 24, height: unit * 24, right: unit * 5, top: unit * 30 },
          ]}
          contentFit="contain"
        />
        <Image
          source={GRAPHICS.starLeft}
          style={[
            styles.decor,
            { width: unit * 20, height: unit * 20, right: unit * 6, bottom: unit * 42 },
          ]}
          contentFit="contain"
        />

        <View style={styles.brand}>
          <SaseFlask width={unit * 6} height={unit * 8.2} fill={navy} />
          <SaseLogo width={unit * 20} height={unit * 5} fill={navy} />
        </View>

        <Text
          style={[styles.title, { fontSize: unit * 13, lineHeight: unit * 15.5 }]}
          color={navy}
          accessibilityRole="header"
        >
          {wrappedShareTitle(summary.termName)}
        </Text>

        <View style={[styles.tileRow, { gap: unit * 2 }]}>
          {tiles.map(([value, label], i) => (
            <View
              key={label}
              style={[
                styles.tile,
                {
                  padding: unit * 3,
                  borderRadius: unit * 4,
                  backgroundColor: surfaceColor(colors, TILE_COLORS[i]),
                },
              ]}
            >
              <Text
                style={[styles.tileNumber, { fontSize: unit * 9, lineHeight: unit * 10.5 }]}
                color={inkColor(colors, inkOn(TILE_COLORS[i]))}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {value}
              </Text>
              <Text
                style={[styles.tileLabel, { fontSize: unit * 4.4, lineHeight: unit * 5.6 }]}
                color={inkColor(colors, inkOn(TILE_COLORS[i]))}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {label}
              </Text>
            </View>
          ))}
        </View>

        {programs.length > 0 && (
          <View style={[styles.programs, { gap: unit * 3 }]}>
            {programs.map((name, i) => (
              <ProgramSticker key={name} name={name} index={i} unit={unit} />
            ))}
          </View>
        )}

        {persona && (
          <View style={[styles.personaRow, { gap: unit * 2 }]}>
            {personaAvatar ? (
              <Image
                source={personaAvatar.source}
                style={[styles.personaAvatar, { width: unit * 18, height: unit * 18 }]}
                contentFit="contain"
                accessibilityLabel={personaAvatar.label}
              />
            ) : null}
            <View style={styles.personaTilt}>
              <View
                style={[
                  styles.persona,
                  { paddingHorizontal: unit * 5, paddingVertical: unit * 2.5 },
                ]}
              >
                <Text
                  style={[styles.tileNumber, { fontSize: unit * 7, lineHeight: unit * 8.5 }]}
                  color={inkColor(colors, 'white')}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {persona.name}
                </Text>
              </View>
            </View>
          </View>
        )}

        {summary.highlights.length > 0 && (
          <View style={styles.highlights}>
            {summary.highlights.slice(0, 3).map((event, i) => (
              <View
                key={`${event.title}-${event.startsAt}`}
                style={[styles.highlightRow, { gap: unit * 2.5 }]}
              >
                <Text style={styles.highlightNumber} color={colors.content.accent.primary}>
                  {i + 1}
                </Text>
                <Text variant="bodyStrong" color={navy} numberOfLines={1} style={styles.grow}>
                  {event.title}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </Animated.View>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    // Rounded on screen; the captured view inside stays square for the picture.
    frame: {
      alignSelf: 'center',
      borderRadius: radius.lg,
      overflow: 'hidden',
    },
    card: {
      overflow: 'hidden',
      backgroundColor: colors.surface.saseBlue.primary,
    },
    blob: {
      position: 'absolute',
      borderRadius: radius.full,
    },
    decor: {
      position: 'absolute',
    },
    brand: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space['150'],
    },
    title: {
      fontFamily: fonts.display.bold,
      textTransform: 'uppercase',
    },
    tileRow: {
      flexDirection: 'row',
    },
    tile: {
      flex: 1,
    },
    tileNumber: {
      fontFamily: fonts.display.bold,
    },
    tileLabel: {
      fontFamily: fonts.sans.semibold,
    },
    programs: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
    },
    label: {
      borderRadius: radius.full,
      borderWidth: borderWidth.lg,
      borderColor: colors.border.saseBlue.primary,
    },
    labelText: {
      fontFamily: fonts.display.bold,
      textTransform: 'uppercase',
    },
    personaRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    personaAvatar: {
      transform: [{ rotate: '8deg' }],
    },
    personaTilt: {
      alignSelf: 'flex-start',
      transform: [{ rotate: '-3deg' }],
    },
    persona: {
      borderRadius: radius.full,
      backgroundColor: colors.surface.saseBlue.secondary,
    },
    highlights: {
      gap: space['100'],
    },
    highlightRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    highlightNumber: {
      fontFamily: fonts.display.bold,
      fontSize: 17,
      lineHeight: 22,
    },
    grow: {
      flex: 1,
    },
  });
