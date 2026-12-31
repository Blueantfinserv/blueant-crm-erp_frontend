import type { MD3Theme } from 'react-native-paper';
import { legacyDarkPalette, legacyThemeValues, palette, resolveRenderTheme, resolveSemanticTheme, type SemanticTheme, type ThemeMode } from './designTokens';

/** Existing callers retain the old Paper appearance until their module opts in. */
export function resolvePaperTheme(light: MD3Theme, dark: MD3Theme, mode: ThemeMode, platform: string, appearance: 'legacy' | 'semantic' = 'legacy', legacyFiltered = true): MD3Theme {
  if (appearance === 'legacy') {
    if (mode !== 'dark' || platform === 'web') return light;
    return {...dark, colors: {...dark.colors,
      primary: legacyThemeValues.nativeDarkPrimary, secondary: legacyThemeValues.nativeDarkSecondary,
      surface: legacyDarkPalette.surface, surfaceVariant: legacyDarkPalette.surfaceRaised,
      background: legacyDarkPalette.page, onSurface: legacyDarkPalette.bodyText,
      onBackground: legacyDarkPalette.bodyText, outline: legacyDarkPalette.border,
    }};
  }
  return semanticPaperTheme(mode === 'dark' && !(platform === 'web' && legacyFiltered) ? dark : light,
    resolveRenderTheme(mode, platform, legacyFiltered));
}

export function semanticPaperTheme(base: MD3Theme, theme: SemanticTheme): MD3Theme {
  const c = theme.colors;
  const onAccent = theme.mode === 'dark' ? palette.text : c['text.onSolid'];
  return {...base, dark: theme.mode === 'dark', colors: {...base.colors,
    primary: c['brand.primary'], onPrimary: c['text.onSolid'], primaryContainer: c['state.selected'], onPrimaryContainer: c['text.primary'],
    secondary: c['accent.violet'], onSecondary: onAccent, secondaryContainer: c['surface.subtle'], onSecondaryContainer: c['text.primary'],
    tertiary: c['accent.teal'], onTertiary: onAccent, tertiaryContainer: c['surface.subtle'], onTertiaryContainer: c['text.primary'],
    background: c['background.canvas'], onBackground: c['text.primary'], surface: c['surface.default'], onSurface: c['text.primary'],
    surfaceVariant: c['surface.subtle'], onSurfaceVariant: c['text.secondary'], surfaceDisabled: c['state.disabledBackground'], onSurfaceDisabled: c['state.disabledText'],
    outline: c['border.control'], outlineVariant: c['border.subtle'], error: c['status.error.text'], onError: onAccent,
    errorContainer: c['status.error.background'], onErrorContainer: c['status.error.text'],
    inverseSurface: c['text.primary'], inverseOnSurface: c['surface.default'], inversePrimary: resolveSemanticTheme(theme.mode === 'dark' ? 'light' : 'dark').colors['status.info.text'],
    shadow: c['text.primary'], scrim: theme.effects.modalOverlay, backdrop: theme.effects.modalOverlay,
    elevation: {level0: 'transparent', level1: c['surface.default'], level2: c['surface.subtle'], level3: c['surface.subtle'], level4: c['surface.subtle'], level5: c['surface.subtle']},
  }};
}

export function webThemeVariables(mode: ThemeMode, legacyFiltered = true): Readonly<Record<string, string>> {
  return Object.fromEntries(Object.entries(resolveRenderTheme(mode, 'web', legacyFiltered).colors)
    .map(([role, value]) => [`--blueant-${role.replaceAll('.', '-')}`, value]));
}

export function webThemeVariableCss(mode: ThemeMode, legacyFiltered = true): string {
  return `:root { ${Object.entries(webThemeVariables(mode, legacyFiltered)).map(([key, value]) => `${key}: ${value};`).join(' ')} }`;
}
