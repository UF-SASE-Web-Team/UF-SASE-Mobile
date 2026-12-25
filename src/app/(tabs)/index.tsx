import React from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { RefreshControl, ScrollView, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EventCheckInModal } from '@/components/events/EventCheckInModal';
import { HomeApplicationsSection } from '@/components/home/HomeApplicationsSection';
import { HomeHappeningNowSection } from '@/components/home/HomeHappeningNowSection';
import { HomeHeader } from '@/components/home/HomeHeader';
import { HomeNextEventSection } from '@/components/home/HomeNextEventSection';
import { HomeUpcomingEventsSection } from '@/components/home/HomeUpcomingEventsSection';
import { Button } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/ErrorState';
import { WrappedEntryCard } from '@/components/wrapped/WrappedEntryCard';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { useConfirmExit } from '@/hooks/useConfirmExit';
import { useHomeFeed } from '@/hooks/useHomeFeed';
import { iconSize, space, type Colors } from '@/theme';

export default function HomePage() {
  useConfirmExit();
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const {
    profile,
    activeEvents,
    upcomingEvents,
    nextEvent,
    openApplicationPrograms,
    loading,
    error,
    refreshing,
    totalPoints,
    avatarSource,
    setFailedAvatarUrl,
    selectedCheckInEvent,
    closeCheckIn,
    handleCheckInSuccess,
    liveQuizEventIds,
    handleJoinQuizPress,
    handleCardPress,
    handleCheckInPress,
    handleRsvpPress,
    handleProgramPress,
    handleRefresh,
  } = useHomeFeed();

  const isFeedEmpty =
    !activeEvents.length && !upcomingEvents.length && !nextEvent && !openApplicationPrograms.length;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <HomeHeader
        totalPoints={totalPoints}
        avatarSource={avatarSource}
        profileName={profile?.full_name}
        isOfficer={profile?.role === 'officer'}
        onAvatarError={() => setFailedAvatarUrl(profile?.avatar_url ?? '__fallback__')}
      />

      {error && isFeedEmpty ? (
        <ErrorState
          error={error}
          title="Couldn't load events"
          onRetry={handleRefresh}
          isRetrying={refreshing}
        />
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={colors.surface.saseBlue.primary}
            />
          }
        >
          <WrappedEntryCard />

          {/* Quizzes hosted from the website (not at a GBM) are joined with a code. */}
          <Button
            variant="secondary"
            size="sm"
            onPress={() => router.push('/quiz/join')}
            accessibilityLabel="Join a live quiz with a code"
            testID="home-join-quiz"
            leftIcon={
              <Ionicons
                name="game-controller"
                size={iconSize.sm}
                color={colors.content.onSaseBlue.secondary}
              />
            }
            style={styles.joinQuiz}
          >
            Join a live quiz
          </Button>

          <HomeHappeningNowSection
            events={activeEvents}
            onCheckInPress={handleCheckInPress}
            onCardPress={handleCardPress}
            liveQuizEventIds={liveQuizEventIds}
            onJoinQuizPress={handleJoinQuizPress}
          />

          <HomeNextEventSection
            event={nextEvent}
            onPress={handleCardPress}
            onRsvpPress={handleRsvpPress}
          />

          <HomeUpcomingEventsSection
            events={upcomingEvents}
            loading={loading}
            error={error}
            onCardPress={handleCardPress}
          />

          <HomeApplicationsSection
            programs={openApplicationPrograms}
            onProgramPress={handleProgramPress}
          />
        </ScrollView>
      )}

      {selectedCheckInEvent && (
        <EventCheckInModal
          visible={Boolean(selectedCheckInEvent)}
          onClose={closeCheckIn}
          eventId={selectedCheckInEvent.id}
          eventTitle={selectedCheckInEvent.title}
          pointsValue={selectedCheckInEvent.points_value}
          onSuccess={() => handleCheckInSuccess(selectedCheckInEvent.id)}
        />
      )}
    </SafeAreaView>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.surface.base.primary,
    },
    joinQuiz: { alignSelf: 'flex-start' },
    scrollContent: {
      paddingTop: space['300'],
      paddingHorizontal: space['400'],
      paddingBottom: space['800'],
      gap: space['400'],
    },
  });
