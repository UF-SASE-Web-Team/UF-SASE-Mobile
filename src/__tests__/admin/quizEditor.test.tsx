import { Alert } from 'react-native';
import { cleanup, render, screen, userEvent } from '@testing-library/react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import AdminQuizPage from '@/app/admin/quiz/[eventId]';
import { ThemeProvider } from '@/context/ThemeContext';
import * as quizService from '@/services/quiz';

jest.mock('@/services/quiz');
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const service = quizService as jest.Mocked<typeof quizService>;

describe('Officer quiz editor', () => {
  const renderPage = () =>
    render(
      <ThemeProvider initialMode="light">
        <AdminQuizPage />
      </ThemeProvider>,
    );

  beforeEach(() => {
    jest.clearAllMocks();
    (useLocalSearchParams as jest.Mock).mockReturnValue({ eventId: 'gbm-1' });
    (useRouter as jest.Mock).mockReturnValue({ back: jest.fn(), push: jest.fn() });
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  afterEach(async () => {
    await cleanup();
  });

  it('will not save until every question is complete', async () => {
    service.getEventQuiz.mockResolvedValue(null);
    const user = userEvent.setup();
    await renderPage();

    await user.press(await screen.findByLabelText('Save quiz'));

    expect(service.saveQuiz).not.toHaveBeenCalled();
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
  });

  it('saves the written quiz with the chosen correct answer', async () => {
    service.getEventQuiz.mockResolvedValue(null);
    service.saveQuiz.mockResolvedValue();
    const user = userEvent.setup();
    await renderPage();

    await user.type(await screen.findByLabelText('Question 1'), 'What city is UF in?');
    await user.type(screen.getByLabelText('Question 1, answer A'), 'Tampa');
    await user.type(screen.getByLabelText('Question 1, answer B'), 'Gainesville');
    await user.press(screen.getByLabelText('Answer B is correct'));
    await user.press(screen.getByLabelText('Save quiz'));

    expect(service.saveQuiz).toHaveBeenCalledWith('gbm-1', {
      title: 'GBM Trivia',
      questions: [
        expect.objectContaining({
          prompt: 'What city is UF in?',
          options: ['Tampa', 'Gainesville'],
          correctOption: 1,
          timeLimitSeconds: 20,
        }),
      ],
    });
  });

  it('loads an existing quiz so it can be deleted', async () => {
    service.getEventQuiz.mockResolvedValue({
      title: 'Trivia',
      questions: [
        {
          prompt: 'Q?',
          options: ['a', 'b'],
          correctOption: 0,
          timeLimitSeconds: 10,
          explanation: null,
          pointsMultiplier: 1,
        },
      ],
    });
    await renderPage();

    expect(await screen.findByDisplayValue('Q?')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete Quiz' })).toBeTruthy();
  });
});
