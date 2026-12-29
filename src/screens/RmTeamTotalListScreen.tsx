import { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Icon } from 'react-native-paper';
import { meetingApi } from '../api/meeting';
import { SalesManagerFilter } from '../components/SalesManagerFilter';
import type { SalesTask } from '../modules/salesManager/tasks/types/tasks';
import { SalesTaskCard } from '../modules/salesManager/tasks/components/SalesTaskCard';
import { mapTeamProspectToSalesTask } from './salesTeam/taskMapper';
import { useMappedRmTeam } from './salesTeam/useMappedRmTeam';
import { rmTeamMemberFilter } from './salesTeam/rmTeamTotals';
import { mapRmTeamClient, type RmTeamListRecord } from './salesTeam/rmTeamListRecords';
import { TeamListSearchField, TeamRecordsListLayout, teamRecordsListStyles } from './salesTeam/TeamRecordsListLayout';

type RmTeamListKind = 'clients' | 'prospects' | 'notMet8w' | 'notMet12w' | 'metLastWeek';
const TITLES: Record<RmTeamListKind, string> = { clients: 'Total Clients', prospects: 'Total Prospects', notMet8w: 'Not Met (8w)', notMet12w: 'Not Met (12w)', metLastWeek: 'Met Last Week' };
const PAGE_SIZE = 50;
type PageState = { identity: string; records: RmTeamListRecord[]; total: number; pages: number; loading: boolean; error: string | null };
const emptyPage = (identity: string): PageState => ({ identity, records: [], total: 0, pages: 0, loading: true, error: null });

export function RmTeamTotalListScreen({ userId, kind, employeeId, onBack, onOpenDetails }: {
  userId: string | number;
  kind: RmTeamListKind;
  employeeId?: number;
  onBack: () => void;
  onOpenDetails: (task: SalesTask) => void;
}) {
  const width = useWindowDimensions().width;
  const compact = width < 768;
  const columns = width >= 1100 ? 3 : width >= 650 ? 2 : 1;
  const team = useMappedRmTeam(userId);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState({ page: 0, search: '' });
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(employeeId);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<PageState>(() => emptyPage(''));
  const identity = `${userId}:${kind}:${selectedEmployeeId ?? 'all'}:${query.page}:${query.search}`;
  const clients = kind !== 'prospects';
  useEffect(() => {
    if (search.trim() === query.search) return;
    const timer = setTimeout(() => setQuery({ page: 0, search: search.trim() }), 300);
    return () => clearTimeout(timer);
  }, [search, query.search]);
  useEffect(() => {
    if (team.loading) return;
    const controller = new AbortController();
    setState(emptyPage(identity));
    void (async () => {
      if (team.error) throw new Error(team.error);
      const filter = rmTeamMemberFilter(team.members, selectedEmployeeId);
      const selected = team.members.find(member => member.employeeId === selectedEmployeeId);
      if (!team.members.length) {
        if (!controller.signal.aborted) setState({ ...emptyPage(identity), loading: false });
        return;
      }
      let records: RmTeamListRecord[];
      let total: number | undefined;
      let pages: number | undefined;
      let returnedPage: number | undefined;
      if (clients) {
        const response = await meetingApi.getRmTlClients({ page: query.page, size: PAGE_SIZE,
          ...(query.search ? { search: query.search } : {}),
          ...(kind === 'notMet8w' || kind === 'notMet12w' ? { contactFilter: 'NOT_MET', notMetWeeks: kind === 'notMet8w' ? 8 : 12 } : {}),
          ...(kind === 'metLastWeek' ? { contactFilter: 'MET_LAST_WEEK' } : {}),
          ...(selected ? selected.roleCode === 'RELATIONSHIP_MANAGER' ? { rmId: selected.employeeId } : { scId: selected.employeeId } : {}),
        }, controller.signal);
        if (!response.data || !Array.isArray(response.data.content)) throw new Error('Assigned client list response is incomplete.');
        if (selected && response.data.content.some(client => {
          const owner = selected.roleCode === 'RELATIONSHIP_MANAGER' ? client.currentRmId : client.currentScId;
          return owner !== undefined && owner !== null && owner !== selected.employeeId;
        })) throw new Error('The backend returned clients outside the selected member scope.');
        records = response.data.content.map(mapRmTeamClient);
        total = response.data.totalElements;
        pages = response.data.totalPages;
        returnedPage = response.data.pageNumber;
      } else {
        const response = await meetingApi.getRmTlProspects({ ...filter, ...(query.search ? { keyword: query.search } : {}) }, query.page, PAGE_SIZE, controller.signal);
        if (!response.data || !Array.isArray(response.data.content)) throw new Error('Prospect list response is incomplete.');
        records = response.data.content.map((prospect, index) => {
          if (!prospect.uniqueLeadId && !prospect.leadCode && prospect.leadId == null) throw new Error('Prospect identity is missing from the list response.');
          return { task: mapTeamProspectToSalesTask(prospect, index), assignedTo: prospect.assignedEmployeeName ?? '' };
        });
        total = response.data.totalElements;
        pages = response.data.totalPages;
        returnedPage = response.data.pageNumber;
      }
      if (!Number.isSafeInteger(total) || total! < 0 || !Number.isSafeInteger(pages) || pages! < 0 || (total! > 0 && pages === 0)) throw new Error('List pagination information is unavailable.');
      if (returnedPage !== undefined && returnedPage !== query.page) throw new Error('The backend returned a different list page. Please retry.');
      if (!controller.signal.aborted) setState({ identity, records, total: total!, pages: pages!, loading: false, error: null });
    })().catch(error => {
      if (!controller.signal.aborted) setState({ ...emptyPage(identity), loading: false, error: error instanceof Error ? error.message : 'Records could not be loaded.' });
    });
    return () => controller.abort();
  }, [identity, attempt, team.loading, team.error, team.members]);
  const current = state.identity === identity ? state : emptyPage(identity);
  const retry = () => { if (team.error) void team.reload(); else setAttempt(value => value + 1); };
  const loading = team.loading || current.loading;
  const error = team.error ?? current.error;
  return <TeamRecordsListLayout
    title={TITLES[kind]}
    icon="account-group-outline"
    onBack={onBack}
    filters={<>
      <TeamListSearchField accessibilityLabel={clients ? 'Search clients' : 'Search prospects'} placeholder={clients ? 'Search by client name or code' : 'Search by prospect name or mobile'} value={search} onChangeText={setSearch} />
      <View style={[styles.memberFilter, compact && teamRecordsListStyles.mobileControl]}><SalesManagerFilter
        memberLabel="RM / SC"
        allLabel={team.loading ? 'Loading team…' : 'Entire Team'}
        members={team.members}
        value={selectedEmployeeId === undefined ? '' : String(selectedEmployeeId)}
        onChange={value => {
          setSelectedEmployeeId(value ? Number(value) : undefined);
          setQuery(currentQuery => ({ ...currentQuery, page: 0 }));
        }}
      /></View>
    </>}
    panelTitle={TITLES[kind]}
    recordsLabel={`${current.total.toLocaleString('en-IN')} records`}
    loading={loading}
    error={error}
    loadingLabel={`Loading ${clients ? 'clients' : 'prospects'}…`}
    onRetry={retry}
    page={query.page}
    pages={current.pages}
    onPageChange={page => setQuery(value => ({ ...value, page }))}
  >
    <FlatList
      key={`${kind}:${query.search}:${selectedEmployeeId ?? 'all'}:${query.page}:${columns}`}
      data={current.records}
      numColumns={columns}
      columnWrapperStyle={columns > 1 ? teamRecordsListStyles.gridRow : undefined}
      style={teamRecordsListStyles.list}
      contentContainerStyle={[teamRecordsListStyles.listContent, compact && teamRecordsListStyles.mobileListContent, !current.records.length && styles.emptyList]}
      keyExtractor={record => String(record.task.id)}
      ListEmptyComponent={<View style={styles.emptyState}><Icon source="account-multiple-outline" size={34} color="#718096" /><Text style={styles.emptyTitle}>No {clients ? 'clients' : 'prospects'} found</Text></View>}
      renderItem={({ item }) => <View style={[teamRecordsListStyles.cardCell, { maxWidth: `${100 / columns}%` }]}>
        <SalesTaskCard task={item.task} width="100%" highlightTaskLabel actionMode="details" assignedTo={item.assignedTo} assignedToLabel="Assigned To" meetingCountAvailable={!clients} onOpenDetails={onOpenDetails} />
      </View>}
    />
  </TeamRecordsListLayout>;
}

const styles = StyleSheet.create({
  memberFilter: { width: 230, minWidth: 0 },
  emptyList: { flexGrow: 1 },
  emptyState: { flex: 1, minHeight: 220, alignItems: 'center', justifyContent: 'center', gap: 9 },
  emptyTitle: { color: '#172033', fontSize: 15, fontWeight: '900' },
});
