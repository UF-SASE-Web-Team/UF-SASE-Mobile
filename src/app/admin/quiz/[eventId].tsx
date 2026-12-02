import React from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { QuizQuestionEditor } from '@/components/admin/QuizQuestionEditor';
import { BackButton } from '@/components/ui/BackButton';
import { Button } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/ErrorState';
import { Input } from '@/components/ui/Input';
import { LoadingState } from '@/components/ui/LoadingState';
import { Text } from '@/components/ui/Text';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { useQuizEditor } from '@/hooks/useQuizEditor';
import { QUIZ_LIMITS } from '@/lib/quizDraft';
import { type Colors, space } from '@/theme';

/** Write the live quiz for a GBM. It's hosted from the website's /live page. */
export default function AdminQuizPage() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const editor = useQuizEditor(eventId);
  const disabled = Boolean(editor.busy);

  const save = async () => {
    if (await editor.save()) {
      Alert.alert(
        'Quiz saved',
        'To host it, open ufsase.com/live on the projector and tap "Host on the website" here.',
      );
    }
  };

  const confirmDelete = () =>
    Alert.alert('Delete quiz?', 'This removes every question. It cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (await editor.remove()) router.back();
        },
      },
    ]);

  const header = (
    <View style={styles.header}>
      <BackButton fallbackRoute="/admin" />
      <Text variant="title" style={styles.flex} accessibilityRole="header" numberOfLines={1}>
        Live Quiz
      </Text>
      {editor.questions ? (
        <Button
          size="sm"
          onPress={save}
          loading={editor.busy === 'save'}
          disabled={disabled}
          accessibilityLabel="Save quiz"
        >
          Save
        </Button>
      ) : null}
    </View>
  );

  if (editor.loadError) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        {header}
        <ErrorState error={editor.loadError} title="Couldn't load the quiz" />
      </SafeAreaView>
    );
  }

  if (!editor.questions) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        {header}
        <LoadingState />
      </SafeAreaView>
    );
  }

  const questions = editor.questions;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {header}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <FlatList
          data={questions}
          keyExtractor={(question) => question.key}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          ItemSeparatorComponent={() => <View style={styles.gap} />}
          ListHeaderComponent={
            <View style={styles.intro}>
              <Text variant="bodySm" color={colors.content.onBase.secondary}>
                Checked-in members answer in the app while you host on the projector from
                ufsase.com/live (sign it in with &quot;Host on the website&quot;). Faster correct
                answers score more. SASE points aren&apos;t affected.
              </Text>
              <Input
                accessibilityLabel="Quiz title"
                placeholder="Quiz title"
                value={editor.title}
                onChangeText={editor.changeTitle}
                editable={!disabled}
                maxLength={QUIZ_LIMITS.title}
                error={editor.errors.title}
              />
              {editor.errors.title ? (
                <Text variant="bodySm" color={colors.border.danger.primary}>
                  {editor.errors.title}
                </Text>
              ) : null}
            </View>
          }
          renderItem={({ item, index }) => (
            <QuizQuestionEditor
              index={index}
              total={questions.length}
              question={item}
              error={editor.errors[`q${index}`]}
              disabled={disabled}
              onChangePrompt={(text) => editor.changePrompt(index, text)}
              onChangeOption={(option, text) => editor.changeOption(index, option, text)}
              onAddOption={() => editor.addOption(index)}
              onRemoveOption={(option) => editor.removeOption(index, option)}
              onMarkCorrect={(option) => editor.markCorrect(index, option)}
              onChangeTimeLimit={(seconds) => editor.changeTimeLimit(index, seconds)}
              onChangePoints={(multiplier) => editor.changePoints(index, multiplier)}
              onChangeExplanation={(text) => editor.changeExplanation(index, text)}
              onMove={(direction) => editor.moveQuestion(index, direction)}
              onRemove={() => editor.removeQuestion(index)}
            />
          )}
          ListFooterComponent={
            <View style={styles.footer}>
              {questions.length < QUIZ_LIMITS.maxQuestions ? (
                <Button variant="secondary" onPress={editor.addQuestion} disabled={disabled}>
                  Add question
                </Button>
              ) : null}
              {editor.exists ? (
                <Button variant="outline" onPress={() => router.push('/admin/host')}>
                  Host on the website
                </Button>
              ) : null}
              {editor.saveError ? (
                <Text
                  variant="bodySm"
                  accessibilityRole="alert"
                  color={colors.border.danger.primary}
                >
                  {editor.saveError}
                </Text>
              ) : null}
              {editor.exists ? (
                <Button
                  variant="danger"
                  onPress={confirmDelete}
                  loading={editor.busy === 'delete'}
                  disabled={disabled}
                >
                  Delete Quiz
                </Button>
              ) : null}
            </View>
          }
        />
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
      paddingVertical: space['300'],
    },
    content: { paddingHorizontal: space['400'], paddingBottom: space['1200'] },
    intro: { gap: space['300'], paddingBottom: space['400'] },
    gap: { height: space['300'] },
    footer: { gap: space['400'], paddingTop: space['500'] },
  });
