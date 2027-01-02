import { useState, type ReactNode } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { Icon } from 'react-native-paper';
import { Button as Pressable } from '../../../components/ui/Button';
import { SearchField } from '../../../components/ui/SearchField';
import { useAppTheme } from '../../../theme/ThemeProvider';
import { PcAmbientLight } from './PcAmbientLight';

export function MobileMeetingHeader({ subtitle, search, onSearch, sync, filter, onFilter, roleFilter, onRoleFilter }: {
  subtitle: string; search: string; onSearch: (value: string) => void; sync: ReactNode;
  filter?: string; onFilter: (value: string) => void;
  roleFilter?: string; onRoleFilter: (value: string) => void;
}) {
  const { isDark } = useAppTheme();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const ink = isDark ? '#F1F5FF' : '#1B3152';
  return <View style={s.wrap}>
    <View style={s.banner}>
      <PcAmbientLight variant="header" style={s.ambient} />
      <View style={s.bannerIcon}><Icon source="calendar-check-outline" size={25} color="#FFFFFF" /></View>
      <View style={s.bannerCopy}><Text style={s.title}>Today Meetings</Text><Text style={s.subtitle}>{subtitle}</Text></View>
      <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Filter meetings by status and role" accessibilityState={{ expanded: filtersOpen }} onPress={() => setFiltersOpen(true)} style={[s.filter, Boolean(filter || roleFilter) && s.activeFilter]}><Icon source="filter-outline" size={21} color="#FFFFFF" /></Pressable>
    </View>
    <View style={s.controls}>
    <View style={[s.search, isDark && s.darkControl]}>
      <Icon source="magnify" size={18} color={ink} />
      <SearchField accessibilityLabel="Search client name" value={search} onChangeText={onSearch} placeholder="Search client name" placeholderTextColor={isDark ? '#B8C7E0' : '#52637F'} autoCapitalize="none" autoCorrect={false} returnKeyType="search" inputStyle={[s.input, { color: ink }]} />
    </View>
      {sync}
    </View>
    <Modal transparent visible={filtersOpen} animationType="fade" onRequestClose={() => setFiltersOpen(false)}>
      <View style={s.backdrop}>
        <View accessibilityViewIsModal style={[s.sheet, isDark && s.darkControl]}>
          <View style={s.sheetHeading}><Text style={[s.sheetTitle, { color: ink }]}>Meeting filters</Text><Pressable preserveLayout accessibilityLabel="Close meeting filters" onPress={() => setFiltersOpen(false)} style={s.close}><Icon source="close" size={22} color={ink} /></Pressable></View>
          <Text style={[s.sectionLabel, { color: ink }]}>Meeting status</Text>
          {[["All meetings", ""], ["Conducted", "CONDUCTED"], ["Not conducted", "NOT_CONDUCTED"]].map(([label, value]) => <Pressable preserveLayout key={value} accessibilityRole="radio" accessibilityLabel={`Meeting status: ${label}`} accessibilityState={{ checked: (filter ?? '') === value }} onPress={() => onFilter(value)} style={s.option}><Text style={[s.optionText, { color: ink }]}>{label}</Text><Icon source={(filter ?? '') === value ? 'radiobox-marked' : 'radiobox-blank'} size={22} color={(filter ?? '') === value ? '#2563EB' : ink} /></Pressable>)}
          <Text style={[s.sectionLabel, { color: ink }]}>Assigned role</Text>
          <View style={s.roleOptions}>{[['All', ''], ['SM', 'SM'], ['RM', 'RM'], ['SC', 'SC']].map(([label, value]) => <Pressable preserveLayout key={value} accessibilityRole="radio" accessibilityLabel={`Assigned role: ${label}`} accessibilityState={{ checked: (roleFilter ?? '') === value }} onPress={() => onRoleFilter(value)} style={[s.roleOption, isDark && s.darkControl, (roleFilter ?? '') === value && s.roleSelected]}><Text style={[s.roleText, { color: (roleFilter ?? '') === value ? '#FFFFFF' : ink }]}>{label}</Text></Pressable>)}</View>
          <Pressable preserveLayout accessibilityRole="button" onPress={() => setFiltersOpen(false)} style={s.done}><Text style={s.doneText}>Done</Text></Pressable>
        </View>
      </View>
    </Modal>
  </View>;
}

const s = StyleSheet.create({
  wrap: { gap: 10 },
  banner: { position: 'relative', overflow: 'hidden', backgroundColor: '#0B1E44', borderRadius: 17, minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  ambient: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', zIndex: 0 },
  bannerIcon: { zIndex: 1, width: 39, height: 39, borderRadius: 13, backgroundColor: '#165AF2', alignItems: 'center', justifyContent: 'center' },
  bannerCopy: { zIndex: 1, flex: 1, minWidth: 0 },
  title: { color: '#FFFFFF', fontSize: 18, lineHeight: 23, fontWeight: '800' },
  subtitle: { color: '#E3EDFF', fontSize: 11, lineHeight: 16, marginTop: 2 },
  search: { flex: 1, minWidth: 0, height: 40, borderWidth: 1, borderColor: '#CBD7EE', borderRadius: 14, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#FFFFFF' },
  input: { flex: 1, minWidth: 0, height: 38, fontSize: 11, fontWeight: '600', borderWidth: 0, paddingHorizontal: 0, backgroundColor: 'transparent' },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  filter: { zIndex: 1, width: 32, height: 34, borderRadius: 11, borderWidth: 1, borderColor: 'rgba(255,255,255,.2)', backgroundColor: 'rgba(255,255,255,.1)', alignItems: 'center', justifyContent: 'center' },
  activeFilter: { borderColor: '#2563EB', borderWidth: 2 },
  darkControl: { backgroundColor: '#10233D', borderColor: '#355275' },
  backdrop: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(7,15,29,.6)' },
  sheet: { padding: 18, borderRadius: 20, backgroundColor: '#FFFFFF', gap: 6 },
  sheetHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  sheetTitle: { fontSize: 18, fontWeight: '800' },
  close: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  option: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  optionText: { fontSize: 15, fontWeight: '600' },
  sectionLabel: { fontSize: 12, fontWeight: '700', marginTop: 8, marginBottom: 2 },
  roleOptions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  roleOption: { flex: 1, minHeight: 40, borderRadius: 12, borderWidth: 1, borderColor: '#D5DEF0', alignItems: 'center', justifyContent: 'center', backgroundColor: '#F1F5FF' },
  roleSelected: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  roleText: { fontSize: 13, fontWeight: '700' },
  done: { minHeight: 42, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2563EB', borderRadius: 12, marginTop: 12 },
  doneText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
