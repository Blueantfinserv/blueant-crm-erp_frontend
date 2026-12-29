import { platformShadow } from '../theme/shadow';
import { Badge } from './ui/Badge';
import { palette, fontTokens } from '../theme/designTokens';
import { forwardRef } from 'react';
import { StyleSheet, Text, TextInputProps, View, ViewStyle } from 'react-native';
import { Input as TextInput } from './ui/Input';
import { theme } from '../theme/theme';
import { ValidationMessage } from './ValidationMessage';

type Props = TextInputProps & {
  label: string;
  error?: string;
  labelBadge?: string;
  containerStyle?: ViewStyle;
  compact?: boolean;
};

export const AuthInput = forwardRef<TextInput, Props>(function AuthInput({ label, labelBadge, error, style, containerStyle, compact = false, ...props }, ref) {
  return (
    <View style={[styles.block, compact && styles.compactBlock, containerStyle]}>
      <View style={[styles.labelRow, compact && styles.compactLabelRow]}>
        {labelBadge ? (
          <Badge preserveLayout style={styles.badge}>
            <Text style={styles.badgeText}>{labelBadge}</Text>
          </Badge>
        ) : null}
        <Text style={styles.label}>{label}</Text>
      </View>
      <TextInput preserveLayout
        ref={ref}
        placeholderTextColor={theme.colors.subtle}
        style={[styles.input, compact && styles.compactInput, error && styles.inputError, style]}
        accessibilityLabel={props.accessibilityLabel ?? label}
        accessibilityHint={props.accessibilityHint}
        {...props}
      />
      <ValidationMessage message={error} />
    </View>
  );
});

const styles = StyleSheet.create({
  block: { gap: 10 },
  compactBlock: { gap: 4 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  compactLabelRow: { gap: 7 },
  badge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(37, 99, 235, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: theme.colors.primary,
    fontSize: fontTokens.bodyMedium,
    fontWeight: '800',
  },
  label: { fontSize: fontTokens.bodyMedium, fontWeight: '700', color: theme.colors.secondary },
  input: {
      minHeight: 40,
      borderRadius: 16,
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.border,
      paddingHorizontal: 16,
      fontSize: 15,
      color: theme.colors.text,
      elevation: 1,
      ...platformShadow({ shadowColor: palette.text,
          shadowOpacity: 0.05,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 4 } })
  },
  compactInput: { minHeight: 36, borderRadius: 14, paddingHorizontal: 14, fontSize: fontTokens.bodyMedium },
  inputError: { borderColor: theme.colors.error },
});
