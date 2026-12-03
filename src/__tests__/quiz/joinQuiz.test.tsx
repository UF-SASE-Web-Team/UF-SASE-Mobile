import { cleanup, render, screen, userEvent } from '@testing-library/react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import JoinQuizScreen from '@/app/quiz/join';
import { ThemeProvider } from '@/context/ThemeContext';
import * as quizService from '@/services/quiz';
import type { QuizState } from '@/types/quiz';

jest.mock('@/services/quiz');
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const service = quizService as jest.Mocked<typeof quizService>;

const renderScreen = () =>
  render(
    <ThemeProvider initialMode="light">
      <JoinQuizScreen />
    </ThemeProvider>,
  );

describe('Join a live quiz by code', () => {
  const router = { replace: jest.fn(), back: jest.fn(), canGoBack: () => true };

  beforeEach(() => {
    jest.clearAllMocks();
    (useRouter as jest.Mock).mockReturnValue(router);
  });

  afterEach(async () => {
    await cleanup();
  });

  it('joins with the code from the QR link and opens the game', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ code: '053213' });
    service.joinQuizByCode.mockResolvedValue({ sessionId: 'game-1' } as QuizState);
    const user = userEvent.setup();
    await renderScreen();

    await user.press(screen.getByRole('button', { name: 'Join' }));

    expect(service.joinQuizByCode).toHaveBeenCalledWith('053213');
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/quiz/[sessionId]',
      params: { sessionId: 'game-1' },
    });
  });

  it('waits for all six digits', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({});
    await renderScreen();

    expect(screen.getByRole('button', { name: 'Join' })).toBeDisabled();
  });

  it('says why a code was refused', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ code: '111111' });
    service.joinQuizByCode.mockRejectedValue(
      new Error("That code doesn't match a live quiz. Check the screen and try again."),
    );
    const user = userEvent.setup();
    await renderScreen();

    await user.press(screen.getByRole('button', { name: 'Join' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/doesn't match a live quiz/);
    expect(router.replace).not.toHaveBeenCalled();
  });
});
