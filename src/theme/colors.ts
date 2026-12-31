import { legacyThemeValues, palette } from './designTokens';
export const colors = {
  primary: palette.primary,
  secondary: legacyThemeValues.secondary,
  background: palette.background,
  surface: palette.white,
  border: palette.border,
  success: palette.successBright,
  error: palette.dangerBright,
  muted: palette.muted,
  text: palette.text,
  subtle: palette.subtle,
  overlay: legacyThemeValues.overlay,
} as const;
