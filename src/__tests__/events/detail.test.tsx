import React from 'react';
import { Alert, Linking } from 'react-native';
import {
  render,
  screen,
  userEvent,
  cleanup,
  waitFor,
  fireEvent,
  act,
} from '@testing-library/react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import EventDetailScreen from '@/app/events/[id]';
import { ThemeProvider } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import * as eventsService from '@/services/events';

jest.mock('@/services/events');

const initialMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function renderScreen() {
  return render(
    <SafeAreaProvider initialMetrics={initialMetrics}>
      <ThemeProvider>
        <EventDetailScreen />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('EventDetailScreen', () => {
  const mockUser = { id: 'test-user-id', email: 'test@example.com' };

  beforeEach(() => {
    (eventsService.getEventPhotos as jest.Mock).mockResolvedValue([]);
    jest.clearAllMocks();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    (useAuth as jest.Mock).mockReturnValue({ user: mockUser });
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: 'event-1' });
  });

  afterEach(async () => {
    await cleanup();
  });

  const baseEvent: any = {
    id: 'event-1',
    title: 'GBM 2: SASE Story',
    description: 'To infinity and GBM 2!',
    type: 'gbm',
    starts_at: new Date(Date.now() + 3600 * 1000 * 48).toISOString(), // 2 days in future
    ends_at: new Date(Date.now() + 3600 * 1000 * 50).toISOString(),
    location_name: 'NPB 1001',
    address: 'Gainesville, FL',
    points_value: 1,
    checkin_code: '123456',
    checkin_opens_at: null,
    checkin_closes_at: null,
    created_at: new Date().toISOString(),
    program_id: null,
    rsvp: 'link-1',
    rsvp_link: {
      id: 'link-1',
      event_id: 'event-1',
      title: 'RSVP form',
      url: 'https://forms.gle/rsvp',
    },
    is_rsvped: false,
    has_attended: false,
  };

  it('renders loading indicator initially', async () => {
    (eventsService.getEvent as jest.Mock).mockReturnValue(new Promise(() => {}));

    await renderScreen();

    expect(screen.getByTestId('loading-indicator')).toBeTruthy();
  });

  it('renders error state in bottom sheet when event is not found', async () => {
    (eventsService.getEvent as jest.Mock).mockResolvedValue(null);

    await renderScreen();

    expect(await screen.findByText('Event not found.')).toBeTruthy();
    expect(screen.getByText("Couldn't load event")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.getByLabelText('Go back')).toBeTruthy();
    expect(screen.queryByText('Go Back')).toBeNull();
  });

  describe('Before check-in opens', () => {
    it('shows RSVP button and does not show bottom check-in button', async () => {
      (eventsService.getEvent as jest.Mock).mockResolvedValue(baseEvent);

      await renderScreen();

      expect(await screen.findByText('GBM 2: SASE Story')).toBeTruthy();
      expect(screen.getByText('NPB 1001')).toBeTruthy();
      expect(screen.getByText('About')).toBeTruthy();
      expect(screen.getByText('To infinity and GBM 2!')).toBeTruthy();

      // Top-right RSVP button visible
      expect(screen.getByText('RSVP')).toBeTruthy();

      // Bottom check-in button NOT visible
      expect(screen.queryByText('Check-in')).toBeNull();
    });

    it('hides the RSVP button when the event has no RSVP link', async () => {
      (eventsService.getEvent as jest.Mock).mockResolvedValue({ ...baseEvent, rsvp: null });

      await renderScreen();

      await screen.findByText('GBM 2: SASE Story');
      expect(screen.queryByRole('button', { name: 'RSVP to event' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Cancel RSVP' })).toBeNull();
    });

    it('marks the user as going and opens the RSVP link after confirming in the alert', async () => {
      const openURLSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as any);
      jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
      (eventsService.getEvent as jest.Mock).mockResolvedValue(baseEvent);
      (eventsService.toggleEventRsvp as jest.Mock).mockResolvedValue(true);
      const user = userEvent.setup();

      await renderScreen();

      await user.press(await screen.findByRole('button', { name: 'RSVP to event' }));

      expect(Alert.alert).toHaveBeenCalled();

      const buttons = (Alert.alert as jest.Mock).mock.calls[0][2];
      const confirmButton = buttons.find((b: any) => b.style !== 'cancel');
      await act(async () => {
        await confirmButton.onPress();
      });

      expect(eventsService.toggleEventRsvp).toHaveBeenCalledWith('event-1');
      expect(await screen.findByRole('button', { name: 'Cancel RSVP' })).toBeTruthy();
      await waitFor(() => expect(openURLSpy).toHaveBeenCalledWith('https://forms.gle/rsvp'));
    });

    it('does not toggle RSVP or open the link when RSVP is cancelled in the alert', async () => {
      const openURLSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as any);
      (eventsService.getEvent as jest.Mock).mockResolvedValue(baseEvent);
      const user = userEvent.setup();

      await renderScreen();

      await user.press(await screen.findByRole('button', { name: 'RSVP to event' }));

      expect(Alert.alert).toHaveBeenCalled();
      expect(eventsService.toggleEventRsvp).not.toHaveBeenCalled();
      expect(openURLSpy).not.toHaveBeenCalled();
    });

    it('does not open the RSVP link when the RSVP is cancelled', async () => {
      const openURLSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as any);
      jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
      (eventsService.getEvent as jest.Mock).mockResolvedValue({ ...baseEvent, is_rsvped: true });
      (eventsService.toggleEventRsvp as jest.Mock).mockResolvedValue(false);
      const user = userEvent.setup();

      await renderScreen();

      await user.press(await screen.findByRole('button', { name: 'Cancel RSVP' }));

      expect(await screen.findByRole('button', { name: 'RSVP to event' })).toBeTruthy();
      expect(openURLSpy).not.toHaveBeenCalled();
    });
  });

  describe('After the sign-up deadline', () => {
    const closedEvent = {
      ...baseEvent,
      signup_closes_at: new Date(Date.now() - 3600 * 1000).toISOString(), // closed an hour ago
    };

    it('closes RSVPs for members who have not signed up', async () => {
      (eventsService.getEvent as jest.Mock).mockResolvedValue(closedEvent);

      await renderScreen();

      const closed = await screen.findByRole('button', { name: 'Sign-ups closed' });
      expect(closed.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
      expect(screen.queryByRole('button', { name: 'RSVP to event' })).toBeNull();
    });

    it('still lets members who signed up cancel', async () => {
      (eventsService.getEvent as jest.Mock).mockResolvedValue({ ...closedEvent, is_rsvped: true });
      (eventsService.toggleEventRsvp as jest.Mock).mockResolvedValue(false);
      const user = userEvent.setup();

      await renderScreen();
      await user.press(await screen.findByRole('button', { name: 'Cancel RSVP' }));

      expect(eventsService.toggleEventRsvp).toHaveBeenCalledWith('event-1');
      expect(await screen.findByRole('button', { name: 'Sign-ups closed' })).toBeTruthy();
    });
  });

  describe('When check-in is open', () => {
    const openCheckInEvent = {
      ...baseEvent,
      starts_at: new Date(Date.now() - 3600 * 1000 * 1).toISOString(), // started 1 hour ago
      ends_at: new Date(Date.now() + 3600 * 1000 * 1).toISOString(), // ends in 1 hour
      checkin_opens_at: new Date(Date.now() - 3600 * 1000 * 1).toISOString(),
      checkin_closes_at: new Date(Date.now() + 3600 * 1000 * 1).toISOString(),
      is_rsvped: true,
      has_attended: false,
    };

    it('hides RSVP button and displays bottom Check-in button', async () => {
      (eventsService.getEvent as jest.Mock).mockResolvedValue(openCheckInEvent);

      await renderScreen();

      await screen.findByText('GBM 2: SASE Story');

      // Top-right RSVP button should have disappeared
      expect(screen.queryByText('RSVP')).toBeNull();
      expect(screen.queryByText('Going')).toBeNull();

      // Bottom Check-in button is displayed
      expect(screen.getByText('Check-in')).toBeTruthy();

      // Check-in container and gradient fade are displayed
      expect(screen.getByTestId('bottom-check-in-container')).toBeTruthy();
      expect(screen.getByTestId('bottom-fade-gradient')).toBeTruthy();
    });

    it('opens check-in 15 min before starts_at when checkin_opens_at is null (default window)', async () => {
      const earlyWindowNullCheckinEvent = {
        ...baseEvent,
        starts_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        ends_at: new Date(Date.now() + 75 * 60 * 1000).toISOString(),
        checkin_opens_at: null,
        checkin_closes_at: null,
        is_rsvped: true,
        has_attended: false,
      };

      (eventsService.getEvent as jest.Mock).mockResolvedValue(earlyWindowNullCheckinEvent);

      await renderScreen();
      await screen.findByText('GBM 2: SASE Story');

      expect(screen.getByText('Check-in')).toBeTruthy();
    });

    it('keeps check-in open 15 min after ends_at when checkin_closes_at is null (default window)', async () => {
      const lateWindowNullCheckinEvent = {
        ...baseEvent,
        starts_at: new Date(Date.now() - 75 * 60 * 1000).toISOString(),
        ends_at: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
        checkin_opens_at: null,
        checkin_closes_at: null,
        is_rsvped: true,
        has_attended: false,
      };

      (eventsService.getEvent as jest.Mock).mockResolvedValue(lateWindowNullCheckinEvent);

      await renderScreen();
      await screen.findByText('GBM 2: SASE Story');

      expect(screen.getByText('Check-in')).toBeTruthy();
    });

    it('opens check-in modal when bottom Check-in button is pressed and completes check-in', async () => {
      (eventsService.getEvent as jest.Mock).mockResolvedValue(openCheckInEvent);
      (eventsService.checkInToEvent as jest.Mock).mockResolvedValue(true);
      const user = userEvent.setup();

      await renderScreen();

      const checkInBtn = await screen.findByText('Check-in');
      await user.press(checkInBtn);

      // Modal appears
      expect(await screen.findByText('Event Check-in')).toBeTruthy();

      // Switch to Code mode
      await user.press(screen.getByText('Code'));

      // Enter 6 digit code
      const input = screen.getByDisplayValue('');
      await user.type(input, '123456');

      await waitFor(() => {
        expect(eventsService.checkInToEvent).toHaveBeenCalledWith(
          'event-1',
          '123456',
          'code',
          undefined,
        );
      });

      // After checked in: Pill list shows "Checked in", bottom Check-in button is gone
      expect(await screen.findByText('Checked in')).toBeTruthy();
      expect(screen.queryByText('Check-in')).toBeNull();
    });
  });

  describe('When already checked in', () => {
    const checkedInEvent = {
      ...baseEvent,
      starts_at: new Date(Date.now() - 3600 * 1000 * 1).toISOString(),
      ends_at: new Date(Date.now() + 3600 * 1000 * 1).toISOString(),
      is_rsvped: true,
      has_attended: true,
    };

    it('shows Checked in badge in pill list and no bottom check-in button', async () => {
      (eventsService.getEvent as jest.Mock).mockResolvedValue(checkedInEvent);

      await renderScreen();

      await screen.findByText('GBM 2: SASE Story');

      // Checked in badge in pill list
      expect(screen.getByText('Checked in')).toBeTruthy();
      expect(screen.getByLabelText('Checked in')).toBeTruthy();

      // RSVP and bottom check-in button are not present
      expect(screen.queryByText('RSVP')).toBeNull();
      expect(screen.queryByText('Going')).toBeNull();
      expect(screen.queryByText('Check-in')).toBeNull();
    });
  });

  describe('Links section', () => {
    it('does not render Links section when event has no links', async () => {
      (eventsService.getEvent as jest.Mock).mockResolvedValue({
        ...baseEvent,
        links: [],
      });

      await renderScreen();
      await screen.findByText('GBM 2: SASE Story');

      expect(screen.queryByText('Links')).toBeNull();
    });

    it('renders Links section and opens link on tap', async () => {
      const openURLSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as any);
      jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);

      const eventWithLinks = {
        ...baseEvent,
        links: [{ id: 'link-1', title: 'Carpool Sheet', url: 'https://docs.google.com/carpool' }],
      };
      (eventsService.getEvent as jest.Mock).mockResolvedValue(eventWithLinks);
      const user = userEvent.setup();

      await renderScreen();

      expect(await screen.findByText('Links')).toBeTruthy();
      const linkCard = screen.getByText('Carpool Sheet');
      expect(linkCard).toBeTruthy();

      await user.press(linkCard);
      expect(openURLSpy).toHaveBeenCalledWith('https://docs.google.com/carpool');
    });
  });

  describe('Location item map redirection', () => {
    it('redirects to map when location item is pressed for events with address', async () => {
      const openURLSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as any);

      (eventsService.getEvent as jest.Mock).mockResolvedValue({
        ...baseEvent,
        location_name: 'NPB 1001',
        address: 'Gainesville, FL',
      });
      const user = userEvent.setup();

      await renderScreen();
      await screen.findByText('GBM 2: SASE Story');

      const locationLink = screen.getByRole('link', { name: /Location: NPB 1001/i });
      expect(locationLink).toBeTruthy();

      await user.press(locationLink);
      expect(openURLSpy).toHaveBeenCalledWith(
        expect.stringMatching(/maps\.apple\.com|google\.com\/maps/),
      );
    });

    it('does not make location item clickable when event has no address', async () => {
      (eventsService.getEvent as jest.Mock).mockResolvedValue({
        ...baseEvent,
        location_name: 'TBD',
        address: null,
      });

      await renderScreen();
      await screen.findByText('GBM 2: SASE Story');

      expect(screen.getByText('TBD')).toBeTruthy();
      expect(screen.queryByRole('link', { name: /Location: TBD/i })).toBeNull();
      expect(screen.getByTestId('event-detail-location-static')).toBeTruthy();
    });
  });

  describe('Back navigation', () => {
    it('calls router.back when router.canGoBack returns true', async () => {
      const mockRouter = {
        push: jest.fn(),
        replace: jest.fn(),
        back: jest.fn(),
        canGoBack: jest.fn(() => true),
      };
      (useRouter as jest.Mock).mockReturnValue(mockRouter);
      (eventsService.getEvent as jest.Mock).mockResolvedValue(baseEvent);
      const user = userEvent.setup();

      await renderScreen();
      await screen.findByText('GBM 2: SASE Story');

      const backButton = screen.getByLabelText('Go back');
      await user.press(backButton);

      expect(mockRouter.canGoBack).toHaveBeenCalled();
      expect(mockRouter.back).toHaveBeenCalled();
      expect(mockRouter.replace).not.toHaveBeenCalled();
    });

    it('calls router.replace with /events when router.canGoBack returns false (deep link)', async () => {
      const mockRouter = {
        push: jest.fn(),
        replace: jest.fn(),
        back: jest.fn(),
        canGoBack: jest.fn(() => false),
      };
      (useRouter as jest.Mock).mockReturnValue(mockRouter);
      (eventsService.getEvent as jest.Mock).mockResolvedValue(baseEvent);
      const user = userEvent.setup();

      await renderScreen();
      await screen.findByText('GBM 2: SASE Story');

      const backButton = screen.getByLabelText('Go back');
      await user.press(backButton);

      expect(mockRouter.canGoBack).toHaveBeenCalled();
      expect(mockRouter.replace).toHaveBeenCalledWith('/events');
      expect(mockRouter.back).not.toHaveBeenCalled();
    });

    it('renders POC contact cards under Contacts section', async () => {
      const eventWithPocs = {
        ...baseEvent,
        program: {
          id: 'prog-1',
          name: 'Mentorship',
          program_members: [
            {
              id: 'poc-1',
              user_id: 'u1',
              display_name: 'Alice',
              is_poc: true,
              profile: {
                id: 'u1',
                full_name: 'Alice Smith',
                avatar_url: 'https://example.com/alice.png',
              },
            },
            {
              id: 'poc-2',
              user_id: 'u2',
              display_name: 'Bob',
              is_poc: true,
              profile: {
                id: 'u2',
                full_name: 'Bob Jones',
                avatar_url: null,
              },
            },
            {
              id: 'non-poc',
              user_id: 'u3',
              display_name: 'Charlie',
              is_poc: false,
              profile: null,
            },
          ],
        },
      };

      (eventsService.getEvent as jest.Mock).mockResolvedValue(eventWithPocs);

      await renderScreen();
      await screen.findByText('GBM 2: SASE Story');

      expect(screen.getByText('Contacts')).toBeTruthy();
      expect(screen.getByText('Alice')).toBeTruthy();
      expect(screen.getByText('Bob')).toBeTruthy();
      expect(screen.queryByText('Charlie')).toBeNull();
    });
  });

  describe('About section expand/collapse', () => {
    it('does not display toggle button when description is short', async () => {
      (eventsService.getEvent as jest.Mock).mockResolvedValue(baseEvent);

      await renderScreen();
      await screen.findByText('GBM 2: SASE Story');

      expect(screen.getByText('About')).toBeTruthy();
      expect(screen.getByText('To infinity and GBM 2!')).toBeTruthy();
      expect(screen.queryByTestId('event-about-toggle-button')).toBeNull();
      expect(screen.queryByText('Show more')).toBeNull();
    });

    it('displays toggle button with 5 lines default when description has many lines', async () => {
      const longDescription = 'Line 1\nLine 2\nLine 3\nLine 4\nLine 5\nLine 6\nLine 7';
      const eventWithLongDesc = {
        ...baseEvent,
        description: longDescription,
      };
      (eventsService.getEvent as jest.Mock).mockResolvedValue(eventWithLongDesc);
      const user = userEvent.setup();

      await renderScreen();
      await screen.findByText('GBM 2: SASE Story');

      const aboutText = screen.getByTestId('event-about-text');
      expect(aboutText.props.numberOfLines).toBe(5);

      const toggleButton = screen.getByTestId('event-about-toggle-button');
      expect(screen.getByText('Show more')).toBeTruthy();

      // Tap "Show more" -> expands full text
      await user.press(toggleButton);

      expect(screen.getByText('Show less')).toBeTruthy();
      expect(aboutText.props.numberOfLines).toBeUndefined();

      // Tap "Show less" -> collapses back to 5 lines
      await user.press(toggleButton);

      expect(screen.getByText('Show more')).toBeTruthy();
      expect(aboutText.props.numberOfLines).toBe(5);
    });

    it('expands text when layout event indicates more than 5 lines', async () => {
      const moderateDescription =
        'A moderately long description that wraps across multiple lines on screen.';
      const eventWithModerateDesc = {
        ...baseEvent,
        description: moderateDescription,
      };
      (eventsService.getEvent as jest.Mock).mockResolvedValue(eventWithModerateDesc);
      const user = userEvent.setup();

      await renderScreen();
      await screen.findByText('GBM 2: SASE Story');

      const aboutText = screen.getByTestId('event-about-text');
      expect(screen.queryByTestId('event-about-toggle-button')).toBeNull();

      // Simulate onTextLayout with 6 lines
      fireEvent(aboutText, 'textLayout', {
        nativeEvent: {
          lines: [{}, {}, {}, {}, {}, {}],
        },
      });

      expect(await screen.findByTestId('event-about-toggle-button')).toBeTruthy();
      expect(screen.getByText('Show more')).toBeTruthy();
      expect(aboutText.props.numberOfLines).toBe(5);

      await user.press(screen.getByTestId('event-about-toggle-button'));
      expect(screen.getByText('Show less')).toBeTruthy();
      expect(aboutText.props.numberOfLines).toBeUndefined();
    });
  });

  describe('Backdrop display', () => {
    it('renders flyer image when flyer_url is present', async () => {
      const flyerUrl = 'https://example.com/flyer.jpg';
      (eventsService.getEvent as jest.Mock).mockResolvedValue({
        ...baseEvent,
        flyer_url: flyerUrl,
      });

      await renderScreen();
      await screen.findByText('GBM 2: SASE Story');

      const backdropImage = screen.getByTestId('event-backdrop-image');
      expect(backdropImage).toBeTruthy();
      expect(backdropImage.props.source).toEqual([{ uri: flyerUrl }]);
      expect(screen.queryByTestId('event-backdrop-gradient')).toBeNull();
    });

    it('opens the full-screen flyer when the flyer is pressed and closes it again', async () => {
      const user = userEvent.setup();
      (eventsService.getEvent as jest.Mock).mockResolvedValue({
        ...baseEvent,
        flyer_url: 'https://example.com/flyer.jpg',
      });

      await renderScreen();
      await screen.findByText('GBM 2: SASE Story');
      expect(screen.queryByLabelText('Close flyer')).toBeNull();

      await user.press(screen.getByLabelText('View event flyer'));
      const closeButton = await screen.findByLabelText('Close flyer');

      await user.press(closeButton);
      await waitFor(() => expect(screen.queryByLabelText('Close flyer')).toBeNull());
    });

    it('opens the full-screen flyer when the flyer is pulled down past the threshold', async () => {
      (eventsService.getEvent as jest.Mock).mockResolvedValue({
        ...baseEvent,
        flyer_url: 'https://example.com/flyer.jpg',
      });

      await renderScreen();
      await screen.findByText('GBM 2: SASE Story');
      const scrollView = screen.getByTestId('event-scroll-view');

      await fireEvent(scrollView, 'scrollEndDrag', {
        nativeEvent: { contentOffset: { y: -10 } },
      });
      expect(screen.queryByLabelText('Close flyer')).toBeNull();

      await fireEvent(scrollView, 'scrollEndDrag', {
        nativeEvent: { contentOffset: { y: -120 } },
      });
      const closeButton = await screen.findByLabelText('Close flyer');

      await userEvent.setup().press(closeButton);
      await waitFor(() => expect(screen.queryByLabelText('Close flyer')).toBeNull());
    });

    it('does not offer a flyer viewer when flyer_url is not present', async () => {
      (eventsService.getEvent as jest.Mock).mockResolvedValue({ ...baseEvent, flyer_url: null });

      await renderScreen();
      await screen.findByText('GBM 2: SASE Story');

      expect(screen.queryByLabelText('View event flyer')).toBeNull();
    });

    it('renders linear gradient background when flyer_url is not present', async () => {
      (eventsService.getEvent as jest.Mock).mockResolvedValue({
        ...baseEvent,
        flyer_url: null,
      });

      await renderScreen();
      await screen.findByText('GBM 2: SASE Story');

      expect(screen.getByTestId('event-backdrop-gradient')).toBeTruthy();
      expect(screen.queryByTestId('event-backdrop-image')).toBeNull();
    });
  });
});
