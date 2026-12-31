import { View, type ViewProps } from 'react-native';
import { palette } from '../../theme/designTokens';
import type { SemanticAppearance } from '../../theme/designTokens';
import { useSemanticTheme } from '../../theme/SemanticThemeProvider';

export type SurfaceProps = ViewProps & {preserveLayout?: boolean; appearance?: SemanticAppearance};

export function Surface({appearance = 'legacy', ...props}: SurfaceProps) {
  return appearance === 'semantic' ? <SemanticSurface {...props} /> : legacySurface(props);
}

function legacySurface({ style, preserveLayout = false, ...props }: SurfaceProps) {
  return <View {...props} style={preserveLayout ? style : [{ backgroundColor: palette.white, borderWidth: 1, borderColor: palette.border, borderRadius: 14 }, style]} />;
}

function SemanticSurface({style, preserveLayout = false, ...props}: SurfaceProps) {
  const c = useSemanticTheme().colors;
  return <View {...props} style={[!preserveLayout && {borderWidth: 1, borderRadius: 14}, style,
    {backgroundColor: c['surface.default'], borderColor: c['border.subtle']}]} />;
}
