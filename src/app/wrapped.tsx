import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  type AccessibilityActionEvent,
  Pressable,
  Share,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewInstance,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, {
  cancelAnimation,
  Easing,
  FadeOut,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { AccentIcon } from '@/components/ui/AccentIcon';
import { Button } from '@/components/ui/Button';
import { LoadingState } from '@/components/ui/LoadingState';
import { SaseFlask } from '@/components/ui/SaseFlask';
import { SaseLogo } from '@/components/ui/SaseLogo';
import { Text } from '@/components/ui/Text';
import { WrappedBackdrop } from '@/components/wrapped/WrappedBackdrop';
import { WrappedProgress } from '@/components/wrapped/WrappedProgress';
import { WrappedScene } from '@/components/wrapped/WrappedScenes';
import {
  inkColor,
  SCENE_LOOKS,
  STORY_TOP_SPACE,
  surfaceColor,
} from '@/components/wrapped/wrappedLayout';
import { useProfile } from '@/context/ProfileContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { useWrapped } from '@/hooks/useWrapped';
import { useWrappedMusic } from '@/hooks/useWrappedMusic';
import { buildWrappedScenes, wrappedShareMessage, wrappedShareTitle } from '@/lib/wrapped';
import { type Colors, iconSize, radius, space } from '@/theme';
import type { WrappedSummary } from '@/types/wrapped';

/** How long each scene plays before moving on by itself. */
export const SCENE_MS = 6500;
/** Pressing longer than this pauses the story instead of moving it. */
const HOLD_TO_PAUSE_MS = 350;

function useScreenReaderEnabled() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isScreenReaderEnabled()
      .then((value) => {
        if (active) setEnabled(value);
      })
      .catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', setEnabled);
    return () => {
      active = false;
      subscription?.remove();
    };
  }, []);
  return enabled;
}

export default function WrappedScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { profile } = useProfile();
  const { summary, closed, loading, error, reload } = useWrapped();

  const close = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/points');
  }, [router]);

  if (summary) {
    const firstName = profile?.full_name?.trim().split(/\s+/)[0] ?? '';
    return <WrappedStory summary={summary} firstName={firstName} onClose={close} />;
  }

  return (
    <View style={[styles.fallback, { backgroundColor: surfaceColor(colors, 'navy') }]}>
      {loading ? (
        <LoadingState />
      ) : closed ? (
        <WrappedNotice
          icon="calendar-outline"
          title="Wrapped isn’t open right now"
          message="Your recap comes out near the end of each semester. See you then!"
          actionLabel="Close"
          onAction={close}
        />
      ) : (
        <WrappedNotice
          icon="cloud-offline-outline"
          title="Couldn’t load your Wrapped"
          message={error ?? 'Please try again.'}
          actionLabel="Try again"
          onAction={reload}
        />
      )}
      <Pressable
        onPress={close}
        accessibilityRole="button"
        accessibilityLabel="Close Wrapped"
        style={styles.fallbackClose}
        hitSlop={space['200']}
      >
        <Ionicons name="close" size={iconSize.md} color={inkColor(colors, 'white')} />
      </Pressable>
    </View>
  );
}

interface WrappedNoticeProps {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  message: string;
  actionLabel: string;
  onAction: () => void;
}

/** A message on the story's navy, for when there is no story to show. */
function WrappedNotice({ icon, title, message, actionLabel, onAction }: WrappedNoticeProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const white = inkColor(colors, 'white');
  return (
    <View style={styles.notice}>
      <AccentIcon icon={icon} tone="blue" size="lg" />
      <View style={styles.noticeCopy}>
        <Text variant="title" color={white} style={styles.centered} accessibilityRole="header">
          {title}
        </Text>
        <Text variant="body" color={white} style={styles.centered} accessibilityRole="alert">
          {message}
        </Text>
      </View>
      <Button size="md" onPress={onAction}>
        {actionLabel}
      </Button>
    </View>
  );
}

interface WrappedStoryProps {
  summary: WrappedSummary;
  firstName: string;
  onClose: () => void;
}

function WrappedStory({ summary, firstName, onClose }: WrappedStoryProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const screenReader = useScreenReaderEnabled();

  const scenes = useMemo(() => buildWrappedScenes(summary), [summary]);
  const [index, setIndex] = useState(0);
  const [muted, setMuted] = useState(false);
  const [held, setHeld] = useState(false);
  const [sharing, setSharing] = useState(false);
  const shareCardRef = useRef<ViewInstance>(null);
  const { width } = useWindowDimensions();
  useWrappedMusic(muted);
  const progress = useSharedValue(0);

  const kind = scenes[index];
  const look = SCENE_LOOKS[kind];
  const ink = inkColor(colors, look.ink);
  const isLast = index === scenes.length - 1;

  /** Steps relative to the current scene, so taps queued during a busy render all count. */
  const move = useCallback(
    (delta: number) => {
      cancelAnimation(progress);
      progress.set(0);
      setIndex((current) => Math.max(0, Math.min(scenes.length - 1, current + delta)));
    },
    [progress, scenes.length],
  );

  // Auto-advance, unless the member is holding the screen, on the last scene,
  // or using a screen reader (they move at their own pace).
  useEffect(() => {
    if (isLast) {
      progress.set(withTiming(1, { duration: 500 }));
      return;
    }
    if (held || screenReader) return;
    const remaining = Math.max(0, SCENE_MS * (1 - progress.get()));
    progress.set(withTiming(1, { duration: remaining, easing: Easing.linear }));
    const timer = setTimeout(() => move(1), remaining);
    return () => {
      clearTimeout(timer);
      cancelAnimation(progress);
    };
  }, [index, held, screenReader, isLast, move, progress]);

  // Shares the card as a 1080 × 1920 picture, ready to save or post as a story.
  // Falls back to text where the picture can't be made or shared.
  const share = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const uri = await captureRef(shareCardRef, {
        // JPEG keeps a photo-heavy card around half a megabyte; PNG was several.
        format: 'jpg',
        quality: 0.92,
        width: 1080,
        height: 1920,
        result: 'tmpfile',
      });
      if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing unavailable');
      await Sharing.shareAsync(uri, {
        mimeType: 'image/jpeg',
        UTI: 'public.jpeg',
        dialogTitle: wrappedShareTitle(summary.termName),
      });
    } catch {
      try {
        await Share.share({ message: wrappedShareMessage(summary) });
      } catch {
        // Dismissing the share sheet is not an error.
      }
    } finally {
      setSharing(false);
    }
  };

  // Tap the left third to go back, anywhere else to go on; hold to pause.
  // Recognised natively, so taps made while a scene is still rendering are not lost.
  const gesture = useMemo(() => {
    const tap = Gesture.Tap()
      .maxDuration(HOLD_TO_PAUSE_MS)
      .runOnJS(true)
      .onEnd((event, success) => {
        if (success) move(event.x < width / 3 ? -1 : 1);
      })
      .withTestId('wrapped-tap');
    const hold = Gesture.LongPress()
      .minDuration(HOLD_TO_PAUSE_MS)
      .runOnJS(true)
      .onStart(() => setHeld(true))
      .onFinalize(() => setHeld(false));
    return Gesture.Race(tap, hold);
  }, [move, width]);

  // For VoiceOver and TalkBack, which activate elements instead of tapping the screen.
  const onActivate = (delta: number) => (event: AccessibilityActionEvent) => {
    if (event.nativeEvent.actionName === 'activate') move(delta);
  };

  return (
    // Full-screen modals are presented outside the app's root gesture view on iOS,
    // so the story brings its own.
    <GestureHandlerRootView style={styles.root} testID="wrapped-story">
      <WrappedBackdrop look={look} reducedMotion={reducedMotion} />

      <View
        style={[
          styles.content,
          { paddingTop: insets.top + STORY_TOP_SPACE, paddingBottom: insets.bottom + space['600'] },
        ]}
        pointerEvents="none"
      >
        {/* The outgoing scene can be lifted out of this view while it fades, so it opts out of touches itself. */}
        <Animated.View
          key={kind}
          style={styles.content}
          exiting={FadeOut.duration(160)}
          pointerEvents="none"
        >
          <WrappedScene
            kind={kind}
            summary={summary}
            firstName={firstName}
            ink={look.ink}
            reducedMotion={reducedMotion}
            shareCardRef={shareCardRef}
          />
        </Animated.View>
      </View>

      <GestureDetector gesture={gesture}>
        <View style={styles.tapZones} testID="wrapped-tap-zones">
          <View
            style={styles.previousZone}
            accessible
            accessibilityRole="button"
            accessibilityLabel="Previous scene"
            accessibilityActions={[{ name: 'activate' }]}
            onAccessibilityAction={onActivate(-1)}
          />
          <View
            style={styles.nextZone}
            accessible
            accessibilityRole="button"
            accessibilityLabel="Next scene"
            accessibilityState={{ disabled: isLast }}
            accessibilityActions={[{ name: 'activate' }]}
            onAccessibilityAction={onActivate(1)}
          />
        </View>
      </GestureDetector>

      <View style={[styles.header, { paddingTop: insets.top + space['200'] }]}>
        <WrappedProgress count={scenes.length} index={index} progress={progress} color={ink} />
        <View style={styles.headerRow}>
          <View style={styles.brand} accessible accessibilityLabel="UF SASE Wrapped">
            <SaseFlask width={space['500']} height={space['500'] * 1.37} fill={ink} />
            <SaseLogo width={space['1200'] * 1.3} height={space['400'] * 0.9} fill={ink} />
          </View>
          <Pressable
            onPress={() => setMuted((value) => !value)}
            accessibilityRole="button"
            accessibilityLabel={muted ? 'Turn sound on' : 'Turn sound off'}
            hitSlop={space['200']}
          >
            <Ionicons
              name={muted ? 'volume-mute-outline' : 'volume-high-outline'}
              size={iconSize.md}
              color={ink}
            />
          </Pressable>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close Wrapped"
            hitSlop={space['200']}
          >
            <Ionicons name="close" size={iconSize.md} color={ink} />
          </Pressable>
        </View>
      </View>

      {kind === 'summary' && (
        <View style={[styles.actions, { paddingBottom: insets.bottom + space['400'] }]}>
          <Pressable
            onPress={share}
            disabled={sharing}
            accessibilityRole="button"
            accessibilityState={{ disabled: sharing, busy: sharing }}
            style={({ pressed }) => [styles.action, styles.shareAction, pressed && styles.pressed]}
          >
            <Text variant="bodyStrong" color={inkColor(colors, 'navy')}>
              Share
            </Text>
          </Pressable>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            style={({ pressed }) => [styles.action, styles.doneAction, pressed && styles.pressed]}
          >
            <Text variant="bodyStrong" color={inkColor(colors, 'white')}>
              Done
            </Text>
          </Pressable>
        </View>
      )}
    </GestureHandlerRootView>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    root: {
      flex: 1,
      overflow: 'hidden',
    },
    content: {
      flex: 1,
    },
    tapZones: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      flexDirection: 'row',
    },
    previousZone: {
      flex: 1,
    },
    nextZone: {
      flex: 2,
    },
    header: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: 0,
      paddingHorizontal: space['400'],
      gap: space['400'],
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space['500'],
    },
    brand: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space['150'],
    },
    actions: {
      position: 'absolute',
      left: space['600'],
      right: space['600'],
      bottom: 0,
      flexDirection: 'row',
      gap: space['300'],
    },
    action: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: space['400'],
      borderRadius: radius.full,
    },
    shareAction: {
      backgroundColor: colors.surface.media.light,
    },
    doneAction: {
      borderWidth: space['050'],
      borderColor: colors.surface.media.light,
    },
    pressed: {
      opacity: 0.7,
    },
    fallback: {
      flex: 1,
      justifyContent: 'center',
    },
    notice: {
      alignItems: 'center',
      gap: space['400'],
      paddingHorizontal: space['600'],
    },
    noticeCopy: {
      alignItems: 'center',
      gap: space['200'],
    },
    centered: {
      textAlign: 'center',
    },
    fallbackClose: {
      position: 'absolute',
      top: space['1200'] + space['400'],
      right: space['600'],
    },
  });
