import { palette } from '../theme/designTokens';
import { CustomDateRangeFilter, type CustomDateRange } from '../components/CustomDateRangeFilter';
import { matchesConductedMeetingDateRange } from '../modules/salesManager/dashboard/components/conductedMeetingList';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Button as Pressable } from '../components/ui/Button';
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
import { TeamListSearchField, TeamRecordsListLayout, teamRecordsListStyles } from './salesTeam/TeamRecordsListLayout';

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
  return <TeamRecordsListLayout
    title={title}
    icon="account-group-outline"
    onBack={onBack}
    filters={<>
      <TeamListSearchField accessibilityLabel="Search prospects" placeholder="Search prospect name or number" value={search} onChangeText={setSearch} />
      <View style={[{ width: 230 }, compact && teamRecordsListStyles.mobileControl]}><SalesManagerFilter members={members} value={sm} onChange={value => { setSm(value); setPage(0); }} /></View>
      <CustomDateRangeFilter value={customRange} onChange={value => { setCustomRange(value); setPage(0); }} />
    </>}
    warning={memberError ? <Pressable preserveLayout onPress={() => setMemberRetry(value => value + 1)} accessibilityRole="button"><Text style={teamRecordsListStyles.warning}>SM filter could not load. Tap to retry.</Text></Pressable> : null}
    panelTitle={pendingMode ? title : 'Team Prospects'}
    recordsLabel={`${total.toLocaleString('en-IN')} records`}
    loading={loading}
    error={error}
    loadingLabel="Loading prospects…"
    onRetry={reload}
    page={safePage}
    pages={pages}
    onPageChange={setPage}
  >
    <FlatList
        key={`${mode}:${keyword}:${sm}:${page}:${columns}`} data={rows} numColumns={columns} columnWrapperStyle={columns > 1 ? teamRecordsListStyles.gridRow : undefined} style={teamRecordsListStyles.list} contentContainerStyle={[teamRecordsListStyles.listContent, compact && teamRecordsListStyles.mobileListContent]}
        keyExtractor={(item, index) => `${item.activeMeetingCode ?? item.activeMeetingId ?? 'LEAD'}:${item.leadId ?? item.uniqueLeadId ?? item.leadCode ?? index}`}
        ListEmptyComponent={<Text style={styles.emptyText}>No prospects found.</Text>}
        renderItem={({ item, index }) => {
          return <View style={[teamRecordsListStyles.cardCell, { maxWidth: `${100 / columns}%` }]}>
            <SalesTaskCard task={mapTeamProspectToSalesTask(item, safePage * SIZE + index)} width="100%" highlightTaskLabel actionMode="details" assignedTo={item.assignedEmployeeName || '—'} onOpenDetails={onOpenDetails} />
          </View>;
        }}
      />
  </TeamRecordsListLayout>;
}
const styles = StyleSheet.create({
  emptyText: { flex: 1, padding: 24, color: palette.muted, textAlign: 'center' },
});
