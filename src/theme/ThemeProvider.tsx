import { PropsWithChildren, createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { legacyDarkPalette as darkPalette, legacyThemeValues, palette, resolveRenderTheme, type SemanticTheme, type ThemeMode } from './designTokens';
import { SemanticThemeProvider } from './SemanticThemeProvider';
import { webThemeVariableCss } from './themeAdapters';

export type AppThemeMode = ThemeMode;

// Dark surfaces deliberately stay navy rather than true black, so tables and
// panels retain depth while the existing blue/purple/green/amber accents stay recognisable.
export { darkPalette };

type AppThemeContextValue = {
  mode: AppThemeMode;
  isDark: boolean;
  ready: boolean;
  semanticTheme: SemanticTheme;
  setMode: (mode: AppThemeMode) => void;
  toggleMode: () => void;
};

const THEME_PREFERENCE_KEY = 'blueant.themeMode';
const AppThemeContext = createContext<AppThemeContextValue | null>(null);

const readWebPreference = (): AppThemeMode | null => {
  try {
    if (typeof window === 'undefined') return null;
    const stored = window.localStorage.getItem(THEME_PREFERENCE_KEY);
    return stored === 'dark' || stored === 'light' ? stored : null;
  } catch {
    return null;
  }
};

const persistPreference = async (mode: AppThemeMode) => {
  if (Platform.OS === 'web') {
    try {
      window.localStorage.setItem(THEME_PREFERENCE_KEY, mode);
    } catch {
      // A blocked browser storage should not prevent switching the visible theme.
    }
    return;
  }

  await SecureStore.setItemAsync(THEME_PREFERENCE_KEY, mode);
};

// Full navy dialog surfaces apply only to the dark app theme.
const pcPopupSurface = 'html[data-blueant-theme="dark"] #blueant-pc-workflow-modal';

function WebDarkModeStyles({ enabled }: { enabled: boolean }) {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;

    document.documentElement.dataset.blueantTheme = enabled ? 'dark' : 'light';
    let style = document.getElementById('blueant-dark-theme-adaptation') as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement('style');
      style.id = 'blueant-dark-theme-adaptation';
      document.head.appendChild(style);
    }

    style.textContent = `${webThemeVariableCss(enabled ? 'dark' : 'light', true)}
      html[data-blueant-theme="dark"], html[data-blueant-theme="dark"] body {
        background: ${darkPalette.page};
        color-scheme: dark;
      }
      html[data-blueant-theme="dark"] #root {
        min-height: 100vh;
        background: ${darkPalette.page};
        /* Full inversion preserves foreground/background contrast for the app's
           existing light-mode pairs, while the hue adjustment retains brand accents. */
        filter: ${legacyThemeValues.web.rootFilter};
        transition: filter 180ms ease, background-color 180ms ease;
        isolation: isolate;
      }
      /* Do not put a screen-wide blue wash over the app. It flattens cards and
         table rows; the transformed source colours already provide the deep,
         crisp navy contrast used by the approved Verified Meetings reference. */
      html[data-blueant-theme="dark"] #root img {
        filter: invert(1) hue-rotate(180deg);
      }
      /* The header logo is a brand asset, not a dark-theme surface. Reverse
         the root transformation so its supplied cyan/pink artwork is exact. */
      html[data-blueant-theme="dark"] #blueant-app-logo {
        filter: brightness(1.020408) saturate(1.219512) hue-rotate(180deg) invert(1) !important;
      }
      /* The PC coordinator workspace has its own dark palette and must not be
         recolored by the legacy whole-app inversion. */
      html[data-blueant-theme="dark"] #root:has(#blueant-pc-root) {
        filter: none;
        background: #070F1D;
      }
      html[data-blueant-theme="dark"] #root:has(#blueant-pc-root) img {
        filter: none;
      }
      html[data-blueant-theme="dark"] #root:has(#blueant-pc-root) #blueant-pc-root *,
      html[data-blueant-theme="dark"] #root:has(#blueant-pc-root) #blueant-pc-root {
        color: #FFFFFF !important;
      }
      /* Keep the splash palette intentional rather than washing it out through
         the app-wide adaptation. */
      html[data-blueant-theme="dark"] #blueant-splash {
        filter: invert(1) hue-rotate(180deg) saturate(1.22) brightness(1.02);
      }
      /* Authentication remains in its approved original visual design. */
      html[data-blueant-theme="dark"] #blueant-login {
        /* This selector is intentionally empty on its own: the parent root is
           opted out below, so the login palette stays exactly as designed. */
      }
      /* Login is a light, branded experience—not an authenticated dark-mode
         surface.  Do not transform it or put the navy wash over it. */
      html[data-blueant-theme="dark"] #root:has(#blueant-login) {
        filter: none;
        background: transparent;
      }
      html[data-blueant-theme="dark"] body:has(#blueant-login)::after {
        display: none;
      }
      /* Modal cards are portals, so only their visual card gets adapted. This
         avoids applying a filter to the fixed portal container itself. */
      html[data-blueant-theme="dark"] #blueant-workflow-modal {
        filter: ${legacyThemeValues.web.rootFilter};
        position: relative;
        isolation: isolate;
      }
      html[data-blueant-theme="dark"] #blueant-workflow-modal::after {
        content: '';
        position: absolute;
        inset: 0;
        z-index: 2147483000;
        pointer-events: none;
        background: ${darkPalette.surface};
        mix-blend-mode: screen;
        opacity: .94;
      }
      /* The modal's inverted dark surface can mute the light-mode source
         colours used by its dense detail grids. Use a black source colour so
         the parent inversion renders every text label and value in crisp
         high-contrast white. */
      html[data-blueant-theme="dark"] #blueant-workflow-modal * {
        color: ${legacyThemeValues.web.forcedTextSource} !important;
      }
      /* The blue screen overlay is composited after the modal conversion, so
         simply using a black source colour resolves to pale blue. Counter the
         modal conversion on text nodes: their supplied white then remains
         white after both the filter and overlay have been composited. */
      html[data-blueant-theme="dark"] #blueant-workflow-modal [style*="color"] {
        color: ${palette.white} !important;
        filter: brightness(1.020408) saturate(1.219512) hue-rotate(180deg) invert(1) !important;
      }
      html[data-blueant-theme="dark"] #blueant-workflow-modal img {
        filter: invert(1) hue-rotate(180deg);
      }
      /* Header menus are rendered in portals, outside #root. Give those
         surfaces the same crisp navy conversion as the authenticated shell. */
      html[data-blueant-theme="dark"] #blueant-navigation-menu,
      html[data-blueant-theme="dark"] #blueant-profile-card {
        filter: ${legacyThemeValues.web.rootFilter};
      }
      /* Native browser selects do not inherit a parent filter consistently.
         Counter-filter the control itself, then provide explicit dark values. */
      html[data-blueant-theme="dark"] #blueant-workflow-modal select {
        filter: invert(1) hue-rotate(180deg) saturate(1.22) brightness(1.02);
        background-color: ${legacyThemeValues.web.selectBackground} !important;
        border-color: ${legacyThemeValues.web.selectBorder} !important;
        color: ${legacyThemeValues.web.selectText} !important;
      }
      html[data-blueant-theme="dark"] #blueant-workflow-modal select option {
        background-color: ${legacyThemeValues.web.selectBackground};
        color: ${legacyThemeValues.web.selectText};
      }
      /* PC meeting dialogs use the explicit BLUEant dark palette rather than
         the legacy inversion used by older workflow dialogs. */
      ${pcPopupSurface} {
        filter: none !important;
        isolation: isolate;
        background-color: #0B1728 !important;
        border-color: #29415F !important;
        border-radius: 24px !important;
        box-shadow: 0 28px 86px rgba(0, 0, 0, .66), 0 0 0 1px rgba(125, 165, 230, .16), 0 0 48px rgba(37, 99, 235, .12) !important;
        color: #FFFFFF !important;
      }
      ${pcPopupSurface} * {
        color: #FFFFFF !important;
      }
      ${pcPopupSurface} div:not([role="button"]):not([role="checkbox"]):not([role="radio"]):not([role="switch"]) {
        background-color: #10233D !important;
        border-color: #29415F !important;
      }
      ${pcPopupSurface} #blueant-pc-pending-sidebar {
        background-color: #F3F6FC !important;
        border-color: #D7E5FC !important;
      }
      ${pcPopupSurface} #blueant-pc-pending-sidebar *,
      ${pcPopupSurface} #blueant-pc-pending-sidebar *::before,
      ${pcPopupSurface} #blueant-pc-pending-sidebar *::after {
        color: #172B50 !important;
      }
      ${pcPopupSurface} #blueant-pc-pending-sidebar div:not([role="button"]):not([role="link"]) {
        background-color: transparent !important;
        border-color: rgba(180,198,229,.72) !important;
      }
      ${pcPopupSurface} #blueant-pc-pending-sidebar #blueant-pc-sidebar-info-card,
      ${pcPopupSurface} #blueant-pc-pending-sidebar #blueant-pc-sidebar-location-card {
        background-color: #FFFFFF !important;
        border-color: rgba(180,198,229,.72) !important;
      }
      ${pcPopupSurface} #blueant-pc-pending-sidebar [role="link"] {
        background-color: #F8FAFF !important;
        border-color: #C8DFFA !important;
      }
      ${pcPopupSurface} #blueant-pc-popup-header {
        background-color: #0B1E44 !important;
      }
      ${pcPopupSurface} #blueant-pc-popup-heading-copy,
      ${pcPopupSurface} #blueant-pc-popup-heading-copy *,
      ${pcPopupSurface} #blueant-pc-popup-close *,
      ${pcPopupSurface} :is(#blueant-pc-mobile-verification, #blueant-pc-lead-history-body) [aria-label^="Toggle details:"] * {
        background-color: transparent !important;
      }
      ${pcPopupSurface} #blueant-pc-popup-close {
        background-color: rgba(255,255,255,.12) !important;
      }
      ${pcPopupSurface} [aria-label^="Toggle details:"] {
        background-color: #162E4F !important;
      }
      ${pcPopupSurface} #blueant-pc-lead-history-body [aria-label^="History badge:"] {
        background-color: #493617 !important;
      }
      ${pcPopupSurface} #blueant-pc-lead-history-body [aria-label="History badge: Verified"] {
        background-color: #1A3A61 !important;
      }
      ${pcPopupSurface} #blueant-pc-lead-history-body [aria-label="History badge: Conducted"] {
        background-color: #123D30 !important;
      }
      ${pcPopupSurface} #blueant-pc-lead-history-body [aria-label="History badge: Not Conducted"],
      ${pcPopupSurface} #blueant-pc-lead-history-body [aria-label="History badge: Not Verified"] {
        background-color: #45212A !important;
      }
      ${pcPopupSurface} #blueant-pc-lead-history-body [aria-label^="History tag:"] {
        background-color: #1B3155 !important;
      }
      ${pcPopupSurface} #blueant-pc-lead-history-body [aria-label^="History tag:"] *,
      ${pcPopupSurface} #blueant-pc-lead-history-body [aria-label="Meeting remarks"] * {
        background-color: transparent !important;
      }
      ${pcPopupSurface} #blueant-pc-lead-history-body [aria-label="Meeting remarks"] {
        background-color: #1C2D45 !important;
      }
      ${pcPopupSurface} #blueant-pc-lead-history-body [aria-label="Open lead live location in Google Maps"] {
        background-color: #0F766E !important;
      }
      ${pcPopupSurface} #blueant-pc-lead-history-body [aria-label="Open lead live location in Google Maps"] * {
        background-color: transparent !important;
      }
      ${pcPopupSurface} #blueant-pc-meeting-heading-copy,
      ${pcPopupSurface} #blueant-pc-meeting-heading-copy * {
        background-color: transparent !important;
        border-color: transparent !important;
      }
      ${pcPopupSurface} #blueant-pc-response-header {
        background-color: #0B1E44 !important;
        border-bottom-color: rgba(125, 165, 230, .3) !important;
      }
      ${pcPopupSurface} #blueant-pc-response-heading,
      ${pcPopupSurface} #blueant-pc-response-heading *,
      ${pcPopupSurface} #blueant-pc-response-body,
      ${pcPopupSurface} #blueant-pc-response-body div:not([role="button"]) {
        background-color: transparent !important;
      }
      ${pcPopupSurface} #blueant-pc-response-body div[style*="border-radius"] {
        background-color: rgba(16, 35, 61, .72) !important;
        border-color: rgba(148, 183, 231, .25) !important;
      }
      ${pcPopupSurface} #blueant-pc-sidebar-info-card,
      ${pcPopupSurface} #blueant-pc-sidebar-location-card {
        background-color: transparent !important;
        border-color: rgba(148, 183, 231, .28) !important;
      }
      ${pcPopupSurface} #blueant-pc-sidebar-cards,
      ${pcPopupSurface} #blueant-pc-sidebar-cards *:not([role="button"]):not([role="link"]) {
        background-color: transparent !important;
      }
      ${pcPopupSurface} #blueant-pc-sidebar-info-card *:not([role="button"]):not([role="link"]),
      ${pcPopupSurface} #blueant-pc-sidebar-location-card *:not([role="button"]):not([role="link"]) {
        background-color: transparent !important;
      }
      ${pcPopupSurface} [aria-label="Hold verification"] {
        background-color: #493617 !important;
        border-color: #A1752E !important;
      }
      ${pcPopupSurface} [aria-label="Not Verify"] {
        background-color: #45212A !important;
        border-color: #7E3344 !important;
      }
      ${pcPopupSurface} [aria-label="Verify"],
      ${pcPopupSurface} [aria-label="Verify Visit"],
      ${pcPopupSurface} [aria-label="Verify Meeting"] {
        background-color: #2563EB !important;
        border: 1px solid #74A7FF !important;
      }
      ${pcPopupSurface} [aria-label="Hold verification"],
      ${pcPopupSurface} [aria-label="Not Verify"],
      ${pcPopupSurface} [aria-label="Verify"],
      ${pcPopupSurface} [aria-label="Verify Visit"],
      ${pcPopupSurface} [aria-label="Verify Meeting"],
      ${pcPopupSurface} [aria-label="Hold verification"] *,
      ${pcPopupSurface} [aria-label="Not Verify"] *,
      ${pcPopupSurface} [aria-label="Verify"] *,
      ${pcPopupSurface} [aria-label="Verify Visit"] *,
      ${pcPopupSurface} [aria-label="Verify Meeting"] * {
        -webkit-user-select: none !important;
        user-select: none !important;
      }
      ${pcPopupSurface} [aria-label="Hold verification"] span,
      ${pcPopupSurface} [aria-label="Not Verify"] span,
      ${pcPopupSurface} [aria-label="Verify"] span,
      ${pcPopupSurface} [aria-label="Verify Visit"] span,
      ${pcPopupSurface} [aria-label="Verify Meeting"] span {
        background-color: transparent !important;
      }
      ${pcPopupSurface} [aria-label="Hold verification"] div,
      ${pcPopupSurface} [aria-label="Not Verify"] div,
      ${pcPopupSurface} [aria-label="Verify"] div,
      ${pcPopupSurface} [aria-label="Verify Visit"] div,
      ${pcPopupSurface} [aria-label="Verify Meeting"] div {
        background-color: transparent !important;
        border-color: transparent !important;
      }
      ${pcPopupSurface} [aria-label="Hold verification"] *::selection,
      ${pcPopupSurface} [aria-label="Not Verify"] *::selection,
      ${pcPopupSurface} [aria-label="Verify"] *::selection,
      ${pcPopupSurface} [aria-label="Verify Visit"] *::selection,
      ${pcPopupSurface} [aria-label="Verify Meeting"] *::selection {
        background-color: transparent !important;
      }
      ${pcPopupSurface} #blueant-pc-hold-label {
        background-color: #493617 !important;
        color: #FFFFFF !important;
      }
      ${pcPopupSurface} #blueant-pc-reject-label {
        background-color: #45212A !important;
        color: #FFFFFF !important;
      }
      ${pcPopupSurface} #blueant-pc-verify-label {
        background-color: #2563EB !important;
        color: #FFFFFF !important;
      }
      ${pcPopupSurface} #blueant-pc-verify-action-content,
      ${pcPopupSurface} #blueant-pc-verify-action-content *:not(#blueant-pc-verify-label) {
        background-color: transparent !important;
        border-color: transparent !important;
      }
      ${pcPopupSurface} #blueant-pc-hold-label,
      ${pcPopupSurface} #blueant-pc-reject-label,
      ${pcPopupSurface} #blueant-pc-verify-label {
        -webkit-user-select: none !important;
        user-select: none !important;
      }
      ${pcPopupSurface} input,
      ${pcPopupSurface} textarea,
      ${pcPopupSurface} select {
        filter: none !important;
        background-color: #10233D !important;
        border-color: #355275 !important;
        color: #FFFFFF !important;
      }
      ${pcPopupSurface} input::placeholder,
      ${pcPopupSurface} textarea::placeholder {
        color: #FFFFFF !important;
        opacity: .8;
      }
      ${pcPopupSurface} select option {
        background-color: #10233D;
        color: #FFFFFF;
      }
      html[data-blueant-theme="dark"] #blueant-pc-calendar-modal {
        background-color: #0D1B2E !important;
        border-color: #355275 !important;
        color: #FFFFFF !important;
      }
      html[data-blueant-theme="dark"] #blueant-pc-calendar-modal * {
        color: #FFFFFF !important;
      }
      html[data-blueant-theme="dark"] #blueant-sales-meeting-form select {
        filter: invert(1) hue-rotate(180deg) saturate(1.22) brightness(1.02);
        background-color: ${legacyThemeValues.web.selectBackground} !important;
        border-color: ${legacyThemeValues.web.selectBorder} !important;
        color: ${legacyThemeValues.web.selectText} !important;
      }
      html[data-blueant-theme="dark"] #blueant-sales-meeting-form select option {
        background-color: ${legacyThemeValues.web.selectBackground};
        color: ${legacyThemeValues.web.selectText};
      }
      /* Browser selects do not reliably inherit the transformed React Native
         view. Counter the parent conversion and supply deliberate navy values. */
      html[data-blueant-theme="dark"] #root select {
        filter: brightness(1.020408) saturate(1.219512) hue-rotate(180deg) invert(1) !important;
        background-color: ${legacyThemeValues.web.rootSelectBackground} !important;
        border-color: ${darkPalette.border} !important;
        color: ${darkPalette.bodyText} !important;
      }
      html[data-blueant-theme="dark"] #root select option {
        background-color: ${legacyThemeValues.web.rootSelectBackground};
        color: ${darkPalette.bodyText};
      }
      html[data-blueant-theme="dark"] #root:has(#blueant-pc-root) select {
        filter: none !important;
        background-color: #10233D !important;
        border-color: #355275 !important;
        color: #FFFFFF !important;
      }
      html[data-blueant-theme="dark"] #root:has(#blueant-pc-root) select option {
        background-color: #10233D;
        color: #FFFFFF;
      }
      html[data-blueant-theme="dark"] #root:has(#blueant-pc-root) input::placeholder {
        color: #FFFFFF !important;
        opacity: 1;
      }
      html[data-blueant-theme="dark"] #root *, html[data-blueant-theme="dark"] #blueant-workflow-modal * {
        scrollbar-color: ${legacyThemeValues.web.scrollbarThumb} ${legacyThemeValues.web.scrollbarTrack};
      }
      html[data-blueant-theme="dark"] #root *::-webkit-scrollbar {
        width: 11px;
        height: 11px;
      }
      html[data-blueant-theme="dark"] #root *::-webkit-scrollbar-track {
        background: ${legacyThemeValues.web.scrollbarTrack};
        border-radius: 999px;
      }
      html[data-blueant-theme="dark"] #root *::-webkit-scrollbar-thumb {
        background: ${legacyThemeValues.web.scrollbarThumb};
        border: 2px solid ${legacyThemeValues.web.scrollbarTrack};
        border-radius: 999px;
      }
      html[data-blueant-theme="dark"] #root *::-webkit-scrollbar-thumb:hover {
        background: ${legacyThemeValues.web.scrollbarHover};
      }
      /* Modal scrollbar sits inside an already filtered surface. These source
         values resolve to a muted navy track and slate thumb after filtering. */
      html[data-blueant-theme="dark"] #blueant-workflow-modal * {
        scrollbar-color: ${legacyThemeValues.web.scrollbarThumb} ${legacyThemeValues.web.scrollbarTrack};
      }
      html[data-blueant-theme="dark"] #blueant-workflow-modal *::-webkit-scrollbar-track {
        background: ${legacyThemeValues.web.scrollbarTrack};
      }
      html[data-blueant-theme="dark"] #blueant-workflow-modal *::-webkit-scrollbar-thumb {
        background: ${legacyThemeValues.web.scrollbarThumb};
        border-color: ${legacyThemeValues.web.scrollbarTrack};
      }
      html[data-blueant-theme="dark"] #blueant-workflow-modal *::-webkit-scrollbar-thumb:hover {
        background: ${legacyThemeValues.web.scrollbarHover};
      }
      @media (prefers-reduced-motion: reduce) {
        html[data-blueant-theme="dark"] #root { transition: none; }
      }
    `;
  }, [enabled]);

  return null;
}

export function ThemeProvider({ children }: PropsWithChildren) {
  const [mode, setModeState] = useState<AppThemeMode>(() => readWebPreference() ?? 'light');
  const [ready, setReady] = useState(Platform.OS === 'web');

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let active = true;
    void SecureStore.getItemAsync(THEME_PREFERENCE_KEY)
      .then((stored) => {
        if (!active) return;
        if (stored === 'dark' || stored === 'light') setModeState(stored);
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => { active = false; };
  }, []);

  const setMode = (nextMode: AppThemeMode) => {
    setModeState(nextMode);
    void persistPreference(nextMode);
  };

  const value = useMemo<AppThemeContextValue>(() => ({
    mode,
    isDark: mode === 'dark',
    ready,
    semanticTheme: resolveRenderTheme(mode, Platform.OS, true),
    setMode,
    toggleMode: () => setMode(mode === 'dark' ? 'light' : 'dark'),
  }), [mode, ready]);

  return (
    <AppThemeContext.Provider value={value}>
      <SemanticThemeProvider mode={mode} webStrategy="legacy-filtered">
        <WebDarkModeStyles enabled={mode === 'dark'} />
        {children}
      </SemanticThemeProvider>
    </AppThemeContext.Provider>
  );
}

export function useAppTheme() {
  const context = useContext(AppThemeContext);
  if (!context) throw new Error('useAppTheme must be used inside ThemeProvider.');
  return context;
}
