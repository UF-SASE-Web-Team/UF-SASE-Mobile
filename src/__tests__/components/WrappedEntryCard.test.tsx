import React from 'react';
import { cleanup, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import { WrappedEntryCard } from '@/components/wrapped/WrappedEntryCard';
import { ThemeProvider } from '@/context/ThemeContext';
import { getWrappedSeason } from '@/services/wrapped';

jest.mock('@/services/wrapped', () => ({ getWrappedSeason: jest.fn() }));

const renderCard = () =>
  render(
    <ThemeProvider initialMode="light">
      <WrappedEntryCard />
    </ThemeProvider>,
  );

describe('WrappedEntryCard', () => {
  afterEach(async () => {
    await cleanup();
    jest.clearAllMocks();
  });

  it('opens Wrapped during the season', async () => {
    (getWrappedSeason as jest.Mock).mockResolvedValue({
      termName: 'Fall 2026',
      closesAt: '2027-01-29T05:00:00Z',
    });
    const push = jest.fn();
    (useRouter as jest.Mock).mockReturnValue({ push });
    const user = userEvent.setup();
    await renderCard();

    await user.press(await screen.findByRole('button', { name: 'Open your Fall 2026 Wrapped' }));
    expect(push).toHaveBeenCalledWith('/wrapped');
  });

  it('is hidden outside the season', async () => {
    (getWrappedSeason as jest.Mock).mockResolvedValue(null);
    await renderCard();

    await waitFor(() => expect(getWrappedSeason).toHaveBeenCalled());
    expect(screen.queryByRole('button')).toBeNull();
  });
});
