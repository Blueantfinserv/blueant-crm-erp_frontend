import { StyleSheet } from 'react-native';
import { palette, fontTokens } from '../../theme/designTokens';
import { theme } from '../../theme/theme';

export const clientListStyles = StyleSheet.create({
    page: { flex: 1, minHeight: 0, gap: 12, paddingTop: 2, backgroundColor: theme.colors.background }, header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }, title: { color: '#172033', fontSize: 15, lineHeight: 18, fontWeight: '900', letterSpacing: -0.35 }, refresh: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 12, borderWidth: 1, borderColor: '#A7DFD7', borderRadius: 9, backgroundColor: '#ECFDF8' }, refreshText: { color: '#3156C8', fontSize: fontTokens.small, fontWeight: '900' }, searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: 460, minHeight: 36, paddingHorizontal: 12, borderWidth: 1, borderColor: '#D8E3FB', borderRadius: 10, backgroundColor: palette.white }, search: { flex: 1, color: '#172033', fontSize: fontTokens.small, fontWeight: '700' },
  cards: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', justifyContent: 'center', gap: theme.spacing.md, paddingBottom: 28 },
  state: { flex: 1, minHeight: 280, alignItems: 'center', justifyContent: 'center', gap: 9, padding: 24 }, stateTitle: { color: '#172033', fontSize: 15, fontWeight: '900' }, stateText: { maxWidth: 390, color: palette.muted, fontSize: fontTokens.bodySmall, fontWeight: '600', textAlign: 'center' }, disabled: { opacity: 0.55 }, pressed: { opacity: 0.8 },
});
