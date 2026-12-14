import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native';
import { Alert, ScrollView } from 'react-native';
import { useRouter, useNavigation } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import EditProfilePage from '@/app/profile/edit';
import { ThemeProvider } from '@/context/ThemeContext';
import { useProfile } from '@/context/ProfileContext';
import type { ProfileWithPrograms } from '@/types/profiles';

const mockProfile: ProfileWithPrograms = {
  id: 'user-alice',
  full_name: 'Alice Gator',
  pronouns: null,
  username: 'alice',
  role: 'member',
  school: null,
  avatar_url: 'sase-shark',
  majors: ['Computer Science'],
  minors: ['Digital Arts and Sciences'],
  grad_time: '2029',
  discord_handle: 'alice.gator',
  instagram_handle: 'alice.gator',
  linkedin_url: 'https://www.linkedin.com/in/alice-gator',
  bio: 'I enjoy building things with SASE.',
  created_at: '2026-11-01T00:00:00Z',
  updated_at: '2026-11-01T00:00:00Z',
  programNames: ['SWEET', 'SASEHacks'],
};

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

jest.mock('expo-router/react-navigation', () => ({ usePreventRemove: jest.fn() }));
jest.mock('@/context/ProfileContext', () => ({
  ...jest.requireActual('@/context/ProfileContext'),
  useProfile: jest.fn(),
}));

describe('Edit profile', () => {
  const save = jest.fn();
  const back = jest.fn();
  const dispatch = jest.fn();
  const alertSpy = jest.spyOn(Alert, 'alert');
  const renderEditor = () =>
    render(
      <ThemeProvider initialMode="light">
        <EditProfilePage />
      </ThemeProvider>,
    );

  beforeEach(() => {
    jest.clearAllMocks();
    save.mockResolvedValue(undefined);
    (useRouter as jest.Mock).mockReturnValue({ back, canGoBack: () => true });
    (useNavigation as jest.Mock).mockReturnValue({ dispatch });
    (useProfile as jest.Mock).mockReturnValue({ profile: mockProfile, ufid: '12345678', save });
  });
  afterEach(async () => {
    await cleanup();
  });

  it('saves edited fields and returns after success', async () => {
    const user = userEvent.setup();
    await renderEditor();
    await user.clear(screen.getByLabelText('Full Name'));
    await user.type(screen.getByLabelText('Full Name'), '  Alice Updated  ');
    await user.clear(screen.getByLabelText('Bio'));
    await user.type(screen.getByLabelText('Bio'), 'A new introduction.');
    await user.press(screen.getByRole('button', { name: 'Save Changes' }));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ full_name: 'Alice Updated', bio: 'A new introduction.' }),
    );
    await waitFor(() => expect(back).toHaveBeenCalled());
  });

  it('clears an input field when the clear icon is pressed', async () => {
    const user = userEvent.setup();
    await renderEditor();
    expect(screen.getByLabelText('Full Name')).toHaveDisplayValue(mockProfile.full_name);
    await user.press(screen.getByLabelText('Clear full name'));
    expect(screen.getByLabelText('Full Name')).toHaveDisplayValue('');
  });

  it('selects a mascot and a new academic value before saving', async () => {
    const user = userEvent.setup();
    await renderEditor();
    await user.press(screen.getByRole('button', { name: 'Change profile picture' }));
    await user.press(screen.getByRole('radio', { name: 'SASE Cat' }));
    await user.press(screen.getByRole('button', { name: 'Major' }));
    await user.press(screen.getByRole('checkbox', { name: 'Mechanical Engineering' }));
    await user.press(screen.getByRole('button', { name: 'Done' }));
    await user.press(screen.getByRole('button', { name: 'Save Changes' }));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        avatar_url: 'sase-cat',
        majors: ['Computer Science', 'Mechanical Engineering'],
      }),
    );
  });

  it('selects newly added sorted subjects such as Health Science and Food Science without search bar', async () => {
    const user = userEvent.setup();
    await renderEditor();
    await user.press(screen.getByRole('button', { name: 'Major' }));
    expect(screen.queryByPlaceholderText(/search/i)).toBeNull();
    await user.press(
      screen.getByRole('checkbox', { name: 'Agricultural and Biological Engineering' }),
    );
    await user.press(screen.getByRole('button', { name: 'Done' }));
    await user.press(screen.getByRole('button', { name: 'Minor' }));
    expect(screen.queryByPlaceholderText(/search/i)).toBeNull();
    await user.press(screen.getByRole('checkbox', { name: 'Animal Sciences' }));
    await user.press(screen.getByRole('button', { name: 'Done' }));
    await user.press(screen.getByRole('button', { name: 'Save Changes' }));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        majors: ['Computer Science', 'Agricultural and Biological Engineering'],
        minors: ['Digital Arts and Sciences', 'Animal Sciences'],
      }),
    );
  });

  it('removes a selected minor and adds a custom one through Other', async () => {
    const user = userEvent.setup();
    await renderEditor();
    await user.press(screen.getByRole('button', { name: 'Minor' }));
    await user.press(screen.getByRole('checkbox', { name: 'Digital Arts and Sciences' }));
    await user.press(screen.getByRole('button', { name: 'Other' }));
    await user.type(screen.getByLabelText('Enter your minor'), ' Linguistics ');
    await user.press(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByRole('checkbox', { name: 'Linguistics' })).toBeChecked();
    await user.press(screen.getByRole('button', { name: 'Done' }));
    await user.press(screen.getByRole('button', { name: 'Save Changes' }));
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ minors: ['Linguistics'] }));
  });

  it('stops accepting majors once the limit is reached', async () => {
    const user = userEvent.setup();
    await renderEditor();
    await user.press(screen.getByRole('button', { name: 'Major' }));
    await user.press(screen.getByRole('checkbox', { name: 'Mechanical Engineering' }));
    await user.press(screen.getByRole('checkbox', { name: 'Electrical Engineering' }));
    expect(screen.getByRole('checkbox', { name: 'Computer Engineering' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Other' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Electrical Engineering' })).toBeEnabled();
  });

  it('normalizes bare LinkedIn usernames or query-param URLs into canonical links on save', async () => {
    const user = userEvent.setup();
    await renderEditor();
    await user.clear(screen.getByLabelText('LinkedIn'));
    await user.type(screen.getByLabelText('LinkedIn'), 'alice-new-slug');
    await user.press(screen.getByRole('button', { name: 'Save Changes' }));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        linkedin_url: 'https://www.linkedin.com/in/alice-new-slug',
      }),
    );
  });

  it('rejects blank names and invalid LinkedIn URLs', async () => {
    const user = userEvent.setup();
    await renderEditor();
    await user.clear(screen.getByLabelText('Full Name'));
    await user.press(screen.getByRole('button', { name: 'Save Changes' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Please enter your name.');
    await user.type(screen.getByLabelText('Full Name'), 'Alice');
    await user.clear(screen.getByLabelText('LinkedIn'));
    await user.type(screen.getByLabelText('LinkedIn'), 'https://linkedin.com.example.com/alice');
    await user.press(screen.getByRole('button', { name: 'Save Changes' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/valid LinkedIn URL/);
    expect(save).not.toHaveBeenCalled();
  });

  it('saves a changed UFID and leaves an untouched one out of the save', async () => {
    const user = userEvent.setup();
    await renderEditor();
    await user.type(screen.getByLabelText('Full Name'), ' Jr');
    await user.press(screen.getByRole('button', { name: 'Save Changes' }));
    expect(save.mock.calls[0][0]).not.toHaveProperty('ufid');

    await user.clear(screen.getByLabelText('UFID'));
    await user.type(screen.getByLabelText('UFID'), '8765-4321');
    await user.press(screen.getByRole('button', { name: 'Save Changes' }));
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ ufid: '87654321' }));
  });

  it('saves an attendee from another school without asking for UF details', async () => {
    (useProfile as jest.Mock).mockReturnValue({
      profile: { ...mockProfile, school: 'Florida State University' },
      ufid: null,
      save,
    });
    const user = userEvent.setup();
    await renderEditor();
    expect(screen.queryByLabelText('UFID')).toBeNull();
    expect(screen.queryByLabelText('UF email')).toBeNull();
    await user.press(screen.getByRole('button', { name: 'Save Changes' }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    const changes = save.mock.calls[0][0];
    expect(changes).not.toHaveProperty('ufid');
    expect(changes).not.toHaveProperty('ufEmail');
    expect(changes).not.toHaveProperty('gender');
  });

  it('rejects an incomplete UFID', async () => {
    const user = userEvent.setup();
    await renderEditor();
    await user.clear(screen.getByLabelText('UFID'));
    await user.type(screen.getByLabelText('UFID'), '1234');
    await user.press(screen.getByRole('button', { name: 'Save Changes' }));
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
  });

  it('refuses a UFID that is linked to another account and stays on the editor', async () => {
    save.mockRejectedValueOnce(new Error('That UFID is already linked to another account.'));
    const user = userEvent.setup();
    await renderEditor();
    await user.clear(screen.getByLabelText('UFID'));
    await user.type(screen.getByLabelText('UFID'), '87654321');
    await user.press(screen.getByRole('button', { name: 'Save Changes' }));
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ ufid: '87654321' }));
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(back).not.toHaveBeenCalled();
  });

  it('saves a UF email for the SASE check-in form and leaves an untouched one out', async () => {
    const user = userEvent.setup();
    await renderEditor();
    await user.type(screen.getByLabelText('Full Name'), ' Jr');
    await user.press(screen.getByRole('button', { name: 'Save Changes' }));
    expect(save.mock.calls[0][0]).not.toHaveProperty('ufEmail');

    await user.type(screen.getByLabelText('UF email'), ' Alice.Gator@UFL.edu ');
    await user.press(screen.getByRole('button', { name: 'Save Changes' }));
    expect(save).toHaveBeenLastCalledWith(
      expect.objectContaining({ ufEmail: 'alice.gator@ufl.edu' }),
    );
  });

  it('saves pronouns on the profile and gender as a private detail', async () => {
    const user = userEvent.setup();
    await renderEditor();
    await user.type(screen.getByLabelText('Pronouns'), 'she/her');
    await user.press(screen.getByRole('button', { name: 'Gender' }));
    await user.press(await screen.findByRole('radio', { name: 'Non-binary' }));
    await user.press(screen.getByRole('button', { name: 'Save Changes' }));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ pronouns: 'she/her', gender: 'Non-binary' }),
    );
  });

  it('leaves an unchanged gender out of the save', async () => {
    (useProfile as jest.Mock).mockReturnValue({
      profile: mockProfile,
      ufid: '12345678',
      gender: 'Female',
      save,
    });
    const user = userEvent.setup();
    await renderEditor();
    await user.press(screen.getByRole('button', { name: 'Save Changes' }));
    expect(save.mock.calls[0][0]).not.toHaveProperty('gender');
  });

  it('rejects a UF email that is not an @ufl.edu address', async () => {
    const user = userEvent.setup();
    await renderEditor();
    await user.type(screen.getByLabelText('UF email'), 'alice@gmail.com');
    expect(screen.getByLabelText('UF email')).toHaveProp('aria-invalid', true);
    await user.press(screen.getByRole('button', { name: 'Save Changes' }));
    expect(save).not.toHaveBeenCalled();
  });

  it('validates graduation year and rejects out-of-range years', async () => {
    const user = userEvent.setup();
    await renderEditor();
    await user.clear(screen.getByLabelText('Grad Year'));
    await user.type(screen.getByLabelText('Grad Year'), '1975');
    await user.press(screen.getByRole('button', { name: 'Save Changes' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid 4-digit graduation year.');
    expect(save).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText('Grad Year'));
    await user.type(screen.getByLabelText('Grad Year'), '2027');
    await user.press(screen.getByRole('button', { name: 'Save Changes' }));
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ grad_time: '2027' }));
  });

  it('preserves entered changes if saving fails', async () => {
    save.mockRejectedValueOnce(new Error('Connection lost'));
    const user = userEvent.setup();
    await renderEditor();
    await user.type(screen.getByLabelText('Full Name'), ' Jr');
    await user.press(screen.getByRole('button', { name: 'Save Changes' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Connection lost');
    expect(screen.getByLabelText('Full Name')).toHaveDisplayValue('Alice Gator Jr');
    expect(back).not.toHaveBeenCalled();
  });

  it('protects unsaved edits when navigating back', async () => {
    const user = userEvent.setup();
    await renderEditor();
    await user.type(screen.getByLabelText('Full Name'), ' Jr');
    const guardCalls = (usePreventRemove as jest.Mock).mock.calls;
    const [prevented, handler] = guardCalls[guardCalls.length - 1];
    expect(prevented).toBe(true);
    const action = { type: 'GO_BACK' };
    await act(() => handler({ data: { action } }));
    expect(dispatch).not.toHaveBeenCalled();
    const buttons = alertSpy.mock.calls[alertSpy.mock.calls.length - 1][2];
    await act(() => buttons?.find((button) => button.text === 'Discard')?.onPress?.());
    expect(dispatch).toHaveBeenCalledWith(action);
    expect(save).not.toHaveBeenCalled();
  });

  it('scrolls the view when focusing fields such as bio and bottom social/UFID inputs', async () => {
    const scrollToSpy = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    await renderEditor();

    // Focus Bio
    fireEvent(screen.getByLabelText('Bio'), 'focus');
    await waitFor(() => {
      expect(scrollToSpy).toHaveBeenCalledWith(expect.objectContaining({ animated: true }));
    });

    scrollToSpy.mockClear();

    // Focus Discord
    fireEvent(screen.getByLabelText('Discord'), 'focus');
    await waitFor(() => {
      expect(scrollToSpy).toHaveBeenCalledWith(expect.objectContaining({ animated: true }));
    });

    scrollToSpy.mockClear();

    // Focus UFID
    fireEvent(screen.getByLabelText('UFID'), 'focus');
    await waitFor(() => {
      expect(scrollToSpy).toHaveBeenCalledWith(expect.objectContaining({ animated: true }));
    });

    scrollToSpy.mockRestore();
  });
});
