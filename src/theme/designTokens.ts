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

export type ThemeMode = 'light' | 'dark';
export type SemanticAppearance = 'legacy' | 'semantic';

// Canonical values remain in this file. The old facades export aliases to
// these values; keeping compatibility values does not create another palette.
export const legacyDarkPalette = {
  page: '#18365F', header: '#102D55', surface: '#204574', surfaceRaised: '#244A78',
  table: '#17365C', tableAlternate: '#1C3D66', border: '#41658F',
  heading: '#F1F6FF', bodyText: '#F1F6FF', mutedText: '#C1D2E8',
  scrollbarTrack: '#0D2744', scrollbarThumb: '#587694', scrollbarThumbHover: '#7899BB', overlayWash: '#123B70',
} as const;

export const legacyShellTokens = {
  topBarBackground: '#E8EEFF', topBarBorder: '#D0DCF6', topBarSurface: '#F6F8FF', topBarSurfaceBorder: '#D8E1F7',
  topBarAccent: 'rgba(37, 99, 235, 0.14)', topBarAccentBorder: 'rgba(37, 99, 235, 0.26)',
  sidebarBackground: '#E6EEFF', sidebarBorder: '#C6D4F5', sidebarSurface: palette.violetSoft, sidebarSurfaceBorder: '#C9D6F6',
  sidebarAccent: 'rgba(37, 99, 235, 0.12)', sidebarAccentBorder: 'rgba(37, 99, 235, 0.24)',
  topBlobPrimary: 'rgba(73, 130, 252, 0.17)', topBlobSecondary: 'rgba(73, 130, 252, 0.09)',
  sidebarBlobPrimary: 'rgba(214, 142, 255, 0.24)', sidebarBlobSecondary: 'rgba(178, 66, 243, 0.16)',
} as const;

export const legacyThemeValues = {
  secondary: '#1E293B', overlay: 'rgba(15, 23, 42, 0.72)',
  nativeDarkPrimary: '#60A5FA', nativeDarkSecondary: '#A78BFA',
  web: {
    rootFilter: 'invert(1) hue-rotate(180deg) saturate(.82) brightness(.98)',
    forcedTextSource: '#000000',
    selectBackground: '#132A46', selectBorder: '#3B5E85', selectText: '#E6F0FF',
    rootSelectBackground: '#0E2949', scrollbarTrack: '#E3EBF5', scrollbarThumb: '#9FB4CA', scrollbarHover: '#7F9CB9',
  },
} as const;

/** Scoped coordinator workspace metrics; colors reuse the canonical brand/navy roles. */
export const pcWorkspaceTokens = {
  sidebar: legacyDarkPalette.header,
  headingStart: legacyDarkPalette.header,
  headingEnd: legacyDarkPalette.page,
  spacing: [4, 8, 16, 24, 32],
  radius: 12,
  headerHeight: 64,
  sidebarWidth: 232,
  rowHeight: 48,
  tableMinWidth: {today: 1200, responses: 1320, tasks: 880},
} as const;

export const pcAmbientTokens = {
  blue: palette.primary,
  red: palette.dangerBright,
  highlight: palette.white,
  glass: 'rgba(255, 255, 255, 0.06)',
  glassBorder: 'rgba(255, 255, 255, 0.22)',
  foreground: palette.white,
} as const;

export const pcTableTokens = {
  text: '#000000',
  row: palette.white,
  alternate: '#F7F7F7',
  header: '#F1F1F1',
  divider: '#E5E5E5',
} as const;

const lightSemanticColors = {
  'brand.primary': palette.primary,
  'brand.primaryHover': '#1D4ED8',
  'brand.primaryPressed': '#1E40AF',
  'brand.accentRed': palette.danger,
  'accent.violet': palette.violet,
  'accent.teal': palette.teal,
  'background.canvas': palette.background,
  'surface.default': palette.white,
  'surface.subtle': '#F1F5F9',
  'text.primary': palette.text,
  'text.secondary': palette.textBody,
  'text.muted': palette.muted,
  'text.onSolid': palette.white,
  'border.subtle': palette.border,
  'border.default': palette.borderStrong,
  'border.control': palette.muted,
  'status.success.text': '#15803D',
  'status.success.background': palette.successSoft,
  'status.warning.text': palette.warning,
  'status.warning.background': palette.warningSoft,
  'status.error.text': palette.dangerStrong,
  'status.error.background': palette.dangerSoft,
  'status.info.text': palette.primary,
  'status.info.background': palette.blueSoft,
  'state.hover': '#F1F5F9',
  'state.selected': palette.blueSoft,
  'state.disabledText': palette.subtle,
  'state.disabledBackground': '#F1F5F9',
  'state.focusRing': palette.primary,
} as const;

export type SemanticColorRole = keyof typeof lightSemanticColors;
export type SemanticColors = Readonly<Record<SemanticColorRole, string>>;

const darkSemanticColors = {
  ...lightSemanticColors,
  'accent.violet': legacyThemeValues.nativeDarkSecondary,
  'accent.teal': '#5EEAD4',
  'background.canvas': legacyDarkPalette.page,
  'surface.default': legacyDarkPalette.surface,
  'surface.subtle': legacyDarkPalette.surfaceRaised,
  'text.primary': legacyDarkPalette.bodyText,
  'text.secondary': legacyDarkPalette.mutedText,
  'text.muted': legacyDarkPalette.mutedText,
  'border.subtle': legacyDarkPalette.border,
  'border.default': legacyDarkPalette.border,
  'border.control': legacyDarkPalette.scrollbarThumbHover,
  'status.success.text': '#86EFAC',
  'status.success.background': 'rgba(34, 197, 94, 0.12)',
  'status.warning.text': '#FCD34D',
  'status.warning.background': 'rgba(245, 158, 11, 0.12)',
  'status.error.text': '#FCA5A5',
  'status.error.background': 'rgba(239, 68, 68, 0.12)',
  'status.info.text': '#BFDBFE',
  'status.info.background': 'rgba(37, 99, 235, 0.12)',
  'state.hover': legacyDarkPalette.surfaceRaised,
  'state.selected': legacyDarkPalette.surfaceRaised,
  'state.disabledText': legacyDarkPalette.scrollbarThumbHover,
  'state.disabledBackground': legacyDarkPalette.table,
  'state.focusRing': legacyThemeValues.nativeDarkPrimary,
} as const satisfies SemanticColors;

export const semanticColors = Object.freeze({
  light: Object.freeze(lightSemanticColors), dark: Object.freeze(darkSemanticColors),
});

export const semanticEffects = Object.freeze({
  modalOverlay: 'rgba(15, 23, 42, 0.48)', chartFillAlpha: 0.12,
  focusRingWidth: 2, focusRingOffsetWeb: 2,
});

export type SemanticTheme = Readonly<{mode: ThemeMode; colors: SemanticColors; effects: typeof semanticEffects}>;
const semanticThemes: Record<ThemeMode, SemanticTheme> = {
  light: Object.freeze({mode: 'light', colors: semanticColors.light, effects: semanticEffects}),
  dark: Object.freeze({mode: 'dark', colors: semanticColors.dark, effects: semanticEffects}),
};

export function resolveSemanticTheme(mode: ThemeMode): SemanticTheme {
  if (mode !== 'light' && mode !== 'dark') throw new Error('Unknown theme mode.');
  return semanticThemes[mode];
}

/** Web compatibility sources are light because the legacy CSS does the inversion. */
export function resolveRenderTheme(mode: ThemeMode, platform: string, legacyFiltered = true): SemanticTheme {
  return resolveSemanticTheme(platform === 'web' && legacyFiltered ? 'light' : mode);
}
