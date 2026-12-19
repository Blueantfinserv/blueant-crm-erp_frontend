import { View, type ViewProps } from 'react-native';
import { palette } from '../../theme/designTokens';

export function Surface({ style, preserveLayout = false, ...props }: ViewProps & { preserveLayout?: boolean }) {
  return <View {...props} style={preserveLayout ? style : [{ backgroundColor: palette.white, borderWidth: 1, borderColor: palette.border, borderRadius: 14 }, style]} />;
}
