import { Badge } from '../components/ui/Badge';
import { Surface } from '../components/ui/Surface';
import { palette, fontTokens } from '../theme/designTokens';
import { CustomDateRangeFilter, type CustomDateRange } from '../components/CustomDateRangeFilter';
import { matchesConductedMeetingDateRange } from '../modules/salesManager/dashboard/components/conductedMeetingList';
import { scopeDashboardRecords } from './salesTeam/dashboardMemberScope';
import { getTeamMeetingPerformance } from './salesTeam/teamMeetingPerformance';
import { useTeamCreatedClients } from './salesTeam/useTeamCreatedClients';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Button as Pressable } from '../components/ui/Button';
import { Input as TextInput } from '../components/ui/Input';
import { Icon } from 'react-native-paper';
import type { TeamProspect } from '../api/meeting';
import type { SalesTask } from '../modules/salesManager/tasks/types/tasks';
import type { LeadResponse } from '../types/lead';
import { createMeetingProspectHighlighter, filterActiveProspectMeetings } from '../modules/salesManager/dashboard/components/meetingProspectHighlight';
import type { ConductedMeetingRecord } from '../modules/salesManager/dashboard/components/conductedMeetingList';
import { mapTeamProspectToSalesTask } from './salesTeam/taskMapper';
import { useTeamProspects } from './salesTeam/useTeamProspects';
import { useTeamMeetingPerformance } from './salesTeam/useTeamMeetingPerformance';

const meetingDateFormatter = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
const rowColors = [
  { accent: palette.primary, background: '#F5F9FF', border: '#DBEAFE', soft: '#E8F0FF' },
  { accent: '#8B5CF6', background: '#FAF7FF', border: '#EDE9FE', soft: '#F1EAFF' },
  { accent: '#F97316', background: '#FFF9F4', border: '#FFEDD5', soft: '#FFF0E3' },
  { accent: palette.success, background: '#F5FCF7', border: '#DCFCE7', soft: '#E7F8EC' },
] as const;

const formatMeetingDate = (value?: string) => {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return 'Date unavailable';
  return meetingDateFormatter.format(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
};

const matchingProspect = (meeting: ConductedMeetingRecord, prospects: readonly TeamProspect[]) => prospects.find(prospect => (
  (meeting.leadId !== undefined && prospect.leadId === meeting.leadId)
  || Boolean(meeting.leadCode && prospect.leadCode === meeting.leadCode)
));

export function SalesTeamMeetingCountScreen({ userId, meetingNumber, onBack, onOpenDetails, employeeId, meetingCountMode = 'atLeast' }: {
  meetingCountMode?: 'atLeast' | 'exact';
  employeeId?: number;
  userId?: string | number;
  meetingNumber: number;
  onBack: () => void;
  onOpenDetails: (task: SalesTask) => void;
}) {
  const [customRange, setCustomRange] = useState<CustomDateRange | null>(null);
  const [search, setSearch] = useState('');
  const source = useTeamProspects(userId);
  const performance = useTeamMeetingPerformance(userId, source.day, source.prospects);
  const width = useWindowDimensions().width;
  const isMobile = width < 768;
  const roster = useTeamCreatedClients(userId, source.day, employeeId !== undefined);
  const scoped = useMemo(() => scopeDashboardRecords(source.prospects, performance.conductedMeetings, null, roster.members, employeeId), [source.prospects, performance.conductedMeetings, roster.members, employeeId]);
  const scopedCounts = useMemo(() => employeeId === undefined ? (meetingCountMode === 'exact' ? performance.exactMeetingsByCount : performance.meetingsByCount)
    : scoped.meetings && scoped.prospects ? getTeamMeetingPerformance(scoped.meetings, scoped.prospects)[meetingCountMode === 'exact' ? 'exactMeetingsByCount' : 'meetingsByCount'] : null,
    [employeeId, meetingCountMode, performance.exactMeetingsByCount, performance.meetingsByCount, scoped]);
  const meetingCandidates = scopedCounts?.[meetingNumber - 1] ?? null;
  const prospects = useMemo<LeadResponse[]>(() => (scoped.prospects ?? []).map(prospect => ({
    leadId: prospect.leadId,
    leadCode: prospect.leadCode,
    mobileNumber: prospect.mobileNumber,
    leadStatus: prospect.leadStatus,
  })), [scoped.prospects]);
  const meetings = useMemo(() => meetingCandidates && scoped.prospects ? filterActiveProspectMeetings(meetingCandidates, prospects) : null, [meetingCandidates, scoped.prospects, prospects]);
  const highlightProspect = useMemo(
    () => createMeetingProspectHighlighter(prospects, [], Boolean(scoped.prospects)),
    [prospects, scoped.prospects],
  );
  const rows = useMemo(() => (meetings ?? []).filter(meeting => !customRange || matchesConductedMeetingDateRange(meeting.meetingDate, customRange.from, customRange.to)).map(meeting => ({
    meeting,
    historyBadge: highlightProspect(meeting),
    prospect: source.prospects ? matchingProspect(meeting, source.prospects) : undefined,
  })).filter(({ meeting, prospect }) => !search.trim() || [meeting.clientName, meeting.mobileNumber, meeting.leadCode, meeting.meetingCode, prospect?.clientName, prospect?.mobileNumber, prospect?.leadCode, prospect?.uniqueLeadId].some(value => value?.toLowerCase().includes(search.trim().toLowerCase()))), [highlightProspect, meetings, source.prospects, customRange, search]);
  const historicalCount = rows.filter(row => row.historyBadge).length;
  const error = (employeeId !== undefined ? roster.error : null) ?? performance.error ?? (!source.prospects ? source.error : null);
  const loading = !error && (performance.loading || meetings === null);

  const openDetails = (meeting: ConductedMeetingRecord, prospect: TeamProspect | undefined, index: number) => {
    onOpenDetails(mapTeamProspectToSalesTask({
      ...prospect,
      leadId: meeting.leadId ?? prospect?.leadId,
      leadCode: meeting.leadCode ?? prospect?.leadCode,
      clientName: meeting.clientName ?? prospect?.clientName,
      mobileNumber: meeting.mobileNumber ?? prospect?.mobileNumber,
      lastMeetingDate: meeting.meetingDate,
      lastRemarks: meeting.meetingRemarks ?? meeting.remarks,
      meetingId: meeting.id,
      meetingCode: meeting.meetingCode,
      meetingTitle: meeting.meetingTitle,
      meetingNumber: meeting.meetingNumber,
      meetingStatus: 'COMPLETED',
    }, index));
  };

  return <View style={[styles.page, isMobile && styles.mobilePage]}>
    <View style={[styles.hero, isMobile && styles.mobileHero]}>
      {!isMobile ? <><View style={styles.heroCircleLarge} /><View style={styles.heroCircleSmall} /></> : null}
      <View style={styles.pageHeader}>
        <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Back to dashboard" onPress={onBack} style={styles.backButton}>
          <Icon source="arrow-left" size={20} color="#142039" />
        </Pressable>
        <View style={[styles.pageIcon, isMobile && styles.mobilePageIcon]}><Icon source="account-group-outline" size={22} color={palette.primary} /></View>
        <Text accessibilityRole="header" style={[styles.title, isMobile && styles.mobileTitle]}>Meeting Frequency</Text>
      </View>
      <View style={[styles.headerFilters, isMobile && styles.mobileHeaderFilters]}>
        <View style={styles.searchBox}>
          <Icon source="magnify" size={18} color={palette.muted} />
          <TextInput preserveLayout accessibilityLabel="Search meeting frequency leads" placeholder="Search name, mobile or code" placeholderTextColor={palette.subtle} value={search} onChangeText={setSearch} maxLength={100} style={styles.searchInput} />
          {search ? <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Clear meeting frequency search" onPress={() => setSearch('')} hitSlop={6}><Icon source="close-circle" size={16} color={palette.subtle} /></Pressable> : null}
        </View>
        <CustomDateRangeFilter value={customRange} onChange={setCustomRange} />
      </View>
    </View>

    <Surface preserveLayout style={[styles.listPanel, isMobile && styles.mobileListPanel]}>
      <View style={[styles.accentBand, isMobile && styles.mobileAccentBand]} />
      <View style={[styles.listHeader, isMobile && styles.mobileListHeader]}>
        <View style={styles.listHeadingGroup}>
          <View style={styles.headingMarker} />
          <Text style={styles.listHeading}>Leads with completed meetings</Text>
        </View>
        <Badge preserveLayout style={[styles.recordCountBadge, isMobile && styles.mobileRecordCountBadge]}>
          <Text style={styles.recordCountText}>{loading ? 'Loading…' : error ? 'Unavailable' : `${rows.length.toLocaleString('en-IN')} records`}</Text>
        </Badge>
      </View>

      {historicalCount > 0 ? <View style={styles.historyNotice}>
        <Icon source="information-outline" size={15} color="#A16207" />
        <Text style={styles.historyNoticeText}>
          {`${historicalCount} ${historicalCount === 1 ? 'record is' : 'records are'} outside active prospects. Highlighted below.`}
        </Text>
      </View> : null}

      {loading ? <View style={styles.emptyState}><ActivityIndicator color={palette.primary} /><Text style={styles.muted}>Loading team meeting history…</Text></View>
        : error ? <View style={styles.emptyState}>
          <Icon source="alert-circle-outline" size={30} color={palette.danger} />
          <Text style={styles.emptyTitle}>Records could not be loaded</Text>
          <Text style={styles.warning}>{error}</Text>
          <Pressable preserveLayout accessibilityRole="button" onPress={() => {
            performance.retry(); if (employeeId !== undefined) void roster.reload();
            if (!source.prospects && source.error) void source.reload();
          }} style={styles.retry}><Text style={styles.retryText}>Retry</Text></Pressable>
        </View>
          : <FlatList
            data={rows}
            style={styles.list}
            contentContainerStyle={[styles.rows, isMobile && styles.mobileRows]}
            keyExtractor={({ meeting }, index) => meeting.meetingCode ?? `${meeting.leadId ?? meeting.leadCode ?? 'lead'}:${index}`}
            ListEmptyComponent={<View style={styles.emptyState}>
              <Icon source="clipboard-text-outline" size={30} color={palette.subtle} />
              <Text style={styles.emptyTitle}>No records found</Text>
              <Text style={styles.muted}>No leads have {meetingCountMode === 'exact' ? 'exactly' : 'at least'} {meetingNumber} verified, conducted meetings.</Text>
            </View>}
            renderItem={({ item, index }) => {
              const color = rowColors[index % rowColors.length];
              return <View style={[
                styles.row,
                isMobile && styles.mobileRow,
                { backgroundColor: isMobile ? palette.white : color.background, borderColor: isMobile ? '#FDBA9A' : color.border },
                item.historyBadge && styles.historicalRow,
              ]}>
                <View style={[styles.recordNumber, { backgroundColor: color.soft }]}>
                  <Text style={[styles.recordNumberText, { color: color.accent }]}>{index + 1}</Text>
                </View>
                <View style={styles.recordCopy}>
                  <Text numberOfLines={1} style={styles.primaryText}>{item.meeting.clientName ?? item.prospect?.clientName ?? 'Unnamed prospect'}</Text>
                  {item.historyBadge ? <Badge preserveLayout accessibilityLabel={`${item.historyBadge.label}. ${item.historyBadge.reason}`} style={styles.historyBadge}>
                    <Icon source="history" size={12} color="#A16207" />
                    <Text style={styles.historyBadgeText}>{item.historyBadge.label}</Text>
                  </Badge> : null}
                  <Text style={styles.secondaryText}>{meetingCountMode === 'exact' ? 'Exactly' : 'At least'} {meetingNumber} meetings conducted</Text>
                </View>
                <Pressable preserveLayout
                  accessibilityRole="button"
                  accessibilityLabel={`Details for ${item.meeting.clientName ?? item.prospect?.clientName ?? 'prospect'}`}
                  onPress={() => openDetails(item.meeting, item.prospect, index)}
                  hitSlop={6}
                  style={[styles.detailsButton, { backgroundColor: color.soft }]}
                >
                  <Text style={[styles.detailsText, { color: color.accent }]}>Details</Text>
                  <Icon source="chevron-right" size={13} color={color.accent} />
                </Pressable>
                <View style={[styles.dateBadge, isMobile && styles.mobileDateBadge, { backgroundColor: color.soft }]}>
                  <Icon source="clock-outline" size={14} color={color.accent} />
                  <Text style={[styles.dateText, { color: color.accent }]}>{formatMeetingDate(item.meeting.meetingDate)}</Text>
                </View>
              </View>;
            }}
          />}
    </Surface>
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, minHeight: 0, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8, gap: 24 },
  mobilePage: { paddingHorizontal: 2, paddingTop: 2, gap: 10 },
  hero: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 76, position: 'relative', overflow: 'hidden', justifyContent: 'center', borderRadius: 24, borderWidth: 1, borderColor: '#DBEAFE', backgroundColor: '#F6FAFF', paddingHorizontal: 16 },
  mobileHero: { flexDirection: 'column', alignItems: 'stretch', gap: 10, minHeight: 38, overflow: 'visible', borderWidth: 0, borderRadius: 0, borderBottomWidth: 1, borderBottomColor: '#DCE5F1', backgroundColor: 'transparent', paddingHorizontal: 18, paddingTop: 2, paddingBottom: 8 },
  heroCircleLarge: { position: 'absolute', width: 180, height: 180, borderRadius: 90, right: -54, top: -98, backgroundColor: '#2563EB0D' },
  heroCircleSmall: { position: 'absolute', width: 80, height: 80, borderRadius: 40, right: 92, bottom: -48, backgroundColor: '#2563EB14' },
  pageHeader: { flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerFilters: { minWidth: 0, maxWidth: '100%', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  mobileHeaderFilters: { width: '100%' },
  searchBox: { flexGrow: 1, flexShrink: 1, minWidth: 140, height: 36, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, borderWidth: 1, borderColor: '#DCE5F1', borderRadius: 9, backgroundColor: palette.white },
  searchInput: { flex: 1, minWidth: 0, height: 34, paddingVertical: 0, fontSize: fontTokens.bodySmall, color: '#1E3353' },
  backButton: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#FFF', borderWidth: 1, borderColor: palette.border, alignItems: 'center', justifyContent: 'center' },
  pageIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#E5EEFF', alignItems: 'center', justifyContent: 'center' },
  mobilePageIcon: { width: 30, height: 30, borderRadius: 15 },
  title: { color: '#142039', fontSize: fontTokens.heading, fontWeight: '900' },
  mobileTitle: { fontSize: 15, lineHeight: 18 },
  listPanel: { flex: 1, minHeight: 0, overflow: 'hidden', borderWidth: 1, borderColor: '#DCE7FA', borderRadius: 18, backgroundColor: '#FFF' },
  mobileListPanel: { overflow: 'visible', borderWidth: 0, borderRadius: 0, backgroundColor: 'transparent' },
  accentBand: { height: 4, backgroundColor: palette.primary },
  mobileAccentBand: { height: 0 },
  listHeader: { minHeight: 48, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, backgroundColor: '#F4F7FF' },
  mobileListHeader: { minHeight: 30, paddingVertical: 0, paddingHorizontal: 18, backgroundColor: 'transparent' },
  listHeadingGroup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headingMarker: { width: 4, height: 20, borderRadius: 2, backgroundColor: palette.primary },
  listHeading: { color: '#142039', fontSize: fontTokens.body, fontWeight: '900' },
  recordCountBadge: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, backgroundColor: '#E5EEFF' },
  mobileRecordCountBadge: { paddingHorizontal: 0, paddingVertical: 0, borderRadius: 0, backgroundColor: 'transparent' },
  recordCountText: { color: palette.primary, fontSize: fontTokens.small, fontWeight: '800' },
  historyNotice: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: palette.warningSoft },
  historyNoticeText: { flex: 1, color: '#A16207', fontSize: fontTokens.small, lineHeight: 16 },
  list: { flex: 1 },
  rows: { padding: 10, gap: 8 },
  mobileRows: { paddingHorizontal: 18, gap: 12 },
  row: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderWidth: 1, borderRadius: 14 },
  mobileRow: { minHeight: 0, flexWrap: 'wrap', padding: 14, borderRadius: 18, shadowColor: palette.text, shadowOpacity: 0.09, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  recordNumber: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  recordNumberText: { fontSize: fontTokens.bodySmall, fontWeight: '900' },
  recordCopy: { flex: 1, minWidth: 120, gap: 3 },
  primaryText: { color: '#172033', fontSize: fontTokens.body, fontWeight: '800' },
  secondaryText: { color: '#697F9A', fontSize: fontTokens.caption, lineHeight: 14 },
  historicalRow: { borderLeftWidth: 4, borderLeftColor: '#D99A20', borderColor: '#F0D497', backgroundColor: '#FFFBF0' },
  historyBadge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4, paddingHorizontal: 7, paddingVertical: 3, marginVertical: 2, borderRadius: 7, backgroundColor: '#FEF3C7' },
  historyBadgeText: { color: '#92400E', fontSize: fontTokens.caption, lineHeight: 14, fontWeight: '700', flexShrink: 1 },
  detailsButton: { paddingVertical: 6, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 2, borderRadius: 999 },
  detailsText: { fontSize: fontTokens.caption, fontWeight: '700' },
  dateBadge: { paddingVertical: 7, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999 },
  mobileDateBadge: { marginLeft: 48 },
  dateText: { fontSize: fontTokens.caption, fontWeight: '700' },
  emptyState: { flex: 1, padding: 24, alignItems: 'center', justifyContent: 'center', gap: 10 },
  emptyTitle: { color: '#172033', fontSize: fontTokens.bodyMedium, fontWeight: '800', textAlign: 'center' },
  muted: { color: '#697F9A', fontSize: fontTokens.bodySmall, textAlign: 'center' },
  warning: { color: palette.warning, textAlign: 'center', fontSize: fontTokens.bodySmall },
  retry: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: '#ECF2FF' },
  retryText: { color: palette.primary, fontWeight: '700', fontSize: fontTokens.bodySmall },
});
