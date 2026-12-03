import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { ordinal } from '@/components/quiz/QuizResultCard';
import { Button } from '@/components/ui/Button';
import { SaseLogo } from '@/components/ui/SaseLogo';
import { Text } from '@/components/ui/Text';
import { useProfile } from '@/context/ProfileContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { getProfileAvatarSource, isProfileAvatarPreset } from '@/lib/profileAvatars';
import { type Colors, iconSize, radius, space } from '@/theme';
import type { QuizMyResult } from '@/types/quiz';

const PODIUM_SIZE = 3;
const NEAR_MISS_SIZE = 5;
const AVATAR_SIZE = iconSize.xl * 2;

type Tier = 'podium' | 'close' | 'played';

interface QuizFinalProps {
  /** The player's final standing; null if it never loaded. */
  me: QuizMyResult | null;
  onDone: () => void;
}

/**
 * The end of the game on the phone. The podium and everyone's names are on
 * the projector; here each player only sees how they did themselves.
 */
export function QuizFinal({ me, onDone }: QuizFinalProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { profile } = useProfile();

  const rank = me?.rank ?? null;
  const tier: Tier =
    rank !== null && rank <= PODIUM_SIZE
      ? 'podium'
      : rank !== null && rank <= NEAR_MISS_SIZE
        ? 'close'
        : 'played';
  const headline =
    tier === 'podium' ? `${ordinal(rank!)} place` : tier === 'close' ? 'So close' : 'Good game';
  const detail =
    tier === 'close'
      ? `You finished ${ordinal(rank!)}`
      : tier === 'played'
        ? 'Better luck next time'
        : null;

  const onStage = colors.content.onSaseBlue.secondary;
  const avatarUrl = profile?.avatar_url ?? null;
  const preset = !avatarUrl || isProfileAvatarPreset(avatarUrl);

  return (
    <View style={styles.container} testID="quiz-final">
      <View style={styles.body} accessibilityLiveRegion="polite">
        <Animated.View entering={ZoomIn.duration(320)} style={[styles.avatar, styles[tier]]}>
          <Image
            source={getProfileAvatarSource(avatarUrl)}
            style={preset ? styles.avatarPreset : styles.avatarPhoto}
            contentFit={preset ? 'contain' : 'cover'}
            cachePolicy="memory-disk"
            accessibilityIgnoresInvertColors
          />
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(180).duration(320)} style={styles.text}>
          <Text
            variant="display"
            color={onStage}
            accessibilityRole="header"
            style={styles.centered}
          >
            {headline}
          </Text>
          {detail ? (
            <Text variant="body" color={onStage} style={styles.centered}>
              {detail}
            </Text>
          ) : null}
        </Animated.View>
        {me ? (
          <Animated.View entering={FadeInDown.delay(320).duration(320)} style={styles.points}>
            <Text variant="bodyStrong" color={onStage}>
              {me.score.toLocaleString()} points
            </Text>
          </Animated.View>
        ) : null}
      </View>

      <Button title="Done" size="lg" onPress={onDone} />
      <View style={styles.logo}>
        <SaseLogo
          width={space['1200'] * 1.3}
          height={space['400'] * 0.9}
          fill={onStage}
          accessibilityLabel="SASE"
        />
      </View>
    </View>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      gap: space['500'],
    },
    body: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: space['400'],
    },
    avatar: {
      width: AVATAR_SIZE,
      height: AVATAR_SIZE,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      borderRadius: radius.full,
      borderWidth: space['100'],
      backgroundColor: colors.surface.media.light,
    },
    // The ring is the only colour on the screen, one per finishing tier.
    podium: {
      borderColor: colors.surface.accent.tertiary,
    },
    close: {
      borderColor: colors.surface.accent.quaternary,
    },
    played: {
      borderColor: colors.surface.saseBlue.primary,
    },
    avatarPreset: {
      width: '82%',
      height: '82%',
    },
    avatarPhoto: {
      width: '100%',
      height: '100%',
    },
    text: {
      gap: space['100'],
    },
    centered: {
      textAlign: 'center',
    },
    points: {
      paddingHorizontal: space['400'],
      paddingVertical: space['150'],
      borderRadius: radius.full,
      backgroundColor: colors.surface.saseBlue.overlay,
    },
    logo: {
      alignItems: 'center',
    },
  });
