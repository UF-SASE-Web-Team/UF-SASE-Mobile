import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { useNavigation, useRouter } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import type { ProfileDraft } from '@/components/profile/ProfileForm';
import { getProfileError, useProfile } from '@/context/ProfileContext';
import { isValidUfid, requiresUfid } from '@/lib/ufid';
import { INVALID_UF_EMAIL_MESSAGE, isValidUfEmail, normalizeUfEmail } from '@/lib/ufEmail';
import { INVALID_GRAD_YEAR_MESSAGE, isValidGradYear } from '@/lib/gradYear';
import { normalizeLinkedInUrl } from '@/lib/linkedin';
import type { ProfileEdits, ProfileWithPrograms } from '@/types/profiles';

export interface UseProfileFormProps {
  profile: ProfileWithPrograms;
  ufid: string | null;
  ufEmail?: string | null;
  gender?: string | null;
}

export function createDraft(
  profile: ProfileWithPrograms,
  ufid: string | null,
  ufEmail: string | null = null,
  gender: string | null = null,
): ProfileDraft {
  return {
    full_name: profile.full_name,
    pronouns: profile.pronouns ?? '',
    majors: profile.majors,
    minors: profile.minors,
    grad_time: profile.grad_time ?? '',
    discord_handle: profile.discord_handle ?? '',
    instagram_handle: profile.instagram_handle ?? '',
    linkedin_url: profile.linkedin_url ?? '',
    bio: profile.bio ?? '',
    avatar_url: profile.avatar_url ?? '',
    ufid: ufid ?? '',
    uf_email: ufEmail ?? '',
    gender: gender ?? '',
  };
}

export function useProfileForm({
  profile,
  ufid,
  ufEmail = null,
  gender = null,
}: UseProfileFormProps) {
  const [initialDraft] = useState(() => createDraft(profile, ufid, ufEmail, gender));
  const [draft, setDraft] = useState(initialDraft);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { save } = useProfile();
  const router = useRouter();
  const navigation = useNavigation();
  const isDirty = JSON.stringify(draft) !== JSON.stringify(initialDraft);
  // Attendees from other schools have no private details (UFID, UF email, gender).
  const needsUfid = requiresUfid(profile);

  usePreventRemove((isDirty || saving) && !saved, ({ data }) => {
    if (saving) return;
    Alert.alert('Discard changes?', 'Your profile changes have not been saved.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  // Navigate after the unsaved-changes guard has observed the successful save.
  useEffect(() => {
    if (saved) {
      if (router.canGoBack()) router.back();
      else router.replace('/profile');
    }
  }, [saved, router]);

  const change = <K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setError(null);
  };

  const saveChanges = async () => {
    if (saving) return;
    if (!draft.full_name.trim()) {
      setError('Please enter your name.');
      return;
    }
    if (needsUfid && !isValidUfid(draft.ufid)) {
      setError('Enter your 8-digit UFID.');
      return;
    }
    if (needsUfid && draft.uf_email.trim() && !isValidUfEmail(draft.uf_email)) {
      setError(INVALID_UF_EMAIL_MESSAGE);
      return;
    }
    if (draft.grad_time.trim()) {
      if (!isValidGradYear(draft.grad_time)) {
        setError(INVALID_GRAD_YEAR_MESSAGE);
        return;
      }
    }
    let normalizedLinkedIn: string | null = null;
    if (draft.linkedin_url.trim()) {
      normalizedLinkedIn = normalizeLinkedInUrl(draft.linkedin_url);
      if (!normalizedLinkedIn) {
        setError('Enter a valid LinkedIn URL or username.');
        return;
      }
    }
    setSaving(true);
    setError(null);
    const { ufid: draftUfid, uf_email: draftUfEmail, gender: draftGender, ...fields } = draft;
    const changes: ProfileEdits = Object.fromEntries(
      Object.entries(fields).map(([key, value]) => [
        key,
        typeof value === 'string' ? value.trim() || null : value,
      ]),
    );
    changes.full_name = draft.full_name.trim();
    if (draft.linkedin_url.trim()) {
      changes.linkedin_url = normalizedLinkedIn;
    }
    if (needsUfid && draftUfid !== initialDraft.ufid) changes.ufid = draftUfid;
    if (needsUfid && normalizeUfEmail(draftUfEmail) !== normalizeUfEmail(initialDraft.uf_email)) {
      changes.ufEmail = normalizeUfEmail(draftUfEmail);
    }
    if (needsUfid && draftGender.trim() !== initialDraft.gender.trim())
      changes.gender = draftGender.trim();
    try {
      await save(changes);
      setSaved(true);
    } catch (cause) {
      setError(getProfileError(cause, 'Could not save your profile. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const goBack = () => {
    if (!saving) {
      if (router.canGoBack()) router.back();
      else router.replace('/profile');
    }
  };

  return {
    draft,
    change,
    avatarPickerOpen,
    setAvatarPickerOpen,
    saving,
    error,
    saveChanges,
    goBack,
    showPrivateFields: needsUfid,
  };
}
