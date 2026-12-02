import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Text } from '@/components/ui/Text';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { formatPoints, spellPoints } from '@/lib/points';
import { getProfileAvatarSource } from '@/lib/profileAvatars';
import { type Colors, borderWidth, radius, space } from '@/theme';
import type { LeaderboardEntry } from '@/types/points';

interface LeaderboardRowProps {
  entry: LeaderboardEntry;
  /**
   * 'points' (default) shows SASE points and opens the member's profile.
   * 'quiz' shows a live-quiz score and stays put, so a game isn't left mid-way.
   */
  variant?: 'points' | 'quiz';
}

const PODIUM_SIZE = 3;

export function LeaderboardRow({ entry, variant = 'points' }: LeaderboardRowProps) {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const { rank, fullName, username, avatarUrl, points, isMe, userId } = entry;
  const onPodium = rank <= PODIUM_SIZE;
  const name = isMe ? `${fullName} (You)` : fullName;
  const isQuiz = variant === 'quiz';
  const pointsLabel = isQuiz ? `${points.toLocaleString()} quiz points` : spellPoints(points);

  return (
    <Pressable
      accessibilityRole={isQuiz ? undefined : 'button'}
      accessibilityLabel={`Rank ${rank}, ${name}, ${pointsLabel}`}
      accessibilityHint={isQuiz ? undefined : 'Opens their profile'}
      disabled={isQuiz}
      onPress={() => router.push(isMe ? '/profile' : (`/profile/${userId}` as any))}
      style={({ pressed }) => [styles.row, isMe && styles.rowMe, pressed && styles.pressed]}
      testID={isMe ? 'leaderboard-row-me' : 'leaderboard-row'}
    >
      <View style={[styles.rank, onPodium && styles.rankPodium]}>
        <Text
          variant="bodyStrong"
          color={
            onPodium ? colors.content.onAccentSubtle.tertiary : colors.content.onBase.secondary
          }
        >
          {rank}
        </Text>
      </View>

      <View style={styles.avatar}>
        {avatarUrl ? (
          <Image
            source={getProfileAvatarSource(avatarUrl)}
            style={styles.avatarImage}
            contentFit="cover"
            cachePolicy="memory-disk"
          />
        ) : (
          <View style={styles.avatarFallback}>
            <Text variant="bodySmStrong" color={colors.content.onSaseBlue.secondary}>
              {(fullName[0] || '?').toUpperCase()}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.info}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {name}
        </Text>
        {username ? (
          <Text variant="bodySm" color={colors.content.onBase.secondary} numberOfLines={1}>
            @{username}
          </Text>
        ) : null}
      </View>

      <View style={styles.pointsChip}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {isQuiz ? points.toLocaleString() : formatPoints(points)}
        </Text>
      </View>
    </Pressable>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space['300'],
      paddingVertical: space['200'],
      paddingHorizontal: space['250'],
      borderRadius: radius.lg,
      borderWidth: borderWidth.sm,
      borderColor: colors.border.base.subtle,
      backgroundColor: colors.surface.base.secondary,
    },
    rowMe: {
      backgroundColor: colors.surface.saseBlueSubtle.primary,
      borderColor: colors.surface.saseBlueSubtle.primary,
    },
    pointsChip: {
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: borderWidth.sm,
      borderColor: colors.border.base.subtle,
      borderRadius: radius.md,
      backgroundColor: colors.surface.base.primary,
      paddingHorizontal: space['300'],
      paddingVertical: space['150'],
    },
    pressed: {
      opacity: 0.7,
    },
    rank: {
      width: space['800'],
      height: space['800'],
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rankPodium: {
      backgroundColor: colors.surface.accentSubtle.tertiary,
    },
    avatar: {
      width: space['1000'],
      height: space['1000'],
      borderRadius: radius.full,
      overflow: 'hidden',
      backgroundColor: colors.surface.base.primary,
    },
    avatarImage: {
      width: '100%',
      height: '100%',
    },
    avatarFallback: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface.saseBlue.primary,
    },
    info: {
      flex: 1,
      gap: space['050'],
    },
  });
