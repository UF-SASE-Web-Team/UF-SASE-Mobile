import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LeaderboardRow } from '@/components/points/LeaderboardRow';
import { ordinal } from '@/components/quiz/QuizResultCard';
import { AccentIcon } from '@/components/ui/AccentIcon';
import { Text } from '@/components/ui/Text';
import { useTheme } from '@/context/ThemeContext';
import { space } from '@/theme';
import type { QuizLeaderboardEntry, QuizMyResult } from '@/types/quiz';

interface QuizStandingsProps {
  /** Final results instead of the between-questions leaderboard. */
  final: boolean;
  /** Top players plus the player's own row; at most QUIZ_LEADERBOARD_SIZE + 1. */
  entries: QuizLeaderboardEntry[];
  me: QuizMyResult | null;
}

export function QuizStandings({ final, entries, me }: QuizStandingsProps) {
  const { colors } = useTheme();
  const placing =
    me?.rank && me.participantCount
      ? `You're ${ordinal(me.rank)} of ${me.participantCount} with ${me.score.toLocaleString()} points`
      : null;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <AccentIcon icon={final ? 'trophy' : 'podium'} tone="yellow" size="lg" />
        <Text variant="display" accessibilityRole="header">
          {final ? 'Final results' : 'Leaderboard'}
        </Text>
        {placing ? (
          <Text variant="bodyStrong" accessibilityLiveRegion="polite">
            {placing}
          </Text>
        ) : null}
        {!final ? (
          <Text variant="bodySm" color={colors.content.onBase.secondary}>
            Next question coming up…
          </Text>
        ) : null}
      </View>

      {/* A handful of rows at most, so a plain list is fine here. */}
      <View style={styles.list}>
        {entries.map((entry) => (
          <LeaderboardRow key={entry.userId} entry={entry} variant="quiz" />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space['500'],
  },
  header: {
    alignItems: 'center',
    gap: space['200'],
  },
  list: {
    gap: space['200'],
  },
});
