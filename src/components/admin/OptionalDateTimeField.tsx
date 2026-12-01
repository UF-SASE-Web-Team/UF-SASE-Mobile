import { StyleSheet, View } from 'react-native';
import { DateTimeField } from '@/components/admin/DateTimeField';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { useTheme } from '@/context/ThemeContext';
import { space } from '@/theme';

interface OptionalDateTimeFieldProps {
  label: string;
  value: Date | null;
  onChange: (value: Date | null) => void;
  /** The date picked when the officer adds one. */
  suggested: () => Date;
  /** Shown while no date is set, e.g. what happens without one. */
  emptyHint: string;
  /** Shown under the pickers once a date is set. */
  hint?: string;
  error?: string;
  disabled?: boolean;
}

/** A date and time that can be left out: an "Add" button until one is picked, then pickers with "Remove". */
export function OptionalDateTimeField({
  label,
  value,
  onChange,
  suggested,
  emptyHint,
  hint,
  error,
  disabled,
}: OptionalDateTimeFieldProps) {
  const { colors } = useTheme();

  if (!value) {
    return (
      <View style={styles.field}>
        <Text variant="bodyStrong">
          {label}
          <Text variant="bodySm" color={colors.content.onBase.secondary}>
            {'  '}Optional
          </Text>
        </Text>
        <Button
          size="sm"
          variant="outline"
          disabled={disabled}
          onPress={() => onChange(suggested())}
          accessibilityLabel={`Add ${label.toLowerCase()}`}
        >
          {`Add ${label}`}
        </Button>
        <Text variant="bodySm" color={colors.content.onBase.secondary}>
          {emptyHint}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.field}>
      <DateTimeField
        label={label}
        value={value}
        onChange={onChange}
        error={error}
        disabled={disabled}
      />
      {hint ? (
        <Text variant="bodySm" color={colors.content.onBase.secondary}>
          {hint}
        </Text>
      ) : null}
      <Button
        size="sm"
        variant="ghost"
        disabled={disabled}
        onPress={() => onChange(null)}
        accessibilityLabel={`Remove ${label.toLowerCase()}`}
      >
        {`Remove ${label}`}
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space['150'] },
});
