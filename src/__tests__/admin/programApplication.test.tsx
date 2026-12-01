import { Alert } from 'react-native';
import { act, cleanup, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import AdminProgramApplicationPage from '@/app/admin/programs/[id]';
import { ThemeProvider } from '@/context/ThemeContext';
import { getAdminProgram, setProgramApplication } from '@/services/admin';

jest.mock('@/services/admin');
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const program = {
  id: 'interns',
  name: 'Interns',
  parent_id: null,
  application_url: null,
  opens_at: null,
  closes_at: null,
};

describe('Officer program applications', () => {
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true };
  const renderPage = () =>
    render(
      <ThemeProvider initialMode="light">
        <AdminProgramApplicationPage />
      </ThemeProvider>,
    );

  beforeEach(() => {
    jest.clearAllMocks();
    (useRouter as jest.Mock).mockReturnValue(router);
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: 'interns' });
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });
  afterEach(async () => {
    await cleanup();
  });

  it('opens applications with a link and a deadline', async () => {
    (getAdminProgram as jest.Mock).mockResolvedValue(program);
    (setProgramApplication as jest.Mock).mockResolvedValue(undefined);
    const user = userEvent.setup();
    await renderPage();

    await user.type(await screen.findByLabelText('Application link'), 'forms.gle/apply');
    await user.press(screen.getByRole('button', { name: 'Add deadline' }));
    await user.press(screen.getByRole('button', { name: 'Save application' }));

    await waitFor(() =>
      expect(setProgramApplication).toHaveBeenCalledWith(
        'interns',
        expect.objectContaining({
          url: 'forms.gle/apply',
          opensAt: null,
          closesAt: expect.any(Date),
        }),
      ),
    );
    expect(router.back).toHaveBeenCalled();
  });

  it('asks for the link before saving dates', async () => {
    (getAdminProgram as jest.Mock).mockResolvedValue(program);
    const user = userEvent.setup();
    await renderPage();

    await user.press(await screen.findByRole('button', { name: 'Add opening date' }));
    await user.press(screen.getByRole('button', { name: 'Save application' }));

    expect(setProgramApplication).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Application link').props['aria-invalid']).toBe(true);
  });

  it('closes open applications after confirming', async () => {
    (getAdminProgram as jest.Mock).mockResolvedValue({
      ...program,
      application_url: 'https://forms.gle/apply',
    });
    (setProgramApplication as jest.Mock).mockResolvedValue(undefined);
    const user = userEvent.setup();
    await renderPage();

    await user.press(await screen.findByRole('button', { name: 'Close Applications' }));
    const buttons = (Alert.alert as jest.Mock).mock.calls[0][2];
    await act(async () => {
      await buttons.find((b: { text: string }) => b.text === 'Close').onPress();
    });

    expect(setProgramApplication).toHaveBeenCalledWith('interns', {
      url: '',
      opensAt: null,
      closesAt: null,
    });
  });
});
