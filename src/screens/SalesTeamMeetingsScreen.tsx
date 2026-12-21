import { Surface } from '../components/ui/Surface';
import { palette, fontTokens } from '../theme/designTokens';
import { CustomDateRangeFilter, type CustomDateRange } from '../components/CustomDateRangeFilter';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Button as Pressable } from '../components/ui/Button';
import { SearchField } from '../components/ui/SearchField';
import { Icon } from 'react-native-paper';
import { SalesManagerFilter } from '../components/SalesManagerFilter';
import { meetingApi, type SalesHierarchyMember, type TeamConversion } from '../api/meeting';
import type { MeetingSummary } from '../types/meeting';
import type { SalesTask } from '../modules/salesManager/tasks/types/tasks';
import { SalesTaskCard } from '../modules/salesManager/tasks/components/SalesTaskCard';
import { mapMeetingToSalesTask } from '../modules/salesManager/tasks/taskMappers';
import { formatDate } from '../modules/salesManager/tasks/taskDateUtils';
import { teamMeetingRange, teamMeetingVerificationStatuses, teamMeetingIsVerified, type TeamMeetingPeriod } from './salesTeam/meetingPeriods';
import { teamCalendarDate } from './salesTeam/taskSelectors';
import type { TeamPeriodMetric } from './salesTeam/useTeamMeetingCounts';
import { mapTeamConversionToSalesTask } from './salesTeam/taskMapper';
import { useTeamCreatedClients } from './salesTeam/useTeamCreatedClients';
import { filterTeamCreatedClients } from './salesTeam/clientCreatedSelectors';
import { selectSalesManagers, selectedSalesManagerId } from './salesTeam/teamMemberSelectors';

const SIZE = 50;
type PeriodListRow = { kind: 'meetings'; record: MeetingSummary } | { kind: 'clients'; record: TeamConversion };
export function SalesTeamMeetingsScreen({ period, onBack, onOpenDetails, kind = 'meetings', userId, initialSmEmployeeId }: { initialSmEmployeeId?: number; period: TeamMeetingPeriod; onPeriodChange: (period: TeamMeetingPeriod) => void; onBack: () => void; onOpenDetails: (task: SalesTask) => void; kind?: TeamPeriodMetric; userId?: string | number }) {
  const clients = kind === 'clients';
  const accent = clients ? palette.primary : '#0DAD45';
  const width = useWindowDimensions().width, compact = width < 768, columns = width >= 1100 ? 3 : width >= 650 ? 2 : 1;
  const [day, setDay] = useState(() => teamCalendarDate());
  const created = useTeamCreatedClients(userId, day, clients);
  const [search, setSearch] = useState(''), [keyword, setKeyword] = useState(''), [sm, setSm] = useState(initialSmEmployeeId === undefined ? '' : String(initialSmEmployeeId));
  const [members, setMembers] = useState<SalesHierarchyMember[]>([]), [memberError, setMemberError] = useState(false), [memberRetry, setMemberRetry] = useState(0);
  const [page, setPage] = useState(0), [retry, setRetry] = useState(0);
  const [serverResult, setResult] = useState<{ rows: PeriodListRow[]; total: number; pages: number; loading: boolean; error: string | null }>({ rows: [], total: 0, pages: 0, loading: true, error: null });
  const [customRange, setCustomRange] = useState<CustomDateRange | null>(null);
  const range = customRange ? { fromDate: customRange.from, toDate: customRange.to } : teamMeetingRange(period, day);
  const clientRows = useMemo(() => filterTeamCreatedClients(created.records ?? [], period, day, sm, keyword, range), [created.records, period, day, sm, keyword, customRange]);
  const clientPages = Math.ceil(clientRows.length / SIZE);
  const safeClientPage = Math.min(page, Math.max(0, clientPages - 1));
  const result = clients ? {
    rows: clientRows.slice(safeClientPage * SIZE, (safeClientPage + 1) * SIZE).map(record => ({ kind: 'clients' as const, record })),
    total: clientRows.length, pages: clientPages, loading: created.records === null && !created.error,
    error: created.records === null ? created.error : null,
  } : serverResult;
  useEffect(() => { const timer = setInterval(() => setDay(teamCalendarDate()), 30_000); return () => clearInterval(timer); }, []);
  useEffect(() => { const timer = setTimeout(() => { setKeyword(search.trim()); setPage(0); }, 350); return () => clearTimeout(timer); }, [search]);
  useEffect(() => {
    if (clients) return;
    const controller = new AbortController(); setMemberError(false);
    meetingApi.getSalesTeamMembers(controller.signal).then(response => {
      if (controller.signal.aborted) return;
      if (!Array.isArray(response.data)) throw new Error('Member list unavailable');
      setMembers(selectSalesManagers(response.data).sort((a, b) => (a.employeeName ?? '').localeCompare(b.employeeName ?? '')));
    }).catch(() => { if (!controller.signal.aborted) setMemberError(true); });
    return () => controller.abort();
  }, [memberRetry, clients]);
  useEffect(() => {
    if (clients) return;
    const controller = new AbortController();
    setResult({ rows: [], total: 0, pages: 0, loading: true, error: null });
    const selectedEmployeeId = selectedSalesManagerId(members, sm);
    if (sm && selectedEmployeeId === undefined) {
      setResult({ rows: [], total: 0, pages: 0, loading: !memberError, error: memberError ? 'Sales Manager filter could not load. Please retry.' : null });
      return () => controller.abort();
    }
    const filter = { ...range, verificationStatuses: teamMeetingVerificationStatuses(period), ...(keyword ? { keyword } : {}), ...(selectedEmployeeId === undefined ? {} : { smEmployeeId: selectedEmployeeId }) };
    const request = meetingApi.getTeamConductedMeetings(filter, page, SIZE, controller.signal).then(response => response.data ? { ...response.data, content: response.data.content?.map(record => ({ kind: 'meetings' as const, record })) } : undefined);
    request.then(data => {
      if (controller.signal.aborted) return;
      if (!Array.isArray(data?.content) || !Number.isSafeInteger(data.totalElements) || data.totalElements! < 0 || !Number.isSafeInteger(data.totalPages) || data.totalPages! < 0) throw new Error('List response is incomplete.');
      setResult({ rows: data.content, total: data.totalElements!, pages: data.totalPages!, loading: false, error: null });
    }).catch(error => { if (!controller.signal.aborted) setResult({ rows: [], total: 0, pages: 0, loading: false, error: error instanceof Error ? error.message : 'Meetings could not load.' }); });
    return () => controller.abort();
  }, [period, day, keyword, sm, page, retry, clients, members, memberError, customRange]);
  return <View style={[styles.page, compact && styles.mobilePage]}>
    <View style={[styles.header, compact && styles.mobileHeader, clients && styles.clientHeader, compact && clients && styles.mobileClientHeader]}>
      <View style={[styles.titleRow, compact && styles.mobileTitleRow]}><Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Back to dashboard" onPress={onBack} style={styles.back}><Icon source="arrow-left" size={24} color="#142039" /></Pressable><Icon source={clients ? "account-plus-outline" : "calendar-check-outline"} size={25} color={accent} /><Text style={[styles.title, compact && styles.mobileTitle]}>{clients ? "Clients Made" : "Meetings Conducted"}</Text></View>
      <View style={[styles.filters, compact && styles.mobileFilters]}>
        <View style={[styles.searchContainer, compact && styles.mobileSearchContainer]}><SearchField leadingIcon="magnify" leadingIconContainerStyle={styles.searchIcon} leadingIconColor={palette.primary} accessibilityLabel={clients ? "Search clients made" : "Search conducted meetings"} placeholder={clients ? "Search client name or number" : "Search prospect name or number"} value={search} onChangeText={setSearch} maxLength={100} inputStyle={[styles.search, compact && styles.mobileSearch]} /></View>
        <View style={[styles.select, compact && styles.mobileSelect]}><SalesManagerFilter members={clients ? created.members : members} value={sm} onChange={value => { setSm(value); setPage(0); }} /></View>
        <CustomDateRangeFilter value={customRange} onChange={value => { setCustomRange(value); setPage(0); }} />
      </View>
    </View>
    {memberError ? <Pressable preserveLayout accessibilityRole="button" onPress={() => setMemberRetry(value => value + 1)}><Text style={styles.error}>SM filter could not load. Tap to retry.</Text></Pressable> : null}
    <Surface preserveLayout style={[styles.panel, compact && styles.mobilePanel, { borderTopColor: accent }]}>
      <View style={[styles.panelHeader, compact && styles.mobilePanelHeader, clients && styles.clientHeader, compact && clients && styles.mobileClientHeader]}><Text style={styles.range}>{range.fromDate} to {range.toDate}</Text><Text style={[styles.records, compact && styles.mobileRecords, { color: accent }]}>{result.loading ? 'Loading…' : result.error ? 'Unavailable' : `${result.total.toLocaleString('en-IN')} records`}</Text></View>
      {result.loading ? <View style={styles.empty}><ActivityIndicator color={accent} /></View> : result.error ? <View style={styles.empty}><Text style={styles.error}>{result.error}</Text><Pressable preserveLayout accessibilityRole="button" onPress={() => { if (clients) void created.reload(); else setRetry(value => value + 1); }} style={styles.tab}><Text style={styles.tabText}>Retry</Text></Pressable></View> : <FlatList key={`${kind}:${period}:${keyword}:${sm}:${page}:${columns}`} data={result.rows} numColumns={columns} columnWrapperStyle={columns > 1 ? styles.gridRow : undefined} style={styles.list} contentContainerStyle={[styles.listContent, compact && styles.mobileListContent]} keyExtractor={(item, index) => item.kind === 'clients' ? String(item.record.leadId ?? item.record.uniqueLeadId ?? item.record.clientCode ?? index) : item.record.meetingCode ?? String(item.record.id ?? index)} ListEmptyComponent={<Text style={styles.empty}>{clients ? "No clients made in this period." : "No conducted meetings found."}</Text>} renderItem={({ item, index }) => {
        let task: SalesTask;
        let assignedTo: string | undefined;
        if (item.kind === 'clients') {
          task = mapTeamConversionToSalesTask(item.record, page * SIZE + index);
          assignedTo = item.record.convertedEmployeeName ?? item.record.assignedEmployeeName;
        } else {
          const meeting = item.record;
          task = { ...mapMeetingToSalesTask({ ...meeting, remarks: meeting.meetingRemarks }, page * SIZE + index, undefined, undefined, meeting.meetingDate), nextPlanDate: meeting.nextMeetingDate, nextFollowUpDate: formatDate(meeting.nextMeetingDate) };
          assignedTo = meeting.assignedEmployeeFullName ?? meeting.assignedEmployeeName;
        }
        return <View style={[styles.cell, { maxWidth: `${100 / columns}%` }]}><SalesTaskCard task={task} width="100%" highlightTaskLabel actionMode="details" assignedTo={assignedTo} verificationBadge={item.kind === 'meetings' && period === 'today' ? teamMeetingIsVerified(item.record) ? 'Verified' : 'Not Verified' : undefined} onOpenDetails={onOpenDetails} /></View>;
      }} />}
      <View style={[styles.footer, compact && styles.mobileFooter]}><Pressable preserveLayout accessibilityRole="button" disabled={result.loading || page === 0} onPress={() => setPage(value => value - 1)} style={[styles.tab, (result.loading || page === 0) && styles.disabled]}><Text style={styles.tabText}>‹ Previous</Text></Pressable><Text style={styles.range}>Page {(clients ? safeClientPage : page) + 1} of {Math.max(1, result.pages)}</Text><Pressable preserveLayout accessibilityRole="button" disabled={result.loading || !!result.error || page + 1 >= result.pages} onPress={() => setPage(value => value + 1)} style={[styles.tab, (result.loading || !!result.error || page + 1 >= result.pages) && styles.disabled]}><Text style={styles.tabText}>Next ›</Text></Pressable></View>
    </Surface>
  </View>;
}
const styles = StyleSheet.create({
  page: { flex: 1, minHeight: 0, minWidth: 0, width: '100%', maxWidth: '100%', paddingHorizontal: 18, paddingBottom: 12, gap: 12 }, mobilePage: { paddingHorizontal: 2, gap: 10 }, header: { borderRadius: 20, borderWidth: 1, borderColor: '#CBEED9', backgroundColor: '#F2FBF6', padding: 14, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }, mobileHeader: { width: '100%', minWidth: 0, flexShrink: 0, paddingHorizontal: 10, paddingTop: 2, paddingBottom: 8, borderWidth: 0, borderBottomWidth: 1, borderBottomColor: '#DCE5F1', borderRadius: 0, backgroundColor: 'transparent', flexDirection: 'column', alignItems: 'stretch', gap: 8 }, clientHeader: { backgroundColor: '#F4F7FF', borderColor: '#D5E2FF' }, mobileClientHeader: { backgroundColor: 'transparent', borderColor: 'transparent' }, titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 }, back: { padding: 7, backgroundColor: '#FFF', borderRadius: 24 }, title: { color: '#142039', fontSize: 19, fontWeight: '800' }, mobileTitleRow: { minWidth: 0, width: '100%', gap: 8 }, mobileTitle: { flex: 1, minWidth: 0, fontSize: 15, lineHeight: 20 }, tab: { paddingHorizontal: 12, paddingVertical: 8, backgroundColor: '#EFF5FF', borderRadius: 10 }, tabText: { color: palette.primary, fontWeight: '700', fontSize: fontTokens.bodySmall },
  filters: { flex: 1, minWidth: 460, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }, mobileFilters: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', width: '100%', minWidth: 0, maxWidth: '100%', flexDirection: 'column', alignItems: 'stretch', gap: 8 }, searchContainer: { flexGrow: 1, minWidth: 220, minHeight: 36, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: '#D8E1EC', borderRadius: 8, backgroundColor: '#FFF' }, mobileSearchContainer: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', minWidth: 0, width: '100%', height: 38, maxWidth: '100%' }, searchIcon: { width: 22, height: 22, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EEF4FF' }, search: { flex: 1, minWidth: 0, paddingVertical: 0, fontSize: fontTokens.caption, color: '#203654' }, mobileSearch: { minHeight: 34 }, select: { width: 230, maxWidth: '100%' }, mobileSelect: { width: '100%', minWidth: 0, flexShrink: 0 }, panel: { flex: 1, minHeight: 0, borderWidth: 1, borderTopWidth: 3, borderTopColor: '#0DAD45', borderColor: '#CBEED9', borderRadius: 16, backgroundColor: '#FFF', overflow: 'hidden' }, mobilePanel: { minWidth: 0, width: '100%', borderWidth: 0, borderTopWidth: 0, borderRadius: 0, backgroundColor: 'transparent', overflow: 'visible' }, panelHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: 12, backgroundColor: '#F2FBF6' }, mobilePanelHeader: { flexShrink: 0, minWidth: 0, minHeight: 30, paddingHorizontal: 10, paddingVertical: 0, backgroundColor: 'transparent' }, records: { color: '#0DAD45', fontSize: fontTokens.bodySmall, fontWeight: '800' }, mobileRecords: { fontSize: fontTokens.caption, fontWeight: '800' }, range: { flexShrink: 1, minWidth: 0, color: '#697F9A', fontSize: fontTokens.bodySmall }, list: { flex: 1, minWidth: 0, width: '100%' }, listContent: { padding: 10, gap: 10 }, mobileListContent: { paddingHorizontal: 8, paddingVertical: 8 }, gridRow: { gap: 10 }, cell: { flex: 1, minWidth: 0, flexDirection: 'row' }, footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: 9, borderTopWidth: 1, borderTopColor: '#E2EAF3' }, mobileFooter: { flexShrink: 0, paddingHorizontal: 8 }, disabled: { opacity: 0.4 }, empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 }, error: { color: palette.warning, fontSize: fontTokens.bodySmall },
});
