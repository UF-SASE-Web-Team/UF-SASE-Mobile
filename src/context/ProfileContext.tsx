import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from './AuthContext';
import { posthog } from '@/lib/posthog';
import { requiresUfid } from '@/lib/ufid';
import {
  getProfile,
  getPrivateDetails,
  getUfid,
  saveGender,
  saveUfEmail,
  saveUfid,
  updateProfile,
} from '@/services/profiles';
import type { ProfileEdits, ProfileWithPrograms } from '@/types/profiles';

/**
 * `loading` until we know whether the signed-in member has finished onboarding
 * (set a UFID). Once known it stays put across profile reloads.
 */
export type OnboardingStatus = 'loading' | 'required' | 'complete';

interface ProfileContextValue {
  profile: ProfileWithPrograms | null;
  /** The member's own UFID. Private: never render it on a profile. */
  ufid: string | null;
  /** The member's UF email, for the SASE Google check-in form. Private, like the UFID. */
  ufEmail: string | null;
  /** The member's gender, only sent to the SASE check-in form. Private, like the UFID. */
  gender: string | null;
  onboarding: OnboardingStatus;
  isLoading: boolean;
  error: string | null;
  reload: () => void;
  save: (changes: ProfileEdits) => Promise<void>;
}

const ProfileContext = createContext<ProfileContextValue | undefined>(undefined);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  const userId = user?.id;
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{
    userId: string;
    revision: number;
    profile: ProfileWithPrograms | null;
    ufid: string | null;
    ufEmail: string | null;
    gender: string | null;
    error: string | null;
  } | null>(null);
  const [onboarded, setOnboarded] = useState<{ userId: string; complete: boolean } | null>(null);
  const isCurrent = result?.userId === userId && result?.revision === revision;
  const profile = isCurrent ? (result?.profile ?? null) : null;
  const ufid = isCurrent ? (result?.ufid ?? null) : null;
  const ufEmail = isCurrent ? (result?.ufEmail ?? null) : null;
  const gender = isCurrent ? (result?.gender ?? null) : null;
  const error = isCurrent ? (result?.error ?? null) : null;
  const onboarding: OnboardingStatus = !userId
    ? 'complete'
    : onboarded?.userId !== userId
      ? 'loading'
      : onboarded.complete
        ? 'complete'
        : 'required';
  const isLoading = !!userId && !isCurrent;

  useEffect(() => {
    if (profile?.id) {
      posthog?.identify(profile.id, {
        name: profile.full_name,
        role: profile.role,
        majors: profile.majors,
        grad_time: profile.grad_time,
      });
    }
  }, [profile?.id, profile?.full_name, profile?.role, profile?.grad_time, profile?.majors]);

  useEffect(() => {
    let active = true;
    if (!userId) return;
    Promise.all([getProfile(userId), getUfid(userId), getPrivateDetails(userId)])
      .then(([profile, ufid, privateDetails]) => {
        if (!active) return;
        setResult({
          userId,
          revision,
          profile,
          ufid: ufid ?? null,
          ufEmail: privateDetails?.ufEmail ?? null,
          gender: privateDetails?.gender ?? null,
          error: null,
        });
        // Attendees from outside UF have nothing required to add.
        setOnboarded({ userId, complete: Boolean(ufid) || !requiresUfid(profile) });
      })
      .catch(async (cause: unknown) => {
        if (!active) return;

        // If the profile query failed because the user does not exist in the database (PGRST116)
        // or the session token was rejected (401 / PGRST301), the session is invalid.
        // Sign out to clear storage and return the client to the initial unauthenticated screen.
        if (isSessionInvalidError(cause)) {
          try {
            await signOut();
          } catch {
            // best-effort sign out
          }
          return;
        }

        setResult({
          userId,
          revision,
          profile: null,
          ufid: null,
          ufEmail: null,
          gender: null,
          error: getProfileError(cause, 'Could not load your profile.'),
        });
        // A failed load must not lock the member out of the app; onboarding is
        // re-evaluated on the next successful load.
        setOnboarded((current) =>
          current?.userId === userId ? current : { userId, complete: true },
        );
      });
    return () => {
      active = false;
    };
  }, [userId, revision, signOut]);

  const reload = useCallback(() => setRevision((value) => value + 1), []);
  const save = useCallback(
    async ({
      ufid: nextUfid,
      ufEmail: nextUfEmail,
      gender: nextGender,
      ...changes
    }: ProfileEdits) => {
      if (!userId) throw new Error('Please sign in to edit your profile.');
      // The UFID goes first: it is the write that can be rejected (already in use),
      // and the UF email is stored on the same private row.
      const savedUfid = nextUfid === undefined ? undefined : await saveUfid(userId, nextUfid);
      const savedUfEmail =
        nextUfEmail === undefined ? undefined : await saveUfEmail(userId, nextUfEmail);
      const savedGender =
        nextGender === undefined ? undefined : await saveGender(userId, nextGender);
      const saved = Object.keys(changes).length ? await updateProfile(userId, changes) : null;
      setResult((current) =>
        current?.userId === userId && current.revision === revision && current.profile
          ? {
              ...current,
              profile: { ...current.profile, ...saved },
              ufid: savedUfid ?? current.ufid,
              ufEmail: savedUfEmail === undefined ? current.ufEmail : savedUfEmail,
              gender: savedGender === undefined ? current.gender : savedGender,
            }
          : current,
      );
      if (savedUfid) setOnboarded({ userId, complete: true });
    },
    [userId, revision],
  );
  const value = useMemo(
    () => ({ profile, ufid, ufEmail, gender, onboarding, isLoading, error, reload, save }),
    [profile, ufid, ufEmail, gender, onboarding, isLoading, error, reload, save],
  );
  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

const defaultProfileContext: ProfileContextValue = {
  profile: null,
  ufid: null,
  ufEmail: null,
  gender: null,
  onboarding: 'complete',
  isLoading: false,
  error: null,
  reload: () => {},
  save: async () => {},
};

export function useProfile() {
  const context = useContext(ProfileContext);
  return context ?? defaultProfileContext;
}

export function getProfileError(cause: unknown, fallback: string): string {
  if (
    cause &&
    typeof cause === 'object' &&
    'message' in cause &&
    typeof cause.message === 'string'
  ) {
    return cause.message;
  }
  return fallback;
}

export function isSessionInvalidError(cause: unknown): boolean {
  if (!cause || typeof cause !== 'object') return false;

  // PostgREST errors:
  // PGRST116: JSON object requested, multiple (or no) rows returned (user missing / DB reset)
  // PGRST301: JWT expired or invalid
  if ('code' in cause && typeof cause.code === 'string') {
    if (cause.code === 'PGRST116' || cause.code === 'PGRST301') {
      return true;
    }
  }

  // HTTP status codes indicating unauthenticated or forbidden requests
  if ('status' in cause && typeof cause.status === 'number') {
    if (cause.status === 401 || cause.status === 403) {
      return true;
    }
  }

  // Textual markers from auth or JWT errors
  if ('message' in cause && typeof cause.message === 'string') {
    const msg = cause.message.toLowerCase();
    if (
      msg.includes('invalid jwt') ||
      msg.includes('jwt expired') ||
      msg.includes('token is expired') ||
      msg.includes('user not found')
    ) {
      return true;
    }
  }

  return false;
}
