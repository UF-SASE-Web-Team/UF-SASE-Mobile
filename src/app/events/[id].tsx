import React from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EventAboutSection } from '@/components/events/EventAboutSection';
import { EventBackdropHero } from '@/components/events/EventBackdropHero';
import { EventCheckInBottomBar } from '@/components/events/EventCheckInBottomBar';
import { EventCheckInModal } from '@/components/events/EventCheckInModal';
import { EventContactsSection } from '@/components/events/EventContactsSection';
import { EventDetailHeader } from '@/components/events/EventDetailHeader';
import { EventDetailMeta } from '@/components/events/EventDetailMeta';
import { EventGallerySection } from '@/components/events/EventGallerySection';
import { EventFlyerViewer } from '@/components/events/EventFlyerViewer';
import { EventLinksSection } from '@/components/events/EventLinksSection';
import { BackButton } from '@/components/ui/BackButton';
import { Button } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/ErrorState';
import { useProfile } from '@/context/ProfileContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { useEventDetail } from '@/hooks/useEventDetail';
import { radius, space, type Colors } from '@/theme';

export default function EventDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const isOfficer = useProfile().profile?.role === 'officer';

  const {
    event,
    loading,
    error,
    isRsvped,
    hasCheckedIn,
    isCheckinStarted,
    signupLabel,
    isSignupClosed,
    isBottomButtonVisible,
    liveQuiz,
    openLiveQuiz,
    formattedDate,
    formattedTimeWithDoors,
    scrollY,
    heroHeight,
    sheetTop,
    flyerViewerOrigin,
    setFlyerViewerOrigin,
    isCheckInModalVisible,
    setIsCheckInModalVisible,
    isAboutExpanded,
    setIsAboutExpanded,
    shouldShowExpandButton,
    handleAboutTextLayout,
    handleRsvpPress,
    handleLocationPress,
    handleCheckInSuccess,
    handleScrollEndDrag,
    reloadEvent,
  } = useEventDetail(id);

  const showQuizBar = Boolean(liveQuiz && hasCheckedIn);

  if (loading) {
    return (
      <View style={styles.container}>
        <LinearGradient
          testID="event-backdrop-gradient"
          colors={[colors.surface.saseBlue.secondary, colors.surface.saseBlue.primary]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.backdropGradient, { height: heroHeight }]}
        />
        <BackButton
          variant="onMedia"
          fallbackRoute="/events"
          style={[styles.floatingBackButton, { top: insets.top + space['200'] }]}
        />
        <View style={[styles.cardContainer, styles.loadingCardContainer, { marginTop: sheetTop }]}>
          <ActivityIndicator
            size="large"
            color={colors.surface.saseBlue.primary}
            accessibilityRole="progressbar"
            testID="loading-indicator"
          />
        </View>
      </View>
    );
  }

  if (error || !event) {
    return (
      <View style={styles.container}>
        <LinearGradient
          testID="event-backdrop-gradient"
          colors={[colors.surface.saseBlue.secondary, colors.surface.saseBlue.primary]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.backdropGradient, { height: heroHeight }]}
        />
        <BackButton
          variant="onMedia"
          fallbackRoute="/events"
          style={[styles.floatingBackButton, { top: insets.top + space['200'] }]}
        />
        <View style={[styles.cardContainer, styles.errorCardContainer, { marginTop: sheetTop }]}>
          <ErrorState
            error={error}
            title="Couldn't load event"
            message={error || 'Event not found.'}
            onRetry={reloadEvent}
            actionLabel="Try again"
            scrollable={false}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <EventBackdropHero
        flyerUrl={event.flyer_url}
        heroHeight={heroHeight}
        sheetTop={sheetTop}
        insetsTop={insets.top}
        scrollY={scrollY}
        flyerViewerOrigin={flyerViewerOrigin}
      />

      <BackButton
        variant="onMedia"
        fallbackRoute="/events"
        style={[styles.floatingBackButton, { top: insets.top + space['200'] }]}
      />

      <Animated.ScrollView
        testID="event-scroll-view"
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          useNativeDriver: true,
        })}
        onScrollEndDrag={handleScrollEndDrag}
      >
        {event.flyer_url ? (
          <Pressable
            style={{ height: sheetTop }}
            onPress={() => setFlyerViewerOrigin({ scale: 1 })}
            accessibilityRole="imagebutton"
            accessibilityLabel="View event flyer"
          />
        ) : (
          <View style={{ height: sheetTop }} />
        )}

        <View
          style={[
            styles.cardContainer,
            {
              paddingBottom: isBottomButtonVisible || showQuizBar ? 110 : space['800'],
            },
          ]}
        >
          <EventDetailHeader
            title={event.title}
            type={event.type}
            rsvpEnabled={Boolean(event.rsvp)}
            isRsvped={isRsvped}
            hasCheckedIn={hasCheckedIn}
            isCheckinStarted={isCheckinStarted}
            isSignupClosed={isSignupClosed}
            onRsvpPress={handleRsvpPress}
          />

          <EventDetailMeta
            formattedDate={formattedDate}
            formattedTimeWithDoors={formattedTimeWithDoors}
            locationName={event.location_name}
            address={event.address}
            signupLabel={signupLabel}
            onLocationPress={handleLocationPress}
          />

          <EventAboutSection
            description={event.description}
            isExpanded={isAboutExpanded}
            shouldShowExpandButton={shouldShowExpandButton}
            onToggleExpand={() => setIsAboutExpanded((prev) => !prev)}
            onTextLayout={handleAboutTextLayout}
          />

          <EventLinksSection links={event.links} style={styles.linksSection} />
          <EventGallerySection eventId={event.id} style={styles.linksSection} />
          <EventContactsSection program={event.program} />

          {isOfficer && (
            <Button
              variant="outline"
              onPress={() =>
                router.push({ pathname: '/admin/events/[id]', params: { id: event.id } })
              }
              style={styles.manageButton}
            >
              Manage Event
            </Button>
          )}
        </View>
      </Animated.ScrollView>

      {isBottomButtonVisible && (
        <EventCheckInBottomBar
          insetsBottom={insets.bottom}
          onPress={() => setIsCheckInModalVisible(true)}
          label={liveQuiz ? 'Check in to play the live quiz' : undefined}
        />
      )}

      {showQuizBar && (
        <EventCheckInBottomBar
          insetsBottom={insets.bottom}
          onPress={openLiveQuiz}
          label="Join live quiz"
          icon="game-controller"
          accessibilityLabel="Join live quiz"
          testID="event-join-quiz-button"
        />
      )}

      {isCheckInModalVisible && (
        <EventCheckInModal
          visible={isCheckInModalVisible}
          onClose={() => setIsCheckInModalVisible(false)}
          eventId={event.id}
          eventTitle={event.title}
          pointsValue={event.points_value}
          onSuccess={() => {
            handleCheckInSuccess();
          }}
        />
      )}

      {flyerViewerOrigin && event.flyer_url && (
        <EventFlyerViewer
          flyerUrl={event.flyer_url}
          originHeight={heroHeight}
          originScale={flyerViewerOrigin.scale}
          onClose={() => setFlyerViewerOrigin(null)}
        />
      )}
    </View>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.surface.base.primary,
    },
    floatingBackButton: {
      position: 'absolute',
      left: space['400'],
      zIndex: 10,
    },
    backdropGradient: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
    },
    scrollView: {
      flex: 1,
    },
    scrollContent: {
      flexGrow: 1,
    },
    cardContainer: {
      backgroundColor: colors.surface.base.primary,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      paddingHorizontal: space['500'],
      paddingTop: space['600'],
      gap: space['300'],
    },
    loadingCardContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    errorCardContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: space['500'],
      paddingBottom: space['800'],
    },
    manageButton: {
      marginTop: space['600'],
    },
    linksSection: {
      marginBottom: space['400'],
    },
    contactsSection: {
      marginBottom: space['400'],
    },
  });
