import { Surface } from '../components/ui/Surface';
import { palette, fontTokens } from '../theme/designTokens';
import { CustomDateRangeFilter, type CustomDateRange } from '../components/CustomDateRangeFilter';
import { matchesConductedMeetingDateRange } from '../modules/salesManager/dashboard/components/conductedMeetingList';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Button as Pressable } from '../components/ui/Button';
import { Input as TextInput } from '../components/ui/Input';
import { SalesManagerFilter } from '../components/SalesManagerFilter';
import { Icon } from 'react-native-paper';
import { meetingApi, type SalesHierarchyMember, type TeamPendingTask } from '../api/meeting';
import { buildNotMetProspects } from './salesTeam/notMetSelectors';
import { useTeamMeetingPerformance } from './salesTeam/useTeamMeetingPerformance';
import { useTeamProspects } from './salesTeam/useTeamProspects';
import { teamTaskBuckets, type TeamTaskMode } from './salesTeam/taskSelectors';
import { SalesTaskCard } from '../modules/salesManager/tasks/components/SalesTaskCard';
import { mapTeamProspectToSalesTask } from './salesTeam/taskMapper';
import { selectSalesManagers } from './salesTeam/teamMemberSelectors';
import type { SalesTask } from '../modules/salesManager/tasks/types/tasks';

const SIZE = 50;

export function SalesTeamProspectsScreen({ onBack, onOpenDetails, mode = 'all', userId, initialSmEmployeeId }: { initialSmEmployeeId?: number; userId?: string | number; mode?: TeamTaskMode; onBack: () => void; onOpenDetails: (lead: SalesTask) => void }) {
  const pendingMode = mode !== 'all';
  const weekMode = mode === 'week';
  const notMetMode = mode === 'notMet2' || mode === 'notMet4';
  const title = mode === 'notMet2' ? 'Not Met - 2 Weeks' : mode === 'notMet4' ? 'Not Met - 4 Weeks' : mode === 'metLastWeek' ? 'Met Last Week' : weekMode ? 'This Week Task' : mode === 'pending' ? 'Pending Tasks' : mode === 'today' ? "Today's Tasks" : mode === 'overdue' ? 'Overdue Tasks' : 'Total Prospects';
  const source = useTeamProspects(userId);
  const buckets = useMemo(() => source.prospects ? teamTaskBuckets(source.prospects) : null, [source.prospects, source.day]);
  const history = useTeamMeetingPerformance(userId, source.day, notMetMode ? source.prospects : null);
  const notMet = useMemo(() => notMetMode && source.prospects && history.conductedMeetings
    ? buildNotMetProspects(source.prospects, history.conductedMeetings, source.day) : null,
    [notMetMode, source.prospects, history.conductedMeetings, source.day]);
  const selectedRecords = notMetMode ? notMet?.[mode as 'notMet2' | 'notMet4'] : buckets?.[mode as keyof NonNullable<typeof buckets>];
  const width = useWindowDimensions().width;
  const compact = width < 768;
  const columns = width >= 1100 ? 3 : width >= 650 ? 2 : 1;
  const [search, setSearch] = useState('');
  const [keyword, setKeyword] = useState('');
  const [sm, setSm] = useState(initialSmEmployeeId === undefined ? '' : String(initialSmEmployeeId));
  const [members, setMembers] = useState<SalesHierarchyMember[]>([]);
  const [memberError, setMemberError] = useState(false);
  const [memberRetry, setMemberRetry] = useState(0);
  const [page, setPage] = useState(0);
  const [customRange, setCustomRange] = useState<CustomDateRange | null>(null);
  const filtered = useMemo(() => {
    const query = keyword.toLowerCase();
    const selectedMember = members.find(member => String(member.employeeId) === sm);
    const matchesManager = (item: TeamPendingTask) => {
      if (!sm || String(item.assignedSalesPersonId) === sm) return true;
      // Match the capsule counts: a recognized employee ID takes precedence over code.
      const knownId = members.some(member => member.employeeId === Number(item.assignedSalesPersonId));
      return !knownId && Boolean(item.assignedEmployeeCode?.trim()
        && selectedMember?.employeeCode?.trim() === item.assignedEmployeeCode.trim());
    };
    return (selectedRecords ?? []).filter(item => matchesManager(item)
      && (!customRange || matchesConductedMeetingDateRange((mode === 'today' || mode === 'pending' || mode === 'overdue' || mode === 'week' ? item.dueDate ?? item.nextFollowupDate : item.lastMeetingDate) ?? undefined, customRange.from, customRange.to))
      && (!query || [item.clientName, item.mobileNumber, item.uniqueLeadId, item.leadCode].some(value => value?.toLowerCase().includes(query))));
  }, [selectedRecords, sm, keyword, members, customRange, mode]);
  const total = filtered.length;
  const pages = Math.ceil(total / SIZE);
  const safePage = Math.min(page, Math.max(0, pages - 1));
  const rows: TeamPendingTask[] = filtered.slice(safePage * SIZE, (safePage + 1) * SIZE);
  const error = !source.prospects ? source.error : notMetMode && !notMet ? history.error : null;
  const loading = selectedRecords == null && !error;
  const reload = () => { if (!notMetMode || !source.prospects) void source.reload(); if (notMetMode) history.retry(); };
  useEffect(() => {
    const timer = setTimeout(() => { setKeyword(search.trim()); setPage(0); }, 350);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    const controller = new AbortController();
    setMemberError(false);
    meetingApi.getSalesTeamMembers(controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (!Array.isArray(result.data)) throw new Error('Invalid members');
      setMembers(selectSalesManagers(result.data).sort((a, b) => (a.employeeName ?? '').localeCompare(b.employeeName ?? '')));
    }).catch(() => { if (!controller.signal.aborted) setMemberError(true); });
    return () => controller.abort();
  }, [memberRetry]);
  return <View style={[styles.page, compact && styles.mobilePage]}>
    <View style={[styles.header, compact && styles.headerCompact]}>
      <View style={styles.titleRow}>
        <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Back to dashboard" onPress={onBack} style={styles.back}><Icon source="arrow-left" size={25} color="#13243B" /></Pressable>
        <View style={styles.headerIcon}><Icon source="account-group-outline" size={28} color="#10A447" /></View>
        <Text accessibilityRole="header" style={[styles.title, compact && styles.mobileTitle]}>{title}</Text>
      </View>
      <View style={[styles.filters, compact && styles.mobileFilters]}>
        <View style={[styles.search, compact && styles.mobileSearch, compact && styles.mobileControl]}><View style={styles.searchIcon}><Icon source="magnify" size={18} color={palette.primary} /></View><TextInput preserveLayout accessibilityLabel="Search prospects" placeholder="Search prospect name or number" value={search} onChangeText={setSearch} maxLength={100} style={[styles.input, compact && styles.mobileInput]} /></View>
        <View style={[{ width: 230 }, compact && styles.mobileControl]}><SalesManagerFilter members={members} value={sm} onChange={value => { setSm(value); setPage(0); }} /></View>
        <CustomDateRangeFilter value={customRange} onChange={value => { setCustomRange(value); setPage(0); }} />
      </View>
    </View>
    {memberError ? <Pressable preserveLayout onPress={() => setMemberRetry(value => value + 1)} accessibilityRole="button"><Text style={styles.warning}>SM filter could not load. Tap to retry.</Text></Pressable> : null}
    <Surface preserveLayout style={[styles.panel, compact && styles.mobilePanel]}>
      <View style={[styles.panelHeader, compact && styles.mobilePanelHeader]}><Text style={styles.panelTitle}>{pendingMode ? title : 'Team Prospects'}</Text><Text style={[styles.records, compact && styles.mobileRecords]}>{loading ? 'Loading…' : error ? 'Unavailable' : `${total.toLocaleString('en-IN')} records`}</Text></View>
      {loading ? <View style={styles.empty}><ActivityIndicator color="#10A447" /><Text style={styles.muted}>Loading prospects…</Text></View> : error ? <View style={styles.empty}><Text style={styles.warning}>{error}</Text><Pressable preserveLayout accessibilityRole="button" onPress={reload} style={styles.button}><Text style={styles.buttonText}>Retry</Text></Pressable></View> : <FlatList
        key={`${mode}:${keyword}:${sm}:${page}:${columns}`} data={rows} numColumns={columns} columnWrapperStyle={columns > 1 ? styles.gridRow : undefined} style={styles.list} contentContainerStyle={[styles.listContent, compact && styles.mobileListContent]}
        keyExtractor={(item, index) => `${item.activeMeetingCode ?? item.activeMeetingId ?? 'LEAD'}:${item.leadId ?? item.uniqueLeadId ?? item.leadCode ?? index}`}
        ListEmptyComponent={<Text style={styles.empty}>No prospects found.</Text>}
        renderItem={({ item, index }) => {
          return <View style={[styles.cardCell, { maxWidth: `${100 / columns}%` }]}>
            <SalesTaskCard task={mapTeamProspectToSalesTask(item, safePage * SIZE + index)} width="100%" highlightTaskLabel actionMode="details" assignedTo={item.assignedEmployeeName || '—'} onOpenDetails={onOpenDetails} />
          </View>;
        }}
      />}
      <View style={[styles.footer, compact && styles.mobileFooter]}><Pressable preserveLayout accessibilityRole="button" disabled={loading || page === 0} onPress={() => setPage(value => value - 1)} style={[styles.button, (loading || page === 0) && styles.disabled]}><Text style={styles.buttonText}>‹ Previous</Text></Pressable><Text style={styles.muted}>Page {safePage + 1} of {Math.max(pages, 1)}</Text><Pressable preserveLayout accessibilityRole="button" disabled={loading || !!error || page + 1 >= pages} onPress={() => setPage(value => value + 1)} style={[styles.button, (loading || !!error || page + 1 >= pages) && styles.disabled]}><Text style={styles.buttonText}>Next ›</Text></Pressable></View>
    </Surface>
  </View>;
}
const styles = StyleSheet.create({
  page: { flex: 1, minHeight: 0, paddingHorizontal: 18, paddingBottom: 10, gap: 12 },
  mobilePage: { paddingHorizontal: 2 },
  cardCell: { flex: 1, minWidth: 0, flexDirection: 'row' },
  header: { borderRadius: 20, borderWidth: 1, borderColor: '#C9ECD7', backgroundColor: '#F3FBF6', paddingVertical: 10, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  headerCompact: { paddingHorizontal: 18, paddingTop: 2, paddingBottom: 8, gap: 7, borderWidth: 0, borderBottomWidth: 1, borderBottomColor: '#DCE5F1', borderRadius: 0, backgroundColor: 'transparent', flexDirection: 'column', alignItems: 'stretch' }, titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 1 },
  back: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#DFE7EF', alignItems: 'center', justifyContent: 'center' },
  headerIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#E0F5E9', alignItems: 'center', justifyContent: 'center' },
  title: { color: '#112039', fontSize: 19, fontWeight: '900', flexShrink: 1 }, filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, mobileFilters: { width: '100%' },
  mobileTitle: { fontSize: 15, lineHeight: 18 },
  search: { width: 290, borderWidth: 1, borderColor: '#D8E3F2', backgroundColor: '#FFF', borderRadius: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  mobileSearch: { minHeight: 36, paddingHorizontal: 6, borderRadius: 8, gap: 5 },
  searchIcon: { width: 22, height: 22, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EEF4FF' },
  input: { flex: 1, minWidth: 0, height: 34, fontSize: fontTokens.body, color: '#203654' }, mobileInput: { height: 30, paddingVertical: 0, fontSize: fontTokens.caption },
  select: { width: 230, borderWidth: 1, borderColor: '#D8E3F2', borderRadius: 12, backgroundColor: '#FFF', overflow: 'hidden' }, picker: { height: 34, fontSize: fontTokens.body, color: '#203654', borderWidth: 0 }, mobileControl: { width: '100%' },
  panel: { flex: 1, minHeight: 0, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#C9ECD7', borderTopWidth: 3, borderTopColor: '#10A447', borderRadius: 16, overflow: 'hidden' },
  mobilePanel: { borderWidth: 0, borderTopWidth: 0, borderRadius: 0, backgroundColor: 'transparent', overflow: 'visible' },
  panelHeader: { backgroundColor: '#F3FAF6', paddingVertical: 9, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, panelTitle: { fontSize: 15, color: '#142039', fontWeight: '800' }, records: { color: '#10A447', backgroundColor: '#E1F4E9', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, fontSize: fontTokens.bodySmall, fontWeight: '800' },
  mobilePanelHeader: { minHeight: 30, paddingHorizontal: 18, paddingVertical: 0, backgroundColor: 'transparent' },
  mobileRecords: { color: '#697F9A', backgroundColor: 'transparent', paddingHorizontal: 0, paddingVertical: 0, borderRadius: 0, fontSize: fontTokens.caption },
  list: { flex: 1 }, listContent: { padding: 10, gap: 8 }, mobileListContent: { paddingHorizontal: 18 }, gridRow: { gap: 8 }, row: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: 12, padding: 12, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  index: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' }, copy: { flex: 1, minWidth: 150, gap: 2 }, name: { color: '#142039', fontWeight: '900', fontSize: fontTokens.bodyMedium }, muted: { color: '#697F9A', fontSize: fontTokens.body }, remark: { color: '#41546D', fontSize: fontTokens.bodySmall, lineHeight: 16 }, followup: { color: '#697F9A', fontSize: fontTokens.bodySmall },
  metadata: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingTop: 7, borderTopWidth: 1, borderTopColor: 'rgba(105,127,154,0.12)' }, badge: { color: '#728197', fontWeight: '500', fontSize: fontTokens.small }, detailsButton: { paddingVertical: 4, paddingHorizontal: 3 }, detailsText: { color: palette.primary, fontWeight: '700', fontSize: fontTokens.bodySmall }, updated: { color: '#697F9A', fontSize: fontTokens.bodySmall },
  footer: { paddingVertical: 7, paddingHorizontal: 12, borderTopWidth: 1, borderTopColor: '#E2EAF3', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, mobileFooter: { paddingHorizontal: 18 }, button: { borderRadius: 10, backgroundColor: '#ECF2FF', paddingVertical: 7, paddingHorizontal: 11 }, buttonText: { color: palette.primary, fontWeight: '700', fontSize: fontTokens.bodySmall }, disabled: { opacity: 0.4 }, empty: { flex: 1, padding: 24, alignItems: 'center', justifyContent: 'center', gap: 12 }, warning: { color: palette.warning, padding: 8 },
});
