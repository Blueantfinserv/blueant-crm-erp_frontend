import { Text, View, type ViewProps } from 'react-native';
import { controlTokens, type ControlTone } from '../../theme/designTokens';

export function Badge({ tone = 'secondary', label, preserveLayout = false, style, children, ...props }: ViewProps & {
  tone?: ControlTone; label?: string; preserveLayout?: boolean;
}) {
  const colors = controlTokens.tones[tone];
  return <View {...props} style={preserveLayout ? style : [{ alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4,
    borderWidth: 1, borderColor: colors.borderColor, backgroundColor: colors.backgroundColor }, style]}>
    {children ?? <Text style={{ color: colors.color, fontSize: 11, fontWeight: '700' }}>{label}</Text>}
  </View>;
}
