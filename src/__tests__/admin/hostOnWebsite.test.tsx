import { cleanup, render, screen, userEvent } from '@testing-library/react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import HostQuizOnWebsitePage from '@/app/admin/host';
import { ThemeProvider } from '@/context/ThemeContext';
import * as quizService from '@/services/quiz';

jest.mock('@/services/quiz');
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const service = quizService as jest.Mocked<typeof quizService>;

const renderPage = () =>
  render(
    <ThemeProvider initialMode="light">
      <HostQuizOnWebsitePage />
    </ThemeProvider>,
  );

describe('Host on website', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useRouter as jest.Mock).mockReturnValue({ back: jest.fn(), canGoBack: () => true });
  });

  afterEach(async () => {
    await cleanup();
  });

  it('signs the website in with the code from its QR link', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ code: '482913' });
    service.approveQuizHostPairing.mockResolvedValue();
    const user = userEvent.setup();
    await renderPage();

    await user.press(screen.getByRole('button', { name: 'Sign in the website' }));

    expect(service.approveQuizHostPairing).toHaveBeenCalledWith('482913');
    expect(await screen.findByText('Website signed in')).toBeTruthy();
  });

  it('waits for a full code before it can be sent', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({});
    await renderPage();

    expect(screen.getByRole('button', { name: 'Sign in the website' })).toBeDisabled();
  });

  it('shows why a code was refused', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ code: '000000' });
    service.approveQuizHostPairing.mockRejectedValue(
      new Error('That code is wrong or has expired. Check the website for a new one.'),
    );
    const user = userEvent.setup();
    await renderPage();

    await user.press(screen.getByRole('button', { name: 'Sign in the website' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/wrong or has expired/);
  });
});
