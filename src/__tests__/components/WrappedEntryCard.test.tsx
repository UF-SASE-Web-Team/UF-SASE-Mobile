import React from 'react';
import { cleanup, render, screen, userEvent } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import { WrappedEntryCard } from '@/components/wrapped/WrappedEntryCard';
import { ThemeProvider } from '@/context/ThemeContext';

describe('WrappedEntryCard', () => {
  afterEach(async () => {
    await cleanup();
    jest.clearAllMocks();
  });

  it('opens Wrapped', async () => {
    const push = jest.fn();
    (useRouter as jest.Mock).mockReturnValue({ push });
    const user = userEvent.setup();
    await render(
      <ThemeProvider initialMode="light">
        <WrappedEntryCard termName="Fall 2026" />
      </ThemeProvider>,
    );

    await user.press(screen.getByRole('button', { name: 'Open your Fall 2026 Wrapped' }));
    expect(push).toHaveBeenCalledWith('/wrapped');
  });
});
