import { useState } from 'react';
import { RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AdminEventRow } from '@/components/admin/AdminEventRow';
import { AdminProgramList } from '@/components/admin/AdminProgramList';
import { BackButton } from '@/components/ui/BackButton';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Text } from '@/components/ui/Text';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { useAdminEvents } from '@/hooks/useAdminEvents';
import { type Colors, space } from '@/theme';

type Tab = 'events' | 'applications';

const TABS = [
  { value: 'events', label: 'Events' },
  { value: 'applications', label: 'Applications' },
] as const;

/** Officer Tools: events (with their photo folders) and program applications, one tab each. */
export default function OfficerToolsPage() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const styles = useThemedStyles(createStyles);
  const [tab, setTab] = useState<Tab>(params.tab === 'applications' ? 'applications' : 'events');

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <BackButton fallbackRoute="/" />
        <Text variant="title" style={styles.headerTitle} accessibilityRole="header">
          Officer Tools
        </Text>
        {tab === 'events' ? (
          <Button
            size="sm"
            onPress={() => router.push('/admin/events/new')}
            accessibilityLabel="New event"
          >
            New Event
          </Button>
        ) : null}
      </View>
      <View style={styles.tabs}>
        <SegmentedControl options={TABS} value={tab} onChange={setTab} accessibilityRole="tab" />
        <Button
          variant="secondary"
          onPress={() => router.push('/admin/host')}
          accessibilityLabel="Host a live quiz on the website"
          style={styles.hostQuiz}
        >
          Host Quiz on Website
        </Button>
      </View>

      {tab === 'events' ? <EventsTab /> : <AdminProgramList />}
    </SafeAreaView>
  );
}

function EventsTab() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { upcoming, past, loading, error, refreshing, refresh } = useAdminEvents();

  const sections = [
    { title: 'Upcoming', data: upcoming },
    { title: 'Past', data: past },
  ].filter((section) => section.data.length > 0);

  if (loading) return <LoadingState />;

  return (
    <SectionList
      sections={sections}
      keyExtractor={(item) => item.id}
      contentContainerStyle={styles.listContent}
      stickySectionHeadersEnabled={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refresh}
          tintColor={colors.surface.saseBlue.primary}
        />
      }
      ItemSeparatorComponent={() => <View style={styles.rowGap} />}
      renderSectionHeader={({ section }) => (
        <Text variant="bodyStrong" style={styles.sectionTitle} accessibilityRole="header">
          {section.title}
        </Text>
      )}
      renderItem={({ item }) => (
        <AdminEventRow
          event={item}
          onPress={() => router.push({ pathname: '/admin/events/[id]', params: { id: item.id } })}
        />
      )}
      ListEmptyComponent={
        <EmptyState
          icon={error ? 'cloud-offline-outline' : 'calendar-outline'}
          tone={error ? 'orange' : 'blue'}
          message={error ?? 'No events yet. Create the first one.'}
          actionLabel={error ? 'Try again' : 'New event'}
          onAction={error ? refresh : () => router.push('/admin/events/new')}
        />
      }
    />
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.surface.base.primary },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space['300'],
      paddingHorizontal: space['400'],
      paddingTop: space['300'],
      paddingBottom: space['300'],
    },
    headerTitle: { flex: 1, color: colors.content.onBase.primary },
    tabs: { paddingHorizontal: space['400'], paddingBottom: space['300'], gap: space['300'] },
    hostQuiz: { alignSelf: 'stretch' },
    listContent: { paddingHorizontal: space['400'], paddingBottom: space['1200'] },
    sectionTitle: {
      color: colors.content.onBase.secondary,
      paddingTop: space['300'],
      paddingBottom: space['200'],
    },
    rowGap: { height: space['200'] },
  });
