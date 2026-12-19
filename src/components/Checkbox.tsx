import { fontTokens } from '../theme/designTokens';
import { StyleSheet, Text, View } from 'react-native';
import { Button as Pressable } from './ui/Button';
import { theme } from '../theme/theme';

type Props = { label: string; value: boolean; onValueChange: (value: boolean) => void };

export function Checkbox({ label, value, onValueChange }: Props) {
  return (
    <Pressable preserveLayout
      onPress={() => onValueChange(!value)}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      style={styles.row}
    >
      <View style={[styles.box, value && styles.boxChecked]}>
        {value ? <Text style={styles.check}>{'\u2713'}</Text> : null}
      </View>
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center' },
  boxChecked: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  check: { color: theme.colors.surface, fontSize: fontTokens.body, fontWeight: '900', lineHeight: 14 },
  label: { color: theme.colors.secondary, fontSize: fontTokens.bodyMedium, fontWeight: '500' },
});
