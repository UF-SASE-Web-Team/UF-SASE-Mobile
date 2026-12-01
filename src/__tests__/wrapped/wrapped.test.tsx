import React from 'react';
import { Share } from 'react-native';
import { act, cleanup, fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import WrappedScreen, { SCENE_MS } from '@/app/wrapped';
import { ThemeProvider } from '@/context/ThemeContext';
import { useProfile } from '@/context/ProfileContext';
import { getWrapped } from '@/services/wrapped';
import type { WrappedSummary } from '@/types/wrapped';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('@/services/wrapped', () => ({ getWrapped: jest.fn() }));
jest.mock('@/context/ProfileContext', () => ({
  ...jest.requireActual('@/context/ProfileContext'),
  useProfile: jest.fn(),
}));

const audio = jest.requireMock('expo-audio') as {
  __players: { source: unknown; play: jest.Mock }[];
};
const plays = () => audio.__players.reduce((n, player) => n + player.play.mock.calls.length, 0);

const summary: WrappedSummary = {
  termName: 'Fall 2026',
  eventsAttended: 3,
  eventsHeld: 10,
  points: 4,
  topType: 'social',
  typeCounts: [{ type: 'social', count: 2 }],
  firstEventTitle: 'FES Field Day',
  firstEventAt: '2026-08-22T16:00:00Z',
  firstEventPhotoUrl: null,
  highlights: [{ title: 'FES Field Day', type: 'sports', startsAt: '2026-08-22T16:00:00Z' }],
  attendanceRank: 2,
  attendees: 40,
  programs: [],
};

/** A tap on the story at x (the left third goes back). */
const tapAt = (x: number) =>
  act(() => {
    fireGestureHandler(getByGestureTestId('wrapped-tap'), [
      { state: State.BEGAN, x, y: 400 },
      { state: State.ACTIVE, x, y: 400 },
      { state: State.END, x, y: 400 },
    ]);
  });
const RIGHT = 600;
const LEFT = 20;

/** VoiceOver / TalkBack activating a scene button. */
const activate = (name: string) =>
  act(() => {
    fireEvent(screen.getByRole('button', { name }), 'accessibilityAction', {
      nativeEvent: { actionName: 'activate' },
    });
  });

const sceneNumber = () =>
  screen.getByRole('progressbar', { name: 'Wrapped progress' }).props.accessibilityValue.now;

describe('Wrapped story', () => {
  const back = jest.fn();

  const renderStory = () =>
    render(
      <ThemeProvider initialMode="light">
        <WrappedScreen />
      </ThemeProvider>,
    );

  beforeEach(() => {
    jest.clearAllMocks();
    audio.__players.length = 0;
    (useRouter as jest.Mock).mockReturnValue({ back, replace: jest.fn(), canGoBack: () => true });
    (useProfile as jest.Mock).mockReturnValue({ profile: { full_name: 'Alice Gator' } });
    (getWrapped as jest.Mock).mockResolvedValue(summary);
  });
  afterEach(async () => {
    jest.useRealTimers();
    await cleanup();
  });

  it('moves forward with a tap on the right and back with a tap on the left', async () => {
    await renderStory();
    await screen.findByRole('progressbar', { name: 'Wrapped progress' });
    expect(sceneNumber()).toBe(1);

    await tapAt(RIGHT);
    expect(sceneNumber()).toBe(2);

    await tapAt(LEFT);
    expect(sceneNumber()).toBe(1);

    // Going back from the first scene stays on it.
    await tapAt(LEFT);
    expect(sceneNumber()).toBe(1);
  });

  it('counts every tap, even several before the screen catches up', async () => {
    await renderStory();
    await screen.findByRole('progressbar', { name: 'Wrapped progress' });

    await act(() => {
      for (let i = 0; i < 3; i++) {
        fireGestureHandler(getByGestureTestId('wrapped-tap'), [
          { state: State.BEGAN, x: RIGHT, y: 400 },
          { state: State.ACTIVE, x: RIGHT, y: 400 },
          { state: State.END, x: RIGHT, y: 400 },
        ]);
      }
    });
    expect(sceneNumber()).toBe(4);
  });

  it('lets screen reader users step through the scenes', async () => {
    await renderStory();
    await screen.findByRole('progressbar', { name: 'Wrapped progress' });

    await activate('Next scene');
    expect(sceneNumber()).toBe(2);
    await activate('Previous scene');
    expect(sceneNumber()).toBe(1);
  });

  it('moves on by itself after each scene has played', async () => {
    jest.useFakeTimers();
    await renderStory();
    await screen.findByRole('progressbar', { name: 'Wrapped progress' });

    await act(async () => {
      jest.advanceTimersByTime(SCENE_MS + 50);
    });
    expect(sceneNumber()).toBe(2);
  });

  it('plays only the music, with no sound effects on scene changes', async () => {
    await renderStory();
    await screen.findByRole('progressbar', { name: 'Wrapped progress' });

    const before = plays();
    await tapAt(RIGHT);
    await tapAt(RIGHT);
    expect(audio.__players).toHaveLength(1);
    expect(plays()).toBe(before);
  });

  it('plays looping music while open, and pauses it on mute', async () => {
    const user = userEvent.setup();
    await renderStory();
    await screen.findByRole('progressbar', { name: 'Wrapped progress' });

    const music = audio.__players.find(
      (player) => (player as unknown as { loop?: boolean }).loop === true,
    ) as unknown as { play: jest.Mock; pause: jest.Mock; volume: number };
    expect(music).toBeDefined();
    expect(music.play).toHaveBeenCalled();
    expect(music.volume).toBeLessThan(1);

    await user.press(screen.getByRole('button', { name: 'Turn sound off' }));
    expect(music.pause).toHaveBeenCalled();

    const playsBefore = music.play.mock.calls.length;
    await user.press(screen.getByRole('button', { name: 'Turn sound on' }));
    expect(music.play.mock.calls.length).toBeGreaterThan(playsBefore);
  });

  it('shares the last scene as a story-sized picture and closes with Done', async () => {
    const shareSpy = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    const user = userEvent.setup();
    await renderStory();
    await screen.findByRole('progressbar', { name: 'Wrapped progress' });

    const total = screen.getByRole('progressbar').props.accessibilityValue.max;
    for (let i = 1; i < total; i++) {
      await tapAt(RIGHT);
    }
    expect(sceneNumber()).toBe(total);

    await user.press(screen.getByRole('button', { name: 'Share' }));
    expect(captureRef).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ format: 'jpg', width: 1080, height: 1920 }),
    );
    expect(Sharing.shareAsync).toHaveBeenCalledWith(
      'file:///tmp/wrapped.jpg',
      expect.objectContaining({ mimeType: 'image/jpeg' }),
    );
    expect(shareSpy).not.toHaveBeenCalled();

    await user.press(screen.getByRole('button', { name: 'Done' }));
    expect(back).toHaveBeenCalled();
  });

  it('falls back to sharing text when the picture cannot be made', async () => {
    jest.mocked(captureRef).mockRejectedValueOnce(new Error('no window'));
    const shareSpy = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    const user = userEvent.setup();
    await renderStory();
    await screen.findByRole('progressbar', { name: 'Wrapped progress' });

    const total = screen.getByRole('progressbar').props.accessibilityValue.max;
    for (let i = 1; i < total; i++) {
      await tapAt(RIGHT);
    }
    await user.press(screen.getByRole('button', { name: 'Share' }));
    expect(shareSpy).toHaveBeenCalledWith({ message: expect.stringContaining('3 events') });
  });

  it('closes from any scene', async () => {
    const user = userEvent.setup();
    await renderStory();
    await user.press(await screen.findByRole('button', { name: 'Close Wrapped' }));
    expect(back).toHaveBeenCalled();
  });

  it('offers a retry when the recap cannot be loaded', async () => {
    (getWrapped as jest.Mock).mockRejectedValueOnce(new Error('Network request failed'));
    const user = userEvent.setup();
    await renderStory();

    await user.press(await screen.findByRole('button', { name: 'Try again' }));
    expect(getWrapped).toHaveBeenCalledTimes(2);
    expect(await screen.findByRole('progressbar', { name: 'Wrapped progress' })).toBeTruthy();
  });

  it('says when Wrapped is out of season, and closes', async () => {
    (getWrapped as jest.Mock).mockResolvedValue(null);
    const back = jest.fn();
    (useRouter as jest.Mock).mockReturnValue({ back, canGoBack: () => true, replace: jest.fn() });
    const user = userEvent.setup();
    await renderStory();

    await user.press(await screen.findByRole('button', { name: 'Close' }));
    expect(back).toHaveBeenCalled();
    expect(screen.queryByRole('progressbar', { name: 'Wrapped progress' })).toBeNull();
  });

  it('keeps a member without check-ins to a short story', async () => {
    (getWrapped as jest.Mock).mockResolvedValue({ ...summary, eventsAttended: 0, topType: null });
    await renderStory();
    const progress = await screen.findByRole('progressbar', { name: 'Wrapped progress' });
    expect(progress.props.accessibilityValue.max).toBe(2);
  });
});
