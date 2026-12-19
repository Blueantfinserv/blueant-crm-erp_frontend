import { palette } from './designTokens';
export const colors = {
  primary: palette.primary,
  secondary: '#1E293B',
  background: palette.background,
  surface: palette.white,
  border: palette.border,
  success: palette.successBright,
  error: palette.dangerBright,
  muted: palette.muted,
  text: palette.text,
  subtle: palette.subtle,
  overlay: 'rgba(15, 23, 42, 0.72)',
} as const;
