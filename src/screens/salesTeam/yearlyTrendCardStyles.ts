import { StyleSheet } from 'react-native';
import { platformShadow } from '../../theme/shadow';

export const yearlyTrendCardStyles = StyleSheet.create({
  card: { minWidth: 0, minHeight: 0, padding: 14, borderWidth: 1, borderColor: '#DCE5FF', borderRadius: 17, backgroundColor: '#FCFDFF' },
  compactTrendCard: { flex: 1, minHeight: 0, paddingVertical: 8, paddingHorizontal: 12 },
  mobileCard: { flex: 0, flexGrow: 0, flexShrink: 0, flexBasis: 174, height: 174, minHeight: 174, padding: 0, borderWidth: 0, borderRadius: 0, overflow: 'hidden', elevation: 0, ...platformShadow({ shadowOpacity: 0 }) },
  dateRange: { color: '#718096', fontSize: 8, lineHeight: 11, fontWeight: '600', flexShrink: 1 },
  warning: { color: '#9A6700', fontSize: 9, lineHeight: 12, marginBottom: 3 },
});
