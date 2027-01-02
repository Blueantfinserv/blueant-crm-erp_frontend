import { createContext, useContext, useMemo, type PropsWithChildren } from 'react';
import { useWindowDimensions } from 'react-native';
import { useAppTheme } from './ThemeProvider';
import { SemanticThemeProvider } from './SemanticThemeProvider';
import { resolveSemanticTheme } from './designTokens';
import { pcWorkspaceStyles } from './pcWorkspaceStyles';

const PcWorkspace = createContext(false);
export function PcWorkspaceTheme({children}: PropsWithChildren) {
  const {mode} = useAppTheme();
  return <PcWorkspace.Provider value><SemanticThemeProvider mode={mode} webStrategy="unfiltered">{children}</SemanticThemeProvider></PcWorkspace.Provider>;
}
export function usePcWorkspaceStyles<T extends Record<string, object>>(base: T) {
  const enabled = useContext(PcWorkspace);
  const {mode} = useAppTheme();
  const {width} = useWindowDimensions();
  const theme = resolveSemanticTheme(mode);
  const styles = useMemo(() => enabled ? pcWorkspaceStyles(base, theme, width) : base, [base, theme, width, enabled]);
  return {styles, enabled, theme, c: theme.colors, appearance: enabled ? 'semantic' as const : 'legacy' as const};
}
