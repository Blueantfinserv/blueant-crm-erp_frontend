import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Icon } from 'react-native-paper';
import { theme } from '../../../../theme/theme';
import { DashboardListCard, DashboardListPeriod } from '../types/dashboard';
import type { LeadResponse } from '../../../../types/lead';
import type { MeetingResponse } from '../../../../types/meeting';
import { leadSearchService } from '../../../../services/LeadSearchService';
import { meetingService } from '../../../../services/MeetingService';
import { clientCreatedService } from '../../../../services/ClientCreatedService';
import { clientHistoryService } from '../../../../services/ClientHistoryService';
import type { ClientMeetingResponse,ClientWorkFollowResponse } from '../../../../types/crm';
import { getCachedClientTaskClients,loadClientTaskQueue } from '../../tasks/clientTaskData';
import { filterConductedMeetingsForEmployee,getConductedMeetingPeriod,mergeConductedMeetings,toConductedMeetingListItem } from './conductedMeetingList';
import { isRemovedLead } from '../../tasks/taskMeetingSelectors';

type Props = {
  list: DashboardListCard;
  userName: string;
  userId?: number;
  employeeCode?: string;
  onBack: () => void;
};

const toCalendarDate = (value?: string) => {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
};

const getPeriod = (dateValue?: string): DashboardListPeriod | null => {
  const date = toCalendarDate(dateValue);
  if (!date) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (date.getTime() === today.getTime()) return 'today';
  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  if (date >= weekStart && date <= today) return 'thisWeek';
  if (date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth()) return 'thisMonth';
  const lastMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const lastMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0);
  if (date >= lastMonthStart && date <= lastMonthEnd) return 'lastMonth';
  return null;
};

const toLeadListItem = (lead: LeadResponse, eventDate = lead.assignmentDate ?? lead.assignedDate ?? lead.assignedAt) => {
  const period = getPeriod(eventDate);
  const resolvedPeriod = period ?? 'lastMonth';
  const assignmentDate = toCalendarDate(eventDate);
  return {
    id: lead.uniqueLeadId ?? lead.leadCode ?? String(lead.leadId),
    primaryText: lead.clientName ?? 'Unnamed prospect',
    secondaryText: [lead.leadStatus, lead.leadStage].filter(Boolean).join(' · ') || 'Prospect',
    dateLabel: assignmentDate
      ? new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(assignmentDate)
      : 'Date unavailable',
    period: resolvedPeriod,
    dateValue: eventDate,
  };
};

const isSameLead = (lead: LeadResponse, meeting: MeetingResponse) => (
  (lead.leadId !== undefined && meeting.leadId === lead.leadId)
  || (Boolean(lead.leadCode) && lead.leadCode === meeting.leadCode)
);

const getClientCreatedDate = (lead: LeadResponse) => {
  const conversionMeeting = [
    ...meetingService.getState().meetings,
    ...meetingService.getVerifiedMeetings(),
  ]
    .filter((meeting) => isSameLead(lead, meeting))
    .filter((meeting) => ['CONVERTED_CLIENT', 'ALREADY_CLIENT'].includes(meeting.leadStatus ?? ''))
    .filter((meeting) => meeting.verificationStatus === 'VERIFIED' || Boolean(meeting.verifiedBy))
    .sort((left, right) => String(right.workflowUpdatedAt ?? right.meetingVerificationDate ?? right.meetingDate ?? '').localeCompare(
      String(left.workflowUpdatedAt ?? left.meetingVerificationDate ?? left.meetingDate ?? ''),
    ))[0];

  return conversionMeeting?.workflowUpdatedAt
    ?? conversionMeeting?.meetingVerificationDate
    ?? conversionMeeting?.meetingDate
    ?? lead.audit?.updatedAt
    ?? lead.assignmentDate
    ?? lead.assignedDate
    ?? lead.assignedAt;
};

const meetingPeriods: readonly { key: DashboardListPeriod; label: string; color: string }[] = [
  { key: 'today', label: 'Today', color: '#2563EB' },
  { key: 'thisWeek', label: 'This Week', color: '#8B5CF6' },
  { key: 'lastMonth', label: 'Last Month', color: '#F97316' },
];

const clientPeriods: readonly { key: DashboardListPeriod; label: string; color: string }[] = [
  { key: 'today', label: 'Today', color: '#2563EB' },
  { key: 'thisWeek', label: 'This Week', color: '#8B5CF6' },
  { key: 'thisMonth', label: 'This Month', color: '#F97316' },
];

const rowColors = [
  { accent: '#2563EB', background: '#F5F9FF', border: '#DBEAFE', soft: '#E8F0FF' },
  { accent: '#8B5CF6', background: '#FAF7FF', border: '#EDE9FE', soft: '#F1EAFF' },
  { accent: '#F97316', background: '#FFF9F4', border: '#FFEDD5', soft: '#FFF0E3' },
  { accent: '#16A34A', background: '#F5FCF7', border: '#DCFCE7', soft: '#E7F8EC' },
] as const;
export function DashboardListScreen({ list, userName, userId, employeeCode, onBack }: Props) {
  const { width } = useWindowDimensions();
  const [period, setPeriod] = useState<DashboardListPeriod>('today');
  const [liveLeadItems, setLiveLeadItems] = useState(list.items);
  const [showRemovedLeads, setShowRemovedLeads] = useState(false);
  const isLiveList = ['lead-collected-list', 'meeting-done-list', 'client-created-list'].includes(list.id);
  const [loading, setLoading] = useState(isLiveList);
  const liveClientMeetingEntriesRef = useRef(new Map<string, { client: ClientWorkFollowResponse; history: ClientMeetingResponse[] }>());
  const meetingHistoryLoadingRef = useRef(false);
  const meetingHistoryErrorRef = useRef<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const isMobile = width < 600;
  const isCompactHeader = width < 980;
  const showPeriodSelector = list.id === 'meeting-done-list' || list.id === 'client-created-list';
  const periods = list.id === 'client-created-list' ? clientPeriods : meetingPeriods;

  useEffect(() => {
    if (!isLiveList) return;
    const refreshCycle = Symbol('dashboard list refresh');
    let disposed = false;
    if (list.id === 'meeting-done-list') liveClientMeetingEntriesRef.current = new Map();
    const dateFormatter = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    let historyScope: number | null = null;
    try { historyScope = clientHistoryService.captureScope(); } catch { historyScope = null; }
    const validHistoryScope = () => !disposed && historyScope !== null && clientHistoryService.isCurrentScope(historyScope);
    const refresh = () => {
      const leads = leadSearchService.getState().leads;
      if (list.id === 'lead-collected-list') {
        setLiveLeadItems(leads
          .filter((lead) => showRemovedLeads ? isRemovedLead(lead.leadStatus) : !isRemovedLead(lead.leadStatus))
          .map((lead) => toLeadListItem(lead)));
      } else if (list.id === 'client-created-list') {
        setLiveLeadItems(clientCreatedService.getState().leads
          .map((lead) => toLeadListItem(lead, getClientCreatedDate(lead))));
      } else {
        const clientEntries = [...liveClientMeetingEntriesRef.current.values()];
        const clientNames = new Map(clientEntries.flatMap(({ client }) => (
          client.clientCode ? [[client.clientCode, client.clientName ?? ''] as const] : []
        )));
        const clientMeetings = filterConductedMeetingsForEmployee(
          clientEntries.flatMap(({ history }) => history),
          employeeCode,
        );
        const prospectMeetings = filterConductedMeetingsForEmployee(meetingService.getConductedMeetingSource(), employeeCode);
        const records = mergeConductedMeetings(prospectMeetings, clientMeetings);
        const items = records.flatMap((meeting) => {
          const period = getConductedMeetingPeriod(meeting.meetingDate);
          const meetingDate = toCalendarDate(meeting.meetingDate);
          if (!period || !meetingDate) return [];
          return [toConductedMeetingListItem(
            meeting,
            period,
            dateFormatter.format(meetingDate),
            meeting.clientCode ? clientNames.get(meeting.clientCode) : undefined,
          )];
        });
        setLiveLeadItems(items);
      }
      const stateError = list.id === 'meeting-done-list'
        ? meetingService.getState().error ?? meetingHistoryErrorRef.current
        : list.id === 'client-created-list'
          ? clientCreatedService.getState().error
          : leadSearchService.getState().error;
      const stateLoading = list.id === 'meeting-done-list'
        ? meetingService.getState().isLoading || meetingHistoryLoadingRef.current
        : list.id === 'client-created-list'
          ? clientCreatedService.getState().isLoading
          : leadSearchService.getState().isLoading;
      setLoadError(stateError);
      setLoading(stateLoading);
    };
    const scheduleRefresh = () => {
      if (disposed || refreshTimer !== undefined) return;
      refreshTimer = setTimeout(() => { refreshTimer = undefined; if (!disposed) refresh(); }, 50);
    };
    const publishHistory = (client: ClientWorkFollowResponse, history: ClientMeetingResponse[]) => {
      const code = client.clientCode?.trim();
      if (code) liveClientMeetingEntriesRef.current.set(code, { client, history });
    };
    if (list.id === 'meeting-done-list') {
      getCachedClientTaskClients().forEach(client => {
        const history = client.clientCode ? clientHistoryService.getSnapshot(client.clientCode).history : undefined;
        if (history !== undefined) publishHistory(client, history);
      });
    }
    const unsubscribeLeads = list.id === 'lead-collected-list' ? leadSearchService.subscribe(refresh) : () => {};
    const unsubscribeMeetings = meetingService.subscribe(list.id === 'meeting-done-list' ? scheduleRefresh : refresh);
    const unsubscribeCreatedClients = list.id === 'client-created-list' ? clientCreatedService.subscribe(refresh) : () => {};
    const unsubscribeClientHistory = list.id === 'meeting-done-list'
      ? clientHistoryService.subscribeInvalidatedHistory((code, history) => {
        const entry = liveClientMeetingEntriesRef.current.get(code);
        if (entry && validHistoryScope()) { publishHistory(entry.client, history); scheduleRefresh(); }
      }) : () => {};
    refresh();
    if (list.id === 'meeting-done-list') {
      if (!meetingService.getState().timestamp && !meetingService.getState().isLoading) void meetingService.loadMeetings(refreshCycle);
      meetingHistoryLoadingRef.current = true;
      meetingHistoryErrorRef.current = null;
      refresh();
      void loadClientTaskQueue({
        historyOnly: true,
        valid: validHistoryScope,
        onHistory: (client, _index, history) => {
          if (disposed) return;
          publishHistory(client, history);
          scheduleRefresh();
        },
        onClients: (clients) => {
          if (disposed) return;
          let updated = false;
          clients.forEach(client => {
            const code = client.clientCode?.trim();
            if (!code) return;
            const history = clientHistoryService.getSnapshot(code).history;
            if (history === undefined) return;
            publishHistory(client, history);
            updated = true;
          });
          if (updated) scheduleRefresh();
        },
        onHistoryError: (_code, error) => {
          if (!disposed) {
            meetingHistoryErrorRef.current = error instanceof Error ? error.message : 'Client meeting history could not be loaded.';
            scheduleRefresh();
          }
        },
        onProgress: (progress) => {
          if (!disposed) {
            meetingHistoryLoadingRef.current = !progress.queueComplete || progress.historyPending > 0;
            scheduleRefresh();
          }
        },
      }).catch((error: unknown) => {
        if (!disposed) {
          meetingHistoryErrorRef.current = error instanceof Error ? error.message : 'Client meetings could not be loaded.';
          meetingHistoryLoadingRef.current = false;
          refresh();
        }
      });
    } else if (list.id === 'client-created-list') {
      void Promise.all([clientCreatedService.loadClients(userId, employeeCode), meetingService.loadMeetings(refreshCycle)]);
    } else if (!leadSearchService.getState().timestamp) {
      void leadSearchService.loadLeads(refreshCycle);
    }
    return () => {
      disposed = true;
      if (refreshTimer !== undefined) clearTimeout(refreshTimer);
      unsubscribeLeads();
      unsubscribeMeetings();
      unsubscribeCreatedClients();
      unsubscribeClientHistory();
    };
  }, [employeeCode, isLiveList, list.id, showRemovedLeads, userId]);
  const visibleItems = useMemo(() => {
    if (!showPeriodSelector) return liveLeadItems;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    const lastMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const lastMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0);
    return liveLeadItems.filter((item) => {
      const date = toCalendarDate(item.dateValue);
      if (!date) return false;
      if (period === 'today') return date.getTime() === today.getTime();
      if (period === 'thisWeek') return date >= weekStart && date <= today;
      if (period === 'thisMonth') return date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth();
      return date >= lastMonthStart && date <= lastMonthEnd;
    });
  }, [liveLeadItems, period, showPeriodSelector]);
  return (
    <View style={styles.screen}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        stickyHeaderIndices={[0]}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.stickyHeader}>
          <View style={[styles.hero, { backgroundColor: list.cardBackgroundColor, borderColor: `${list.accentColor}2E` }]}>
            <View style={[styles.heroCircleLarge, { backgroundColor: `${list.accentColor}0D` }]} />
            <View style={[styles.heroCircleSmall, { backgroundColor: `${list.accentColor}14` }]} />

            <View style={[styles.pageHeader, isCompactHeader && styles.compactPageHeader]}>
              <View style={styles.headerIdentity}>
                <Pressable accessibilityRole="button" accessibilityLabel="Back to dashboard" onPress={onBack} style={styles.backButton}>
                  <Icon source="arrow-left" size={20} color={theme.colors.text} />
                </Pressable>
                <View style={[styles.pageIcon, { backgroundColor: `${list.accentColor}18` }]}>
                  <Icon source={list.icon} size={22} color={list.accentColor} />
                </View>
                <View style={styles.headingCopy}>
                  <View style={styles.eyebrowRow}>
                    <View style={[styles.eyebrowDot, { backgroundColor: list.accentColor }]} />
                    <Text style={[styles.eyebrowText, { color: list.accentColor }]}>PERSONAL ACTIVITY</Text>
                  </View>
                  <Text numberOfLines={1} style={styles.title}>{list.title}</Text>
                  <Text numberOfLines={1} style={styles.subtitle}>Activity assigned to {userName}</Text>
                </View>
              </View>

              {showPeriodSelector ? <View style={[styles.periodSelector, isCompactHeader && styles.compactPeriodSelector, isMobile && styles.mobilePeriodSelector]}>
                {periods.map((option) => {
                  const isActive = option.key === period;
                  return (
                    <Pressable
                      key={option.key}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isActive }}
                      onPress={() => setPeriod(option.key)}
                      style={[
                        styles.periodButton,
                        isMobile && styles.mobilePeriodButton,
                        {
                          backgroundColor: isActive ? option.color : `${option.color}0D`,
                          borderColor: isActive ? option.color : `${option.color}24`,
                        },
                      ]}
                    >
                      <View style={[styles.periodDot, { backgroundColor: isActive ? '#FFFFFF' : option.color }]} />
                      <Text style={[styles.periodText, { color: isActive ? '#FFFFFF' : option.color }]}>
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View> : list.id === 'lead-collected-list' ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={showRemovedLeads ? 'Show active assigned prospects' : 'Show removed prospects'}
                  onPress={() => setShowRemovedLeads((current) => !current)}
                  style={[styles.removedLeadsButton, isCompactHeader && styles.compactPeriodSelector]}
                >
                  <Icon source={showRemovedLeads ? 'account-check-outline' : 'account-remove-outline'} size={15} color={showRemovedLeads ? '#2563EB' : '#DC2626'} />
                  <Text style={[styles.removedLeadsButtonText, { color: showRemovedLeads ? '#2563EB' : '#DC2626' }]}>
                    {showRemovedLeads ? 'Assigned Prospects' : 'Removed Prospects'}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>

        <View style={[styles.listPanel, { borderColor: `${list.accentColor}30` }]}>
        <View style={[styles.listAccentBand, { backgroundColor: list.accentColor }]} />
        <View style={[styles.listHeader, { backgroundColor: `${list.accentColor}0D` }]}>
          <View style={styles.listHeadingGroup}>
            <View style={[styles.headingMarker, { backgroundColor: list.accentColor }]} />
            <Text style={styles.listHeading}>{list.metricLabel}</Text>
          </View>
          <View style={[styles.recordCountBadge, { backgroundColor: `${list.accentColor}14` }]}>
            <Text style={[styles.listPeriod, { color: list.accentColor }]}>{visibleItems.length} records</Text>
          </View>
        </View>

        <View style={styles.rows}>
          {loading && !(list.id === 'meeting-done-list' && visibleItems.length) ? (
            <View style={styles.emptyState}>
              <ActivityIndicator size="small" color={list.accentColor} />
              <Text style={styles.emptyDescription}>Loading records...</Text>
            </View>
          ) : loadError && !(list.id === 'meeting-done-list' && liveLeadItems.length) ? (
            <View style={styles.emptyState}>
              <Icon source="alert-circle-outline" size={30} color="#DC2626" />
              <Text style={styles.emptyTitle}>Records could not be loaded</Text>
              <Text style={styles.emptyDescription}>{loadError}</Text>
            </View>
          ) : visibleItems.length ? (
            visibleItems.map((item, index) => {
              const rowColor = rowColors[index % rowColors.length];

              return (
              <View
                key={item.id}
                style={[
                  styles.row,
                  isMobile && styles.mobileRow,
                  { backgroundColor: rowColor.background, borderColor: rowColor.border },
                ]}
              >
                <View style={[styles.recordNumber, { backgroundColor: rowColor.soft }]}>
                  <Text style={[styles.recordNumberText, { color: rowColor.accent }]}>{index + 1}</Text>
                </View>
                <View style={[styles.recordCopy, isMobile && styles.mobileRecordCopy]}>
                  <Text style={styles.primaryText}>{item.primaryText}</Text>
                  <Text style={styles.secondaryText}>{item.secondaryText}</Text>
                  {list.id === 'meeting-done-list' ? <Text numberOfLines={2} style={styles.remarksText}>Remarks: {item.remarks}</Text> : null}
                </View>
                <View style={[styles.dateBadge, isMobile && styles.mobileDateBadge, { backgroundColor: rowColor.soft }]}>
                  <Icon source="clock-outline" size={14} color={rowColor.accent} />
                  <Text style={[styles.dateText, { color: rowColor.accent }]}>{item.dateLabel}</Text>
                </View>
              </View>
              );
            })
          ) : (
            <View style={styles.emptyState}>
              <Icon source="clipboard-text-outline" size={30} color={theme.colors.subtle} />
              <Text style={styles.emptyTitle}>No records found</Text>
              <Text style={styles.emptyDescription}>No activity was recorded for this period.</Text>
            </View>
          )}
        </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    minHeight: 0,
    width: '100%',
    borderRadius: theme.radius.lg,
    backgroundColor: '#F7F9FD',
  },
  scrollContent: {
    gap: theme.spacing.lg,
    padding: theme.spacing.sm,
    paddingBottom: theme.spacing.xl,
  },
  stickyHeader: {
    paddingBottom: theme.spacing.sm,
    backgroundColor: '#F7F9FD',
    zIndex: 10,
  },
  hero: {
    position: 'relative',
    overflow: 'hidden',
    gap: theme.spacing.lg,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderRadius: theme.radius.xl,
    ...theme.shadow.card,
  },
  heroCircleLarge: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    right: -52,
    top: -96,
  },
  heroCircleSmall: {
    position: 'absolute',
    width: 64,
    height: 64,
    borderRadius: 32,
    right: 132,
    bottom: -34,
  },
  pageHeader: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.lg,
    zIndex: 1,
  },
  compactPageHeader: { flexDirection: 'column', alignItems: 'stretch', gap: theme.spacing.md },
  headerIdentity: {
    minWidth: 0,
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  backButton: {
    width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center',
    backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border,
  },
  pageIcon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  headingCopy: { minWidth: 0, flex: 1 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  eyebrowDot: { width: 5, height: 5, borderRadius: 3 },
  eyebrowText: { fontSize: 8, lineHeight: 11, fontWeight: '900', letterSpacing: 0.8 },
  title: { color: theme.colors.text, fontSize: 20, lineHeight: 26, fontWeight: '900' },
  subtitle: { color: theme.colors.muted, fontSize: 11, lineHeight: 15, fontWeight: '600' },
  periodSelector: {
    flexShrink: 0, marginLeft: 'auto', flexDirection: 'row', padding: 4, gap: 4, borderRadius: theme.radius.md,
    backgroundColor: 'rgba(255,255,255,0.82)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.95)',
    zIndex: 1,
  },
  compactPeriodSelector: { marginLeft: 0, alignSelf: 'flex-end' },
  mobilePeriodSelector: { width: '100%', marginLeft: 0 },
  periodButton: {
    minWidth: 82, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    borderWidth: 1, borderColor: 'transparent', borderRadius: theme.radius.sm,
  },
  mobilePeriodButton: { minWidth: 0, flex: 1, paddingHorizontal: theme.spacing.xs },
  periodDot: { width: 6, height: 6, borderRadius: 3 },
  periodText: { color: theme.colors.muted, fontSize: 11, lineHeight: 15, fontWeight: '800' },
  removedLeadsButton: {
    flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm,
    borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.surface,
  },
  removedLeadsButtonText: { fontSize: 10, lineHeight: 14, fontWeight: '900' },
  listPanel: {
    position: 'relative',
    overflow: 'hidden', borderWidth: 1, borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surface, ...theme.shadow.card,
  },
  listAccentBand: { height: 4, width: '100%' },
  listHeader: {
    minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.lg,
    borderBottomWidth: 1, borderBottomColor: theme.colors.border,
  },
  listHeadingGroup: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  headingMarker: { width: 4, height: 20, borderRadius: 2 },
  listHeading: { color: theme.colors.text, fontSize: 12, fontWeight: '900' },
  recordCountBadge: { paddingHorizontal: theme.spacing.md, paddingVertical: 6, borderRadius: 999 },
  listPeriod: { color: theme.colors.muted, fontSize: 10, fontWeight: '800' },
  rows: { gap: theme.spacing.sm, padding: theme.spacing.md, backgroundColor: '#FBFCFE' },
  row: {
    minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md,
    paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm,
    borderWidth: 1, borderRadius: theme.radius.md,
  },
  mobileRow: {
    minHeight: 88,
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  recordNumber: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  recordNumberText: { fontSize: 11, fontWeight: '900' },
  recordCopy: { minWidth: 0, flex: 1 },
  mobileRecordCopy: { minWidth: 150 },
  primaryText: { color: theme.colors.text, fontSize: 12, lineHeight: 17, fontWeight: '800' },
  secondaryText: { color: theme.colors.muted, fontSize: 10, lineHeight: 14, fontWeight: '600' },
  remarksText: { marginTop: 3, color: '#475569', fontSize: 9, lineHeight: 13, fontWeight: '600' },
  dateBadge: {
    maxWidth: 160, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.sm, paddingVertical: 6, borderRadius: theme.radius.sm,
  },
  mobileDateBadge: {
    maxWidth: '80%',
    marginLeft: 46,
  },
  dateText: { flexShrink: 1, color: theme.colors.muted, fontSize: 9, lineHeight: 12, fontWeight: '700' },
  emptyState: { minHeight: 180, alignItems: 'center', justifyContent: 'center', gap: theme.spacing.xs },
  emptyTitle: { color: theme.colors.text, fontSize: 13, fontWeight: '800' },
  emptyDescription: { color: theme.colors.muted, fontSize: 10, fontWeight: '600' },
});
