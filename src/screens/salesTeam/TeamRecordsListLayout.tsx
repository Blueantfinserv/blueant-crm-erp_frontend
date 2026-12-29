import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Icon } from 'react-native-paper';
import { Button } from '../../components/ui/Button';
import { Surface } from '../../components/ui/Surface';
import { fontTokens, palette } from '../../theme/designTokens';
import { SearchField } from '../../components/ui/SearchField';

type SearchProps = {
  accessibilityLabel: string;
  placeholder: string;
  value: string;
  onChangeText: (value: string) => void;
};

export function TeamListSearchField({ accessibilityLabel, placeholder, value, onChangeText }: SearchProps) {
  const compact = useWindowDimensions().width < 768;
  return <View style={[teamRecordsListStyles.search, compact && teamRecordsListStyles.mobileSearch, compact && teamRecordsListStyles.mobileControl]}>
    <SearchField leadingIcon="magnify" leadingIconContainerStyle={teamRecordsListStyles.searchIcon} leadingIconColor={palette.primary}
      accessibilityLabel={accessibilityLabel} placeholder={placeholder} value={value} onChangeText={onChangeText} maxLength={100}
      inputStyle={[teamRecordsListStyles.input, compact && teamRecordsListStyles.mobileInput]} />
  </View>;
}

type Props = {
  title: string;
  icon: string;
  onBack: () => void;
  filters: ReactNode;
  headerAction?: ReactNode;
  warning?: ReactNode;
  panelTitle: string;
  recordsLabel: string;
  loading: boolean;
  error: string | null;
  loadingLabel: string;
  onRetry: () => void;
  page: number;
  pages: number;
  onPageChange: (page: number) => void;
  children: ReactNode;
};

export function TeamRecordsListLayout({
  title,
  icon,
  onBack,
  filters,
  headerAction,
  warning,
  panelTitle,
  recordsLabel,
  loading,
  error,
  loadingLabel,
  onRetry,
  page,
  pages,
  onPageChange,
  children,
}: Props) {
  const compact = useWindowDimensions().width < 768;
  const pageCount = Math.max(pages, 1);
  const previousDisabled = loading || page === 0;
  const nextDisabled = loading || !!error || page + 1 >= pages;

  return <View style={[styles.page, compact && styles.mobilePage]}>
    <View style={[styles.header, compact && styles.headerCompact]}>
      <View style={styles.headerTop}>
        <View style={styles.titleRow}>
          <Button preserveLayout accessibilityRole="button" accessibilityLabel="Back to dashboard" onPress={onBack} style={styles.back}><Icon source="arrow-left" size={25} color="#13243B" /></Button>
          <View style={styles.headerIcon}><Icon source={icon} size={28} color="#10A447" /></View>
          <Text accessibilityRole="header" style={[styles.title, compact && styles.mobileTitle]}>{title}</Text>
        </View>
        {headerAction}
      </View>
      <View style={[teamRecordsListStyles.filters, compact && teamRecordsListStyles.mobileFilters]}>{filters}</View>
    </View>
    {warning}
    <Surface preserveLayout style={[styles.panel, compact && styles.mobilePanel]}>
      <View style={[styles.panelHeader, compact && styles.mobilePanelHeader]}>
        <Text style={styles.panelTitle}>{panelTitle}</Text>
        <Text style={[styles.records, compact && styles.mobileRecords]}>{loading ? 'Loading…' : error ? 'Unavailable' : recordsLabel}</Text>
      </View>
      {loading
        ? <View style={styles.empty}><ActivityIndicator color="#10A447" /><Text style={styles.muted}>{loadingLabel}</Text></View>
        : error
          ? <View style={styles.empty}><Text accessibilityRole="alert" style={teamRecordsListStyles.warning}>{error}</Text><Button label="Retry" onPress={onRetry} style={styles.button} /></View>
          : children}
      <View style={[styles.footer, compact && styles.mobileFooter]}>
        <Button preserveLayout accessibilityRole="button" disabled={previousDisabled} onPress={() => onPageChange(page - 1)} style={[styles.button, previousDisabled && styles.disabled]}><Text style={styles.buttonText}>‹ Previous</Text></Button>
        <Text style={styles.muted}>Page {page + 1} of {pageCount}</Text>
        <Button preserveLayout accessibilityRole="button" disabled={nextDisabled} onPress={() => onPageChange(page + 1)} style={[styles.button, nextDisabled && styles.disabled]}><Text style={styles.buttonText}>Next ›</Text></Button>
      </View>
    </Surface>
  </View>;
}

export const teamRecordsListStyles = StyleSheet.create({
  filters: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  mobileFilters: { width: '100%' },
  mobileControl: { width: '100%', minWidth: 0 },
  search: { width: 290, minWidth: 0, borderWidth: 1, borderColor: '#D8E3F2', backgroundColor: '#FFF', borderRadius: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  mobileSearch: { minHeight: 36, paddingHorizontal: 6, borderRadius: 8, gap: 5 },
  searchIcon: { width: 22, height: 22, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EEF4FF' },
  input: { flex: 1, minWidth: 0, height: 34, fontSize: fontTokens.body, color: '#203654' },
  mobileInput: { height: 30, paddingVertical: 0, fontSize: fontTokens.caption },
  list: { flex: 1, minHeight: 0 },
  listContent: { padding: 10, gap: 8 },
  mobileListContent: { paddingHorizontal: 18 },
  gridRow: { gap: 8 },
  cardCell: { flex: 1, minWidth: 0, flexDirection: 'row' },
  muted: { color: '#697F9A', fontSize: fontTokens.body },
  warning: { color: palette.warning, padding: 8 },
});

const styles = StyleSheet.create({
  page: { flex: 1, minHeight: 0, paddingHorizontal: 18, paddingBottom: 10, gap: 12 },
  mobilePage: { paddingHorizontal: 2 },
  header: { borderRadius: 20, borderWidth: 1, borderColor: '#C9ECD7', backgroundColor: '#F3FBF6', paddingVertical: 10, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  headerCompact: { paddingHorizontal: 18, paddingTop: 2, paddingBottom: 8, gap: 7, borderWidth: 0, borderBottomWidth: 1, borderBottomColor: '#DCE5F1', borderRadius: 0, backgroundColor: 'transparent', flexDirection: 'column', alignItems: 'stretch' },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 1 },
  back: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#DFE7EF', alignItems: 'center', justifyContent: 'center' },
  headerIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#E0F5E9', alignItems: 'center', justifyContent: 'center' },
  title: { color: '#112039', fontSize: 19, fontWeight: '900', flexShrink: 1 },
  mobileTitle: { fontSize: 15, lineHeight: 18 },
  panel: { flex: 1, minHeight: 0, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#C9ECD7', borderTopWidth: 3, borderTopColor: '#10A447', borderRadius: 16, overflow: 'hidden' },
  mobilePanel: { borderWidth: 0, borderTopWidth: 0, borderRadius: 0, backgroundColor: 'transparent', overflow: 'visible' },
  panelHeader: { backgroundColor: '#F3FAF6', paddingVertical: 9, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  panelTitle: { fontSize: 15, color: '#142039', fontWeight: '800' },
  records: { color: '#10A447', backgroundColor: '#E1F4E9', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, fontSize: fontTokens.bodySmall, fontWeight: '800' },
  mobilePanelHeader: { minHeight: 30, paddingHorizontal: 18, paddingVertical: 0, backgroundColor: 'transparent' },
  mobileRecords: { color: '#697F9A', backgroundColor: 'transparent', paddingHorizontal: 0, paddingVertical: 0, borderRadius: 0, fontSize: fontTokens.caption },
  empty: { flex: 1, padding: 24, alignItems: 'center', justifyContent: 'center', gap: 12 },
  muted: { color: '#697F9A', fontSize: fontTokens.body },
  footer: { paddingVertical: 7, paddingHorizontal: 12, borderTopWidth: 1, borderTopColor: '#E2EAF3', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  mobileFooter: { paddingHorizontal: 18 },
  button: { borderRadius: 10, backgroundColor: '#ECF2FF', paddingVertical: 7, paddingHorizontal: 11 },
  buttonText: { color: palette.primary, fontWeight: '700', fontSize: fontTokens.bodySmall },
  disabled: { opacity: 0.4 },
});
