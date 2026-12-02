import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { BackButton } from '@/components/ui/BackButton';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { SixDigitInput } from '@/components/ui/SixDigitInput';
import { Text } from '@/components/ui/Text';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { getFriendlyErrorMessage } from '@/lib/errors';
import { approveQuizHostPairing } from '@/services/quiz';
import { type Colors, space } from '@/theme';

/** Officer-only (admin stack). Opened from Officer Tools or by scanning the website's QR code. */
export default function HostQuizOnWebsitePage() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const params = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState(() =>
    /^[0-9]{6}$/.test(params.code ?? '') ? params.code! : '',
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const approve = async (value = code) => {
    if (value.length !== 6 || busy) return;
    setBusy(true);
    setError(null);
    try {
      await approveQuizHostPairing(value);
      setDone(true);
    } catch (cause) {
      setError(getFriendlyErrorMessage(cause, "Couldn't sign the website in. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <BackButton fallbackRoute="/admin" />
        <Text variant="title" style={styles.flex} accessibilityRole="header">
          Host on Website
        </Text>
      </View>

      {done ? (
        <EmptyState
          icon="checkmark-circle"
          tone="green"
          title="Website signed in"
          message="Pick the GBM on the website, check the quiz, and open the lobby."
          actionLabel="Done"
          onAction={() => (router.canGoBack() ? router.back() : router.replace('/admin'))}
        />
      ) : (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.flex}
        >
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text variant="body" color={colors.content.onBase.secondary}>
              On the projector laptop, open ufsase.com/live and enter the code it shows. The website
              will be signed in as you until the tab is closed, so only enter a code you can see on
              your own screen.
            </Text>
            <SixDigitInput
              value={code}
              onChangeText={(text) => {
                setCode(text);
                setError(null);
              }}
              onComplete={(value) => void approve(value)}
              disabled={busy}
            />
            {error ? (
              <Text variant="bodySm" color={colors.border.danger.primary} accessibilityRole="alert">
                {error}
              </Text>
            ) : null}
            <Button
              onPress={() => void approve()}
              loading={busy}
              disabled={busy || code.length !== 6}
            >
              Sign in the website
            </Button>
          </ScrollView>
        </KeyboardAvoidingView>
      )}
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
      paddingVertical: space['300'],
    },
    content: { gap: space['500'], padding: space['400'] },
  });
