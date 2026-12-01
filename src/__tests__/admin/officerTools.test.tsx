import { cleanup, render, screen, userEvent } from '@testing-library/react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import OfficerToolsPage from '@/app/admin';
import { ThemeProvider } from '@/context/ThemeContext';
import { listAdminEvents, listAdminPrograms } from '@/services/admin';

jest.mock('@/services/admin');
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
// Lists load when the screen is focused; in tests it is always focused.
jest.mock('expo-router', () => {
  const actual = jest.requireActual('expo-router');
  const React = jest.requireActual('react');
  return {
    ...actual,
    useRouter: jest.fn(),
    useLocalSearchParams: jest.fn(),
    useFocusEffect: (effect: () => void | (() => void)) => React.useEffect(effect, [effect]),
  };
});

describe('Officer Tools', () => {
  const router = { push: jest.fn(), back: jest.fn(), canGoBack: () => true };
  const renderPage = () =>
    render(
      <ThemeProvider initialMode="light">
        <OfficerToolsPage />
      </ThemeProvider>,
    );

  beforeEach(() => {
    jest.clearAllMocks();
    (useRouter as jest.Mock).mockReturnValue(router);
    (useLocalSearchParams as jest.Mock).mockReturnValue({});
    (listAdminEvents as jest.Mock).mockResolvedValue([
      {
        id: 'e1',
        title: 'GBM 5',
        type: 'gbm',
        startsAt: '2030-01-01T00:00:00Z',
        locationName: 'Reitz',
        checkInCount: 0,
      },
    ]);
    (listAdminPrograms as jest.Mock).mockResolvedValue([
      {
        id: 'interns',
        name: 'Interns',
        parent_id: null,
        application_url: null,
        opens_at: null,
        closes_at: null,
      },
    ]);
  });
  afterEach(async () => {
    await cleanup();
  });

  it('shows events and applications as tabs under one header', async () => {
    const user = userEvent.setup();
    await renderPage();

    expect(await screen.findByText('GBM 5')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'New event' })).toBeTruthy();

    await user.press(screen.getByRole('tab', { name: 'Applications' }));

    await user.press(await screen.findByRole('button', { name: 'Interns, No application' }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/admin/programs/[id]',
      params: { id: 'interns' },
    });
    expect(screen.queryByRole('button', { name: 'New event' })).toBeNull();
  });

  it('opens on the Applications tab when linked there', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ tab: 'applications' });
    await renderPage();

    expect(await screen.findByRole('button', { name: 'Interns, No application' })).toBeTruthy();
    expect(listAdminEvents).not.toHaveBeenCalled();
  });
});
