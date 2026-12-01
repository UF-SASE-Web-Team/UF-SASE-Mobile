import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { Text } from '@/components/ui/Text';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { useAdminPrograms } from '@/hooks/useAdminPrograms';
import { applicationStatus, type ApplicationState } from '@/lib/programApplication';
import { type Colors, borderWidth, iconSize, radius, space } from '@/theme';

/** Officer Tools' Applications tab: every program and where its application stands. */
export function AdminProgramList() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { programs, loading, error, refreshing, refresh } = useAdminPrograms();
  const names = new Map(programs.map((program) => [program.id, program.name]));

  const stateColor = (state: ApplicationState) =>
    state === 'open' ? colors.content.accent.secondary : colors.content.onBase.secondary;

  return (
    <>
      {loading ? (
        <LoadingState />
      ) : (
        <FlatList
          data={programs}
          keyExtractor={(program) => program.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor={colors.surface.saseBlue.primary}
            />
          }
          ItemSeparatorComponent={() => <View style={styles.rowGap} />}
          ListHeaderComponent={
            <Text variant="bodySm" color={colors.content.onBase.secondary} style={styles.intro}>
              Open programs show on Home under Open Applications until they close.
            </Text>
          }
          renderItem={({ item }) => {
            const status = applicationStatus(item);
            const parent = item.parent_id ? names.get(item.parent_id) : null;
            return (
              <Pressable
                style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                onPress={() =>
                  router.push({ pathname: '/admin/programs/[id]', params: { id: item.id } })
                }
                accessibilityRole="button"
                accessibilityLabel={`${item.name}, ${status.label}`}
              >
                <View style={styles.rowText}>
                  <Text variant="bodyStrong" numberOfLines={1}>
                    {item.name}
                  </Text>
                  {parent ? (
                    <Text variant="bodySm" color={colors.content.onBase.secondary}>
                      {parent}
                    </Text>
                  ) : null}
                  <Text variant="bodySmStrong" color={stateColor(status.state)}>
                    {status.label}
                  </Text>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={iconSize.sm}
                  color={colors.content.onBase.secondary}
                />
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon={error ? 'cloud-offline-outline' : 'people-outline'}
              tone={error ? 'orange' : 'blue'}
              message={error ?? 'No programs yet.'}
              actionLabel={error ? 'Try again' : undefined}
              onAction={error ? refresh : undefined}
            />
          }
        />
      )}
    </>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    listContent: { paddingHorizontal: space['400'], paddingBottom: space['1200'] },
    intro: { paddingBottom: space['300'] },
    rowGap: { height: space['200'] },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space['300'],
      padding: space['400'],
      borderRadius: radius.md,
      borderWidth: borderWidth.sm,
      borderColor: colors.border.base.subtle,
      backgroundColor: colors.surface.base.secondary,
    },
    rowPressed: { opacity: 0.75 },
    rowText: { flex: 1, gap: space['050'] },
  });
