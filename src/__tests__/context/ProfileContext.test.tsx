import { cleanup, render, screen, userEvent } from '@testing-library/react-native';
import { Button, Text, View } from 'react-native';
import { ProfileProvider, useProfile } from '@/context/ProfileContext';
import { useAuth } from '@/context/AuthContext';
import {
  getProfile,
  getPrivateDetails,
  getUfid,
  saveUfEmail,
  saveUfid,
  updateProfile,
} from '@/services/profiles';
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

jest.mock('@/services/profiles');

function ProfileConsumer() {
  const { profile, error, isLoading, reload, save, onboarding, ufEmail } = useProfile();
  return (
    <View>
      <Text testID="onboarding">{onboarding}</Text>
      <Text testID="uf-email">{ufEmail ?? 'none'}</Text>
      <Button title="Set UF email" onPress={() => save({ ufEmail: 'alice@ufl.edu' })} />
      <Button title="Set UFID" onPress={() => save({ ufid: '12345678' })} />
      <Text>{isLoading ? 'Loading profile' : (profile?.full_name ?? error ?? 'No profile')}</Text>
      <Text>{profile?.programNames.join(' | ')}</Text>
      <Button title="Retry" onPress={reload} />
      <Button title="Rename" onPress={() => save({ full_name: 'Alice Updated' })} />
    </View>
  );
}

describe('Profile data shared across the profile flow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useAuth as jest.Mock).mockReturnValue({ user: { id: mockProfile.id } });
    (getProfile as jest.Mock).mockResolvedValue(mockProfile);
    (getUfid as jest.Mock).mockResolvedValue('12345678');
    (saveUfid as jest.Mock).mockImplementation(async (_userId: string, ufid: string) => ufid);
    (getPrivateDetails as jest.Mock).mockResolvedValue({ ufEmail: null, gender: null });
    (saveUfEmail as jest.Mock).mockImplementation(async (_userId: string, email: string) => email);
  });

  it('loads and saves the private UF email without touching the public profile', async () => {
    await render(
      <ProfileProvider>
        <ProfileConsumer />
      </ProfileProvider>,
    );
    await screen.findByText('Alice Gator');
    expect(screen.getByTestId('uf-email')).toHaveTextContent('none');
    await userEvent.setup().press(screen.getByRole('button', { name: 'Set UF email' }));
    expect(saveUfEmail).toHaveBeenCalledWith(mockProfile.id, 'alice@ufl.edu');
    expect(saveUfid).not.toHaveBeenCalled();
    expect(updateProfile).not.toHaveBeenCalled();
    expect(await screen.findByText('alice@ufl.edu')).toBeTruthy();
  });
  afterEach(async () => {
    await cleanup();
  });

  it('loads and propagates a saved profile without losing current memberships', async () => {
    (updateProfile as jest.Mock).mockResolvedValue({
      ...mockProfile,
      full_name: 'Alice Updated',
    });
    await render(
      <ProfileProvider>
        <ProfileConsumer />
      </ProfileProvider>,
    );
    expect(await screen.findByText('Alice Gator')).toBeTruthy();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Rename' }));
    expect(await screen.findByText('Alice Updated')).toBeTruthy();
    expect(screen.getByText('SWEET | SASEHacks')).toBeTruthy();
    expect(updateProfile).toHaveBeenCalledWith(mockProfile.id, { full_name: 'Alice Updated' });
    expect(getProfile).toHaveBeenCalledTimes(1);
  });

  it('requires onboarding until the member saves a UFID', async () => {
    (getUfid as jest.Mock).mockResolvedValue(null);
    await render(
      <ProfileProvider>
        <ProfileConsumer />
      </ProfileProvider>,
    );
    await screen.findByText('Alice Gator');
    expect(screen.getByTestId('onboarding')).toHaveTextContent('required');
    await userEvent.setup().press(screen.getByRole('button', { name: 'Set UFID' }));
    expect(saveUfid).toHaveBeenCalledWith(mockProfile.id, '12345678');
    expect(updateProfile).not.toHaveBeenCalled();
    expect(screen.getByTestId('onboarding')).toHaveTextContent('complete');
  });

  it('does not ask an attendee from another school for a UFID', async () => {
    (getProfile as jest.Mock).mockResolvedValue({
      ...mockProfile,
      school: 'Florida State University',
    });
    (getUfid as jest.Mock).mockResolvedValue(null);
    await render(
      <ProfileProvider>
        <ProfileConsumer />
      </ProfileProvider>,
    );
    await screen.findByText('Alice Gator');
    expect(screen.getByTestId('onboarding')).toHaveTextContent('complete');
  });

  it('treats a member with a UFID as onboarded, even across reloads', async () => {
    await render(
      <ProfileProvider>
        <ProfileConsumer />
      </ProfileProvider>,
    );
    await screen.findByText('Alice Gator');
    expect(screen.getByTestId('onboarding')).toHaveTextContent('complete');
    (getProfile as jest.Mock).mockReturnValue(new Promise(() => {}));
    await userEvent.setup().press(screen.getByRole('button', { name: 'Retry' }));
    expect(screen.getByText('Loading profile')).toBeTruthy();
    expect(screen.getByTestId('onboarding')).toHaveTextContent('complete');
  });

  it('does not lock members out when the profile fails to load', async () => {
    (getProfile as jest.Mock).mockRejectedValueOnce(new Error('Network unavailable'));
    await render(
      <ProfileProvider>
        <ProfileConsumer />
      </ProfileProvider>,
    );
    await screen.findByText('Network unavailable');
    expect(screen.getByTestId('onboarding')).toHaveTextContent('complete');
  });

  it('can retry a failed request', async () => {
    (getProfile as jest.Mock).mockRejectedValueOnce(new Error('Network unavailable'));
    await render(
      <ProfileProvider>
        <ProfileConsumer />
      </ProfileProvider>,
    );
    expect(await screen.findByText('Network unavailable')).toBeTruthy();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Alice Gator')).toBeTruthy();
  });

  it('clears profile data when the signed-in user changes', async () => {
    const view = await render(
      <ProfileProvider>
        <ProfileConsumer />
      </ProfileProvider>,
    );
    expect(await screen.findByText('Alice Gator')).toBeTruthy();
    (useAuth as jest.Mock).mockReturnValue({ user: null });
    await view.rerender(
      <ProfileProvider>
        <ProfileConsumer />
      </ProfileProvider>,
    );
    expect(screen.queryByText('Alice Gator')).toBeNull();
    expect(screen.getByText('No profile')).toBeTruthy();
  });

  it('signs out automatically when the user profile is missing (database reset / PGRST116)', async () => {
    const mockSignOut = jest.fn();
    (useAuth as jest.Mock).mockReturnValue({
      user: { id: mockProfile.id },
      signOut: mockSignOut,
    });
    (getProfile as jest.Mock).mockRejectedValueOnce({
      code: 'PGRST116',
      message: 'JSON object requested, multiple (or no) rows returned',
    });

    await render(
      <ProfileProvider>
        <ProfileConsumer />
      </ProfileProvider>,
    );

    expect(mockSignOut).toHaveBeenCalled();
  });

  it('signs out automatically when the session token is rejected (PGRST301 or 401)', async () => {
    const mockSignOut = jest.fn();
    (useAuth as jest.Mock).mockReturnValue({
      user: { id: mockProfile.id },
      signOut: mockSignOut,
    });
    (getProfile as jest.Mock).mockRejectedValueOnce({
      code: 'PGRST301',
      status: 401,
      message: 'JWT expired',
    });

    await render(
      <ProfileProvider>
        <ProfileConsumer />
      </ProfileProvider>,
    );

    expect(mockSignOut).toHaveBeenCalled();
  });
});
