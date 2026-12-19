/** Shared visual vocabulary. Keep workflow states and chart series distinct. */
export const palette = {
  primary: '#2563EB',
  violet: '#4F46E5',
  white: '#FFFFFF',
  text: '#0F172A',
  textBody: '#334155',
  muted: '#64748B',
  subtle: '#94A3B8',
  background: '#F8FAFC',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  danger: '#DC2626',
  dangerStrong: '#BE123C',
  dangerBright: '#EF4444',
  success: '#16A34A',
  successBright: '#22C55E',
  warning: '#B45309',
  teal: '#0F766E',
  blueSoft: '#EFF6FF',
  violetSoft: '#EEF2FF',
  dangerSoft: '#FFF1F2',
  successSoft: '#ECFDF5',
  warningSoft: '#FFFBEB',
} as const;

export const controlTokens = {
  radius: 10,
  borderWidth: 1,
  fontSize: 13,
  iconSize: 18,
  sizes: {
    small: { minHeight: 34, paddingHorizontal: 10, paddingVertical: 6 },
    medium: { minHeight: 40, paddingHorizontal: 12, paddingVertical: 8 },
    large: { minHeight: 52, paddingHorizontal: 18, paddingVertical: 12 },
  },
  tones: {
    primary: { backgroundColor: palette.primary, borderColor: palette.primary, color: palette.white },
    secondary: { backgroundColor: palette.white, borderColor: palette.border, color: palette.textBody },
    ghost: { backgroundColor: 'transparent', borderColor: 'transparent', color: palette.primary },
    danger: { backgroundColor: palette.dangerSoft, borderColor: '#FDA4AF', color: palette.dangerStrong },
    success: { backgroundColor: palette.successSoft, borderColor: '#A7F3D0', color: palette.success },
    hold: { backgroundColor: palette.warningSoft, borderColor: '#FCD34D', color: palette.warning },
  },
} as const;

export type ControlTone = keyof typeof controlTokens.tones;
export type ControlSize = keyof typeof controlTokens.sizes;

export const fontTokens = {
  caption: 10, small: 11, bodySmall: 12, body: 13, bodyMedium: 14,
  bodyLarge: 16, heading: 18, headingLarge: 20, title: 24, display: 28, hero: 34,
} as const;
