import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AccentIcon } from '@/components/ui/AccentIcon';
import { Button } from '@/components/ui/Button';
import { CloseButton } from '@/components/ui/CloseButton';
import { SixDigitInput } from '@/components/ui/SixDigitInput';
import { Text } from '@/components/ui/Text';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { getFriendlyErrorMessage } from '@/lib/errors';
import { joinQuizByCode } from '@/services/quiz';
import { type Colors, space } from '@/theme';

/** Join a quiz hosted from the website with the code on the screen (also opened by its QR code). */
export default function JoinQuizScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const params = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState(() =>
    /^[0-9]{6}$/.test(params.code ?? '') ? (params.code as string) : '',
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const join = async (value = code) => {
    if (value.length !== 6 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const game = await joinQuizByCode(value);
      router.replace({ pathname: '/quiz/[sessionId]', params: { sessionId: game.sessionId } });
    } catch (cause) {
      setError(getFriendlyErrorMessage(cause, "Couldn't join. Check the code and try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <CloseButton
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
        />
      </View>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <AccentIcon icon="game-controller" tone="green" size="lg" style={styles.centered} />
          <Text variant="title" accessibilityRole="header" style={styles.centered}>
            Join a live quiz
          </Text>
          <Text variant="body" color={colors.content.onBase.secondary} style={styles.centered}>
            Enter the code on the screen.
          </Text>
          <SixDigitInput
            value={code}
            onChangeText={(text) => {
              setCode(text);
              setError(null);
            }}
            onComplete={(value) => void join(value)}
            disabled={busy}
          />
          {error ? (
            <Text
              variant="bodySm"
              color={colors.border.danger.primary}
              accessibilityRole="alert"
              style={styles.centered}
            >
              {error}
            </Text>
          ) : null}
          <Button
            size="lg"
            onPress={() => void join()}
            loading={busy}
            disabled={busy || code.length !== 6}
          >
            Join
          </Button>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.surface.base.primary },
    flex: { flex: 1 },
    header: { flexDirection: 'row', justifyContent: 'flex-end', padding: space['400'] },
    content: { alignItems: 'stretch', gap: space['400'], padding: space['400'] },
    centered: { textAlign: 'center', alignSelf: 'center' },
  });
