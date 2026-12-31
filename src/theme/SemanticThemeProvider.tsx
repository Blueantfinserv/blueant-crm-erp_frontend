import { createContext, useContext, type PropsWithChildren } from 'react';
import { Platform } from 'react-native';
import { resolveRenderTheme, resolveSemanticTheme, type SemanticTheme, type ThemeMode } from './designTokens';

const SemanticThemeContext = createContext<SemanticTheme>(resolveSemanticTheme('light'));

/** No view/container is added. Unfiltered mode is for isolated, migrated roots only. */
export function SemanticThemeProvider({mode, webStrategy = 'legacy-filtered', children}: PropsWithChildren<{
  mode: ThemeMode; webStrategy?: 'legacy-filtered' | 'unfiltered';
}>) {
  return <SemanticThemeContext.Provider value={resolveRenderTheme(mode, Platform.OS, webStrategy === 'legacy-filtered')}>
    {children}
  </SemanticThemeContext.Provider>;
}

export function useSemanticTheme(): SemanticTheme {
  return useContext(SemanticThemeContext);
}
