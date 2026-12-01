import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { OptionalDateTimeField } from '@/components/admin/OptionalDateTimeField';
import { BackButton } from '@/components/ui/BackButton';
import { Button } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/ErrorState';
import { Input } from '@/components/ui/Input';
import { LoadingState } from '@/components/ui/LoadingState';
import { Text } from '@/components/ui/Text';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { getFriendlyErrorMessage } from '@/lib/errors';
import {
  type ApplicationDraft,
  applicationStatus,
  draftFromProgram,
  validateApplicationDraft,
} from '@/lib/programApplication';
import { getAdminProgram, setProgramApplication } from '@/services/admin';
import { type Colors, space } from '@/theme';
import type { AdminProgram } from '@/types/admin';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Open, reschedule or close one program's applications. */
export default function AdminProgramApplicationPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [program, setProgram] = useState<AdminProgram | null>(null);
  const [draft, setDraft] = useState<ApplicationDraft | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof ApplicationDraft, string>>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    getAdminProgram(id)
      .then((found) => {
        if (!active) return;
        if (!found) {
          setLoadError('This program no longer exists.');
          return;
        }
        setProgram(found);
        setDraft(draftFromProgram(found));
      })
      .catch((cause) => {
        if (active) setLoadError(getFriendlyErrorMessage(cause, 'Could not load this program.'));
      });
    return () => {
      active = false;
    };
  }, [id]);

  const change = <K extends keyof ApplicationDraft>(key: K, value: ApplicationDraft[K]) => {
    setDraft((current) => (current ? { ...current, [key]: value } : current));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const submit = async (next: ApplicationDraft, message: string) => {
    const problems = validateApplicationDraft(next);
    setErrors(problems);
    if (Object.keys(problems).length > 0) return;
    setBusy(true);
    try {
      await setProgramApplication(id, next);
      Alert.alert(message, 'Members will see the change right away.');
      router.back();
    } catch (cause) {
      Alert.alert('Could not save', getFriendlyErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const confirmClose = () =>
    Alert.alert(
      'Close applications?',
      'This removes the link and dates, and the program leaves Open Applications.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Close',
          style: 'destructive',
          onPress: () =>
            void submit({ url: '', opensAt: null, closesAt: null }, 'Applications closed'),
        },
      ],
    );

  const header = (
    <View style={styles.header}>
      <BackButton fallbackRoute="/admin" />
      <Text variant="title" style={styles.headerTitle} accessibilityRole="header" numberOfLines={1}>
        {program?.name ?? 'Application'}
      </Text>
      {draft ? (
        <Button
          size="sm"
          onPress={() => void submit(draft, 'Application saved')}
          loading={busy}
          disabled={busy}
          accessibilityLabel="Save application"
        >
          Save
        </Button>
      ) : null}
    </View>
  );

  if (loadError) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        {header}
        <ErrorState error={loadError} title="Couldn't load program" message={loadError} />
      </SafeAreaView>
    );
  }

  if (!draft || !program) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        {header}
        <LoadingState />
      </SafeAreaView>
    );
  }

  const status = applicationStatus(program);
  const hasApplication = status.state !== 'none';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {header}
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <Text variant="bodySm" color={colors.content.onBase.secondary}>
            Now: {status.label}
          </Text>

          <View style={styles.field}>
            <Text variant="bodyStrong">Application link</Text>
            <Input
              accessibilityLabel="Application link"
              placeholder="e.g. https://forms.gle/…"
              value={draft.url}
              onChangeText={(text) => change('url', text)}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              editable={!busy}
              error={errors.url}
            />
            <Text variant="bodySm" color={colors.content.onBase.secondary}>
              Where the Apply button sends members.
            </Text>
          </View>

          <OptionalDateTimeField
            label="Opening Date"
            value={draft.opensAt}
            onChange={(value) => change('opensAt', value)}
            suggested={() => new Date()}
            emptyHint="Without a date, applications open as soon as you save."
            error={errors.opensAt}
            disabled={busy}
          />
          <OptionalDateTimeField
            label="Deadline"
            value={draft.closesAt}
            onChange={(value) => change('closesAt', value)}
            suggested={() => new Date((draft.opensAt ?? new Date()).getTime() + 14 * DAY_MS)}
            emptyHint="Without a deadline, applications stay open until you close them."
            hint="The program leaves Open Applications after this."
            error={errors.closesAt}
            disabled={busy}
          />

          {hasApplication ? (
            <Button variant="outline" onPress={confirmClose} disabled={busy}>
              Close Applications
            </Button>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.surface.base.primary },
    flex: { flex: 1 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space['300'],
      paddingHorizontal: space['400'],
      paddingTop: space['300'],
      paddingBottom: space['400'],
    },
    headerTitle: { flex: 1, color: colors.content.onBase.primary },
    form: { gap: space['500'], paddingHorizontal: space['400'], paddingBottom: space['1200'] },
    field: { gap: space['150'] },
  });
