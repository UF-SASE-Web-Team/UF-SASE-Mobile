import React from 'react';
import { cleanup, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { EventGallerySection } from '@/components/events/EventGallerySection';
import { ThemeProvider } from '@/context/ThemeContext';
import { getEventPhotos } from '@/services/events';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('@/services/events', () => ({ getEventPhotos: jest.fn() }));

const renderGallery = () =>
  render(
    <ThemeProvider initialMode="light">
      <EventGallerySection eventId="event-1" />
    </ThemeProvider>,
  );

describe('EventGallerySection', () => {
  afterEach(async () => {
    await cleanup();
    jest.clearAllMocks();
  });

  it('renders nothing for an event without photos', async () => {
    (getEventPhotos as jest.Mock).mockResolvedValue([]);
    await renderGallery();
    await waitFor(() => expect(getEventPhotos).toHaveBeenCalledWith('event-1'));
    expect(screen.queryByTestId('event-gallery')).toBeNull();
  });

  it('renders nothing when photos cannot be loaded', async () => {
    (getEventPhotos as jest.Mock).mockRejectedValue(new Error('offline'));
    await renderGallery();
    await waitFor(() => expect(getEventPhotos).toHaveBeenCalled());
    expect(screen.queryByTestId('event-gallery')).toBeNull();
  });

  it('opens and closes the full-screen viewer from a thumbnail', async () => {
    (getEventPhotos as jest.Mock).mockResolvedValue([
      { id: 'p1', url: 'https://example.com/1.webp', thumbUrl: 'https://example.com/1.thumb.webp' },
      { id: 'p2', url: 'https://example.com/2.webp', thumbUrl: 'https://example.com/2.thumb.webp' },
    ]);
    const user = userEvent.setup();
    await renderGallery();

    await user.press(await screen.findByRole('imagebutton', { name: 'Photo 2 of 2' }));
    expect(screen.getByTestId('event-gallery-viewer')).toBeTruthy();

    await user.press(screen.getByLabelText('Close photos'));
    await waitFor(() => expect(screen.queryByTestId('event-gallery-viewer')).toBeNull());
  });
});
