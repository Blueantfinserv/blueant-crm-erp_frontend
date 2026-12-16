import { useMemo } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Icon } from 'react-native-paper';
import type { SalesTask } from '../modules/salesManager/tasks/types/tasks';
import { SalesTaskCard } from '../modules/salesManager/tasks/components/SalesTaskCard';
import { buildTeamJoinedLeadDetails } from './salesTeam/teamJoinedLeadSelectors';
import { mapTeamProspectToSalesTask } from './salesTeam/taskMapper';
import { useTeamCreatedClients } from './salesTeam/useTeamCreatedClients';
import { useTeamMeetingPerformance } from './salesTeam/useTeamMeetingPerformance';
import { useTeamProspects } from './salesTeam/useTeamProspects';

export function SalesTeamJoinedLeadsScreen({ userId, employeeId, employeeName, onBack, onOpenDetails }: {
  userId?: string | number;
  employeeId: number;
  employeeName: string;
  onBack: () => void;
  onOpenDetails: (lead: SalesTask) => void;
}) {
  const source = useTeamProspects(userId);
  const meetingPerformance = useTeamMeetingPerformance(userId, source.day, source.prospects);
  const teamClients = useTeamCreatedClients(userId, source.day);
  const width = useWindowDimensions().width;
  const mobile = width < 768;
  const columns = width >= 1100 ? 3 : width >= 650 ? 2 : 1;
  const joinedLeads = useMemo(() => {
    if (!source.prospects || !meetingPerformance.conductedMeetings) return null;
    return buildTeamJoinedLeadDetails(teamClients.members, source.prospects, meetingPerformance.conductedMeetings)
      .find(member => member.employeeId === employeeId)?.joinedLeads ?? [];
  }, [employeeId, meetingPerformance.conductedMeetings, source.prospects, teamClients.members]);
  const error = teamClients.error ?? meetingPerformance.error ?? (source.prospects ? null : source.error);
  const loading = !error && (source.prospects === null || teamClients.loading || meetingPerformance.loading);

  const retry = () => {
    void source.reload();
    void teamClients.reload();
    meetingPerformance.retry();
  };

  return <View style={[styles.page, mobile && styles.mobilePage]}>
    <View style={[styles.header, mobile && styles.mobileHeader]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to dashboard" onPress={onBack} style={styles.backButton}>
        <Icon source="arrow-left" size={20} color="#142039" />
      </Pressable>
      <View style={[styles.headerIcon, mobile && styles.mobileHeaderIcon]}>
        <Icon source="account-group-outline" size={20} color="#2563EB" />
      </View>
      <View style={styles.headerCopy}>
        <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>{employeeName}</Text>
        <Text style={styles.subtitle}>Leads met with TL</Text>
      </View>
      <View style={styles.countBadge}>
        <Text style={styles.countText}>{loading ? '…' : error ? '—' : `${joinedLeads?.length ?? 0} leads`}</Text>
      </View>
    </View>

    <View style={[styles.panel, mobile && styles.mobilePanel]}>
      {loading ? <View style={styles.state}>
        <ActivityIndicator color="#2563EB" />
        <Text style={styles.stateText}>Loading joined leads…</Text>
      </View> : error ? <View style={styles.state}>
        <Icon source="alert-circle-outline" size={28} color="#DC2626" />
        <Text style={styles.errorTitle}>Leads could not be loaded</Text>
        <Text style={styles.errorText}>{error}</Text>
        <Pressable accessibilityRole="button" onPress={retry} style={styles.retryButton}><Text style={styles.retryText}>Retry</Text></Pressable>
      </View> : <FlatList
        key={`joined-leads:${columns}`}
        data={joinedLeads ?? []}
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? styles.gridRow : undefined}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        keyExtractor={(item, index) => String(item.leadId ?? item.leadCode ?? item.uniqueLeadId ?? index)}
        ListEmptyComponent={<View style={styles.state}>
          <Icon source="account-search-outline" size={28} color="#94A3B8" />
          <Text style={styles.emptyTitle}>No TL-joined leads found</Text>
          <Text style={styles.stateText}>This Sales Manager has no active leads with a verified meeting joined by the TL.</Text>
        </View>}
        renderItem={({ item, index }) => <View style={[styles.cardCell, { maxWidth: `${100 / columns}%` }]}>
          <SalesTaskCard
            task={mapTeamProspectToSalesTask(item, index)}
            width="100%"
            actionMode="details"
            assignedTo={item.assignedEmployeeName || employeeName}
            onOpenDetails={onOpenDetails}
          />
        </View>}
      />}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, minHeight: 0, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 8, gap: 12 },
  mobilePage: { paddingHorizontal: 2, paddingTop: 2 },
  header: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 9, borderWidth: 1, borderColor: '#DCE7FA', borderRadius: 16, backgroundColor: '#F6FAFF' },
  mobileHeader: { minHeight: 42, paddingHorizontal: 18, paddingVertical: 4, borderWidth: 0, borderBottomWidth: 1, borderColor: '#DCE5F1', borderRadius: 0, backgroundColor: 'transparent' },
  backButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 17, backgroundColor: '#FFFFFF' },
  headerIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: '#E5EEFF' },
  mobileHeaderIcon: { width: 28, height: 28, borderRadius: 9 },
  headerCopy: { flex: 1, minWidth: 0, gap: 2 },
  title: { color: '#142039', fontSize: 15, fontWeight: '900' },
  subtitle: { color: '#64748B', fontSize: 10, fontWeight: '700' },
  countBadge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: '#E5EEFF' },
  countText: { color: '#2563EB', fontSize: 10, fontWeight: '900' },
  panel: { flex: 1, minHeight: 0, overflow: 'hidden', borderWidth: 1, borderColor: '#DCE7FA', borderRadius: 16, backgroundColor: '#FFFFFF' },
  mobilePanel: { overflow: 'visible', borderWidth: 0, borderRadius: 0, backgroundColor: 'transparent' },
  list: { flex: 1 },
  listContent: { gap: 10, padding: 10 },
  cardCell: { flex: 1, minWidth: 0, flexDirection: 'row' },
  gridRow: { gap: 10 },
  state: { flex: 1, minHeight: 180, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  stateText: { color: '#64748B', fontSize: 12, textAlign: 'center' },
  errorTitle: { color: '#991B1B', fontSize: 14, fontWeight: '800' },
  errorText: { color: '#B91C1C', fontSize: 12, textAlign: 'center' },
  emptyTitle: { color: '#334155', fontSize: 14, fontWeight: '800' },
  retryButton: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: '#ECF2FF' },
  retryText: { color: '#2563EB', fontSize: 12, fontWeight: '800' },
});
