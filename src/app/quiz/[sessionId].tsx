import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { QUIZ_ANSWER_LOOKS, QuizAnswerGrid } from '@/components/quiz/QuizAnswerGrid';
import { QuizBackdrop } from '@/components/quiz/QuizBackdrop';
import { QuizCountdownBar } from '@/components/quiz/QuizCountdownBar';
import { QuizResultCard } from '@/components/quiz/QuizResultCard';
import { QuizFinal } from '@/components/quiz/QuizFinal';
import { QuizWaiting } from '@/components/quiz/QuizWaiting';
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
  const insets = useSafeAreaInsets();
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const {
    state,
    phase,
    offsetMs,
    me,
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

  const onStage = colors.content.onSaseBlue.secondary;
  const stagePadding = { paddingBottom: Math.max(insets.bottom, space['300']) };
  const questionLabel =
    state && state.position !== null && phase !== 'ended'
      ? `${state.position + 1} of ${state.questionCount}`
      : null;

  /** Lobby, loading and errors: ordinary content on a sheet over the stage. */
  const renderSheet = (children: React.ReactNode) => (
    <Animated.View entering={FadeIn.duration(220)} style={styles.sheet}>
      <ScrollView
        contentContainerStyle={[
          styles.sheetContent,
          { paddingBottom: insets.bottom + space['400'] },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </Animated.View>
  );

  const renderBody = () => {
    if (loading && !state) {
      return renderSheet(<LoadingState accessibilityLabel="Joining the quiz" />);
    }
    if (joinError || !state || !phase) {
      return renderSheet(
        <ErrorState
          error={joinError}
          title="Couldn't join the quiz"
          onRetry={retry}
          isRetrying={loading}
        />,
      );
    }

    if (phase === 'lobby') {
      return renderSheet(
        <EmptyState
          icon="game-controller"
          tone="green"
          title="You're in!"
          message={`Waiting for the host to start. ${state.participantCount} ${
            state.participantCount === 1 ? 'player' : 'players'
          } so far.`}
        />,
      );
    }

    if (phase === 'ended') {
      return (
        <Animated.View
          key="ended"
          entering={FadeIn.duration(220)}
          style={[styles.stage, stagePadding]}
        >
          <QuizFinal me={me} onDone={close} />
        </Animated.View>
      );
    }

    const result = me && me.position === state.position ? me : null;

    // Standings are on the projector; the phone keeps showing how you did.
    if ((phase === 'reveal' || phase === 'leaderboard') && result) {
      return (
        <View key="result" style={styles.result}>
          <QuizResultCard result={result} answered={result.selectedOption !== null} />
        </View>
      );
    }
    if (phase === 'leaderboard') {
      return (
        <Animated.View
          key="between"
          entering={FadeIn.duration(220)}
          style={[styles.stage, styles.stageCentered, stagePadding]}
        >
          <Text variant="bodyStrong" color={onStage} accessibilityLiveRegion="polite">
            Next question coming up…
          </Text>
        </Animated.View>
      );
    }

    const question = state.question;
    if (!question) return renderSheet(<LoadingState />);

    if (phase === 'get-ready') {
      const seconds = Math.max(1, Math.ceil(msUntil(state.questionStartedAt, offsetMs) / 1000));
      return (
        <Animated.View
          key="get-ready"
          entering={FadeIn.duration(220)}
          style={[styles.stage, styles.stageCentered, stagePadding]}
          accessible
          accessibilityLabel={`${question.prompt} Starting in ${seconds}`}
        >
          <Text variant="display" color={onStage}>
            {seconds}
          </Text>
          <Text variant="bodyStrong" color={onStage}>
            Get ready…
          </Text>
        </Animated.View>
      );
    }

    const answered = selectedOption !== null;

    if (phase === 'answering' && !answered) {
      return (
        <Animated.View
          key="answering"
          entering={FadeIn.duration(220)}
          style={[styles.stage, stagePadding]}
        >
          <QuizCountdownBar
            endsAt={state.questionEndsAt}
            totalSeconds={question.timeLimitSeconds}
            offsetMs={offsetMs}
          />
          <QuizAnswerGrid
            prompt={question.prompt}
            options={question.options}
            onSelect={submitAnswer}
          />
          {answerError ? (
            <Text
              variant="bodySmStrong"
              color={onStage}
              style={styles.centered}
              accessibilityRole="alert"
            >
              {answerError}
            </Text>
          ) : null}
        </Animated.View>
      );
    }

    // Answered, out of time, or the reveal is in but our result is still loading.
    const picked = answered
      ? `Answer ${QUIZ_ANSWER_LOOKS[selectedOption].letter}: ${question.options[selectedOption]}`
      : null;
    const title = phase === 'reveal' ? 'Checking…' : answered ? 'Answer in' : "Time's up";
    return (
      <Animated.View
        key="waiting"
        entering={FadeIn.duration(220)}
        style={[styles.stage, stagePadding]}
      >
        <QuizWaiting
          selectedOption={selectedOption}
          title={title}
          accessibilityLabel={
            picked ? `${picked}, your answer. Waiting for the reveal.` : `${title}`
          }
        />
      </Animated.View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="light" />
      <QuizBackdrop />
      <View style={styles.header}>
        <Text variant="bodyStrong" color={onStage} numberOfLines={1} style={styles.headerText}>
          {questionLabel ?? state?.title ?? 'Live quiz'}
        </Text>
        {me && questionLabel ? (
          <View style={styles.score} accessible accessibilityLabel={`Score ${me.score}`}>
            <Text variant="bodySmStrong" color={onStage}>
              {me.score.toLocaleString()}
            </Text>
          </View>
        ) : null}
        <CloseButton variant="onMedia" onPress={close} accessibilityLabel="Leave quiz" />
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

      {renderBody()}
    </SafeAreaView>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    // The quiz plays on the same navy stage as the projector, in both themes.
    safeArea: {
      flex: 1,
      backgroundColor: colors.surface.saseBlue.secondary,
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
    },
    score: {
      paddingHorizontal: space['300'],
      paddingVertical: space['100'],
      borderRadius: radius.full,
      backgroundColor: colors.surface.saseBlue.overlay,
    },
    banner: {
      textAlign: 'center',
      paddingVertical: space['150'],
      backgroundColor: colors.surface.warning.primary,
    },
    stage: {
      flex: 1,
      gap: space['300'],
      paddingHorizontal: space['300'],
      paddingTop: space['200'],
    },
    stageCentered: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    result: {
      flex: 1,
      paddingHorizontal: space['300'],
      paddingTop: space['200'],
    },
    sheet: {
      flex: 1,
      marginHorizontal: space['300'],
      marginTop: space['200'],
      borderTopLeftRadius: radius.lg,
      borderTopRightRadius: radius.lg,
      backgroundColor: colors.surface.base.primary,
    },
    sheetContent: {
      flexGrow: 1,
      justifyContent: 'center',
      padding: space['400'],
    },
    centered: {
      textAlign: 'center',
    },
  });
