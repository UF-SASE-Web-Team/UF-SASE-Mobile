import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { QuizAnswerGrid } from '@/components/quiz/QuizAnswerGrid';
import { QuizCountdownBar } from '@/components/quiz/QuizCountdownBar';
import { QuizResultCard } from '@/components/quiz/QuizResultCard';
import { QuizStandings } from '@/components/quiz/QuizStandings';
import { Button } from '@/components/ui/Button';
import { CloseButton } from '@/components/ui/CloseButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import { Text } from '@/components/ui/Text';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { useLiveQuiz } from '@/hooks/useLiveQuiz';
import { msUntil } from '@/lib/quizClock';
import { type Colors, radius, space } from '@/theme';

export default function LiveQuizScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const {
    state,
    phase,
    offsetMs,
    me,
    leaderboard,
    loading,
    joinError,
    connectionIssue,
    selectedOption,
    answerError,
    submitAnswer,
    retry,
  } = useLiveQuiz(sessionId);

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)' as any);
  };

  const questionLabel =
    state && state.position !== null && phase !== 'ended'
      ? `Question ${state.position + 1} of ${state.questionCount}`
      : null;

  const renderBody = () => {
    if (loading && !state) return <LoadingState accessibilityLabel="Joining the quiz" />;
    if (joinError || !state || !phase) {
      return (
        <ErrorState
          error={joinError}
          title="Couldn't join the quiz"
          onRetry={retry}
          isRetrying={loading}
        />
      );
    }

    if (phase === 'lobby') {
      return (
        <EmptyState
          icon="game-controller"
          tone="green"
          title="You're in!"
          message={`Waiting for the host to start. ${state.participantCount} ${
            state.participantCount === 1 ? 'player' : 'players'
          } so far.`}
        />
      );
    }

    if (phase === 'leaderboard' || phase === 'ended') {
      return (
        <View style={styles.section}>
          <QuizStandings final={phase === 'ended'} entries={leaderboard} me={me} />
          {phase === 'ended' ? <Button title="Done" size="lg" onPress={close} /> : null}
        </View>
      );
    }

    const question = state.question;
    if (!question) return <LoadingState />;

    const pointsNote =
      question.pointsMultiplier === 2
        ? 'Double points!'
        : question.pointsMultiplier === 0
          ? 'No points on this one'
          : null;
    const pointsBadge = pointsNote ? (
      <Text
        variant="bodySmStrong"
        color={colors.content.onAccentSubtle.tertiary}
        style={styles.pointsBadge}
      >
        {pointsNote}
      </Text>
    ) : null;

    if (phase === 'get-ready') {
      const seconds = Math.max(1, Math.ceil(msUntil(state.questionStartedAt, offsetMs) / 1000));
      return (
        <View style={styles.section}>
          {pointsBadge}
          <Text variant="title" accessibilityRole="header">
            {question.prompt}
          </Text>
          <Text variant="display" color={colors.content.onBase.brand} style={styles.centered}>
            {seconds}
          </Text>
          <Text
            variant="bodyStrong"
            color={colors.content.onBase.secondary}
            style={styles.centered}
          >
            Get ready…
          </Text>
        </View>
      );
    }

    const revealed = phase === 'reveal';
    const answered = selectedOption !== null;
    return (
      <View style={styles.section}>
        {pointsBadge}
        <Text variant="title" accessibilityRole="header">
          {question.prompt}
        </Text>
        {phase === 'answering' ? (
          <QuizCountdownBar
            endsAt={state.questionEndsAt}
            totalSeconds={question.timeLimitSeconds}
            offsetMs={offsetMs}
          />
        ) : null}
        <QuizAnswerGrid
          options={question.options}
          selectedOption={selectedOption}
          correctOption={revealed ? state.correctOption : null}
          optionCounts={revealed ? state.optionCounts : null}
          disabled={phase !== 'answering' || answered}
          onSelect={submitAnswer}
        />
        {answerError ? (
          <Text
            variant="bodySmStrong"
            color={colors.content.accent.primary}
            accessibilityRole="alert"
          >
            {answerError}
          </Text>
        ) : null}
        {!revealed ? (
          <Text
            variant="bodyStrong"
            color={colors.content.onBase.secondary}
            style={styles.centered}
            accessibilityLiveRegion="polite"
          >
            {answered
              ? 'Answer locked in. Waiting for the reveal…'
              : phase === 'time-up'
                ? "Time's up!"
                : 'Tap an answer'}
          </Text>
        ) : (
          <>
            {state.explanation ? (
              <Text variant="body" style={styles.centered} accessibilityLiveRegion="polite">
                {state.explanation}
              </Text>
            ) : null}
            <QuizResultCard
              result={me && me.position === state.position ? me : null}
              answered={answered}
            />
          </>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {state?.title ?? 'Live quiz'}
          </Text>
          {questionLabel ? (
            <Text variant="bodySm" color={colors.content.onBase.secondary}>
              {questionLabel}
            </Text>
          ) : null}
        </View>
        <CloseButton onPress={close} accessibilityLabel="Leave quiz" />
      </View>

      {connectionIssue ? (
        <Text
          variant="bodySmStrong"
          color={colors.content.onWarning.primary}
          style={styles.banner}
          accessibilityRole="alert"
        >
          Reconnecting…
        </Text>
      ) : null}

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {renderBody()}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.surface.base.primary,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space['300'],
      paddingHorizontal: space['400'],
      paddingVertical: space['200'],
    },
    headerText: {
      flex: 1,
      gap: space['050'],
    },
    banner: {
      textAlign: 'center',
      paddingVertical: space['150'],
      backgroundColor: colors.surface.warning.primary,
    },
    content: {
      flexGrow: 1,
      justifyContent: 'center',
      padding: space['400'],
    },
    section: {
      gap: space['500'],
    },
    centered: {
      textAlign: 'center',
    },
    pointsBadge: {
      alignSelf: 'flex-start',
      overflow: 'hidden',
      borderRadius: radius.full,
      paddingHorizontal: space['300'],
      paddingVertical: space['100'],
      backgroundColor: colors.surface.accentSubtle.tertiary,
    },
  });
