import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Icon } from 'react-native-paper';
import { InlineCalendar } from '../../../../screens/salesCoordinator/components/CoordinatorCalendars';
import { theme } from '../../../../theme/theme';
import { DashboardListCard, DashboardListPeriod } from '../types/dashboard';
import type { LeadResponse } from '../../../../types/lead';
import type { SalesTask } from '../../tasks/types/tasks';
import { mapMeetingToSalesTask } from '../../tasks/taskMappers';
import type { MeetingResponse } from '../../../../types/meeting';
import { leadSearchService } from '../../../../services/LeadSearchService';
import { meetingService } from '../../../../services/MeetingService';
import { clientCreatedService } from '../../../../services/ClientCreatedService';
import { clientHistoryService } from '../../../../services/ClientHistoryService';
import type { ClientMeetingResponse,ClientWorkFollowResponse } from '../../../../types/crm';
import { getCachedClientTaskClients,loadClientTaskQueue } from '../../tasks/clientTaskData';
import { filterConductedMeetingsForEmployee,getConductedMeetingPeriod,mergeConductedMeetings,toConductedMeetingListItem,matchesConductedMeetingDateRange,getLeadsByCompletedMeetingCount, getLeadsByExactCompletedMeetingCounts } from './conductedMeetingList';
import { isRemovedLead } from '../../tasks/taskMeetingSelectors';
import { getClientsByConductedMeetingCount } from './conductedMeetingList';
import { createMeetingProspectHighlighter, filterActiveProspectMeetings } from './meetingProspectHighlight';
import { getClientConversionDate } from './clientConversionDate';
import { buildMeetingStatusLeadGroups } from '../meetingTrends';
import type { MeetingStatusCategory } from '../meetingTrends';
import { paginateMeetingStatusListItems } from '../meetingStatusListUtils';

type Props = {
  list: DashboardListCard;
  userId?: number;
  employeeCode?: string;
  includeClientMeetings?: boolean;
  initialPeriod?: DashboardListPeriod;
  meetingNumber?: number;
  meetingCountMode?: 'atLeast' | 'exact';
  meetingStatusCategory?: MeetingStatusCategory;
  onBack: () => void;
  onOpenDetails?: (task: SalesTask) => void;
  externalState?: { loading: boolean; error: string | null };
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

const toLeadListItem = (lead: LeadResponse, eventDate?: string) => {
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

const getClientCreatedDate = (lead: LeadResponse) => {
  return getClientConversionDate(lead, [
    ...meetingService.getPendingVerificationMeetings(),
    ...meetingService.getVerifiedMeetings(),
    ...meetingService.getConductedMeetingSource(),
  ]);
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
export function DashboardListScreen({ list, userId, employeeCode, includeClientMeetings = false, initialPeriod = 'today', meetingNumber, meetingCountMode = 'atLeast', meetingStatusCategory, onBack, onOpenDetails, externalState }: Props) {
  const { width } = useWindowDimensions();
  const [period, setPeriod] = useState<DashboardListPeriod | 'custom'>(initialPeriod);
  const [customRange, setCustomRange] = useState({ from: '', to: '' });
  const [draftRange, setDraftRange] = useState({ from: '', to: '' });
  const [dateTarget, setDateTarget] = useState<'from' | 'to'>('from');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [liveLeadItems, setLiveLeadItems] = useState(list.items);
  const [showRemovedLeads, setShowRemovedLeads] = useState(false);
  const [statusPage, setStatusPage] = useState(0);
  const isMeetingStatusList = list.id === 'meeting-status-list';
  const isLiveList = !externalState && ['lead-collected-list', 'meeting-done-list', 'client-created-list', 'meeting-number-list', 'meeting-status-list'].includes(list.id);
  const [internalLoading, setLoading] = useState(isLiveList);
  const loading = externalState?.loading ?? internalLoading;
  const liveClientMeetingEntriesRef = useRef(new Map<string, { client: ClientWorkFollowResponse; history: ClientMeetingResponse[] }>());
  const meetingHistoryLoadingRef = useRef(false);
  const meetingHistoryErrorRef = useRef<string | null>(null);
  const [internalError, setLoadError] = useState<string | null>(null);
  const loadError = externalState?.error ?? internalError;
  const isMobile = width < 600;
  const isCompactHeader = width < 980;
  const showPeriodSelector = list.id === 'meeting-done-list' || list.id === 'client-created-list';
  const periods = list.id === 'client-created-list' ? clientPeriods : includeClientMeetings ? meetingPeriods.map(option => option.key === 'lastMonth' ? { ...option, key: 'thisMonth' as const, label: 'This Month' } : option) : meetingPeriods;

  useEffect(() => {
    if (externalState) setLiveLeadItems(list.items);
  }, [list.id, list.items, externalState?.loading, externalState?.error]);

  useEffect(() => {
    if (!isLiveList) return;
    const refreshCycle = Symbol('dashboard list refresh');
    const needsClientHistory = includeClientMeetings && (list.id === 'meeting-done-list' || list.id === 'meeting-number-list');
    let disposed = false;
    if (list.id === 'meeting-done-list' || needsClientHistory) liveClientMeetingEntriesRef.current = new Map();
    meetingHistoryLoadingRef.current = false;
    meetingHistoryErrorRef.current = null;
    const dateFormatter = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    let historyScope: number | null = null;
    if (includeClientMeetings) {
      try { historyScope = clientHistoryService.captureScope(); } catch { historyScope = null; }
    }
    const validHistoryScope = () => !disposed && historyScope !== null && clientHistoryService.isCurrentScope(historyScope);
    const refresh = () => {
      const leadSnapshot = leadSearchService.getState();
      const leads = leadSnapshot.leads;
      const highlightProspect = createMeetingProspectHighlighter(leads, meetingService.getState().meetings ?? [],
        !includeClientMeetings && Boolean(leadSnapshot.timestamp) && !leadSnapshot.isLoading && !leadSnapshot.error);
      if (isMeetingStatusList) {
        const category = meetingStatusCategory;
        const groups = category ? buildMeetingStatusLeadGroups({
          leads,
          meetings: meetingService.getVerifiedMeetings(),
          employeeCode,
          userId,
          leadsReady: !leadSearchService.getState().isLoading && !leadSearchService.getState().error,
          meetingsReady: !meetingService.getState().isLoading && !meetingService.getState().error,
        }) : null;
        const matchingLeads = groups && category ? groups[category] : [];
        const meetingCount = category === 'twice' ? 2 : category === 'once' ? 1 : 0;
        setLiveLeadItems(matchingLeads.map(lead => ({
          id: lead.uniqueLeadId ?? lead.leadCode ?? String(lead.leadId),
          primaryText: lead.clientName ?? 'Unnamed prospect',
          secondaryText: [lead.leadStatus, lead.leadStage].filter(Boolean).join(' · ') || 'Prospect',
          mobileNumber: lead.mobileNumber ?? lead.alternateMobileNumber,
          dateLabel: category === 'visitedNotMet' ? 'Visited but not met in the last 30 days' : `${meetingCount} valid ${meetingCount === 1 ? 'meeting' : 'meetings'}`,
          period: 'lastMonth',
        })));
      } else if (list.id === 'lead-collected-list') {
        setLiveLeadItems(leads
          .filter((lead) => showRemovedLeads ? isRemovedLead(lead.leadStatus) : !isRemovedLead(lead.leadStatus))
          .map((lead) => toLeadListItem(lead, lead.assignmentDate ?? lead.assignedDate ?? lead.assignedAt)));
      } else if (list.id === 'client-created-list') {
        setLiveLeadItems(clientCreatedService.getState().leads
          .map((lead) => toLeadListItem(lead, getClientCreatedDate(lead))));
      } else if (list.id === 'meeting-number-list') {
        if (includeClientMeetings) {
          const records = [...liveClientMeetingEntriesRef.current.values()].flatMap(({ client, history }) => history.map(meeting => ({
            ...meeting, clientCode: meeting.clientCode ?? client.clientCode, clientName: meeting.clientName ?? client.clientName,
          })));
          const matching = getClientsByConductedMeetingCount(filterConductedMeetingsForEmployee(records, employeeCode), meetingNumber ?? 0);
          setLiveLeadItems(matching.map(meeting => ({
            ...toConductedMeetingListItem(meeting, 'lastMonth', `At least ${meetingNumber} meetings conducted`),
            id: meeting.clientCode ?? meeting.meetingCode ?? '',
            secondaryText: `At least ${meetingNumber} meetings conducted`,
            mobileNumber: meeting.mobileNumber,
          })));
        } else {
        const verifiedMeetings = meetingService.getVerifiedMeetings();
        const completedMeetingCount = meetingNumber ?? 0;
        const matchingMeetings = meetingNumber
          ? meetingCountMode === 'exact'
            ? getLeadsByExactCompletedMeetingCounts(filterActiveProspectMeetings(verifiedMeetings, leads), meetingNumber)[meetingNumber - 1]
            : getLeadsByCompletedMeetingCount(filterActiveProspectMeetings(verifiedMeetings, leads), meetingNumber)
          : [];
        setLiveLeadItems(matchingMeetings.map((meeting) => {
          const date = toCalendarDate(meeting.meetingDate);
          const itemPeriod = getConductedMeetingPeriod(meeting.meetingDate) ?? 'lastMonth';
          const matchingLead = leads.find((lead) => (
            (meeting.leadId !== undefined && lead.leadId === meeting.leadId)
            || (Boolean(meeting.leadCode) && lead.leadCode === meeting.leadCode)
          ));
          const item = toConductedMeetingListItem(
            meeting,
            itemPeriod,
            date ? dateFormatter.format(date) : 'Date unavailable',
            matchingLead?.clientName,
          );
          return { ...item, historyBadge: highlightProspect(meeting), secondaryText: `${meetingCountMode === 'exact' ? 'Exactly' : 'At least'} ${completedMeetingCount} meetings conducted`, detailsTask: mapMeetingToSalesTask(meeting as MeetingResponse, 0, matchingLead) };
        }));
        }
      } else {
        const clientEntries = [...liveClientMeetingEntriesRef.current.values()];
        const clientNames = new Map(clientEntries.flatMap(({ client }) => (
          client.clientCode ? [[client.clientCode, client.clientName ?? ''] as const] : []
        )));
        const clientMeetings = filterConductedMeetingsForEmployee(
          clientEntries.flatMap(({ history }) => history),
          employeeCode,
        );
        const prospectMeetings = filterConductedMeetingsForEmployee([
          ...meetingService.getPendingVerificationMeetings(),
          ...meetingService.getVerifiedMeetings(),
          ...meetingService.getConductedMeetingSource(),
        ], employeeCode);
        const records = mergeConductedMeetings(prospectMeetings, clientMeetings);
        const items = records.flatMap((meeting) => {
          const period = getConductedMeetingPeriod(meeting.meetingDate);
          const meetingDate = toCalendarDate(meeting.meetingDate);
          if (!meetingDate) return [];
          return [{ ...toConductedMeetingListItem(
            meeting,
            period ?? 'lastMonth',
            dateFormatter.format(meetingDate),
            meeting.clientCode ? clientNames.get(meeting.clientCode) : undefined,
          ), historyBadge: highlightProspect(meeting) }];
        });
        setLiveLeadItems(items);
      }
      const stateError = list.id === 'meeting-done-list' || list.id === 'meeting-number-list' || isMeetingStatusList
        ? meetingService.getState().error ?? (isMeetingStatusList ? leadSearchService.getState().error : null) ?? meetingHistoryErrorRef.current
        : list.id === 'client-created-list'
          ? clientCreatedService.getState().error
          : leadSearchService.getState().error;
      const stateLoading = list.id === 'meeting-done-list' || list.id === 'meeting-number-list' || isMeetingStatusList
        ? meetingService.getState().isLoading || meetingHistoryLoadingRef.current
          || ((list.id === 'meeting-number-list' || isMeetingStatusList) && leadSearchService.getState().isLoading)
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
    if (needsClientHistory) {
      getCachedClientTaskClients().forEach(client => {
        const history = client.clientCode ? clientHistoryService.getSnapshot(client.clientCode).history : undefined;
        if (history !== undefined) publishHistory(client, history);
      });
    }
    const unsubscribeLeads = list.id === 'lead-collected-list' || list.id === 'meeting-number-list' || (!includeClientMeetings && list.id === 'meeting-done-list') || isMeetingStatusList
      ? leadSearchService.subscribe(refresh) : () => {};
    const unsubscribeMeetings = meetingService.subscribe(
      list.id === 'meeting-done-list' || list.id === 'meeting-number-list' || isMeetingStatusList ? scheduleRefresh : refresh,
    );
    const unsubscribeCreatedClients = list.id === 'client-created-list' ? clientCreatedService.subscribe(refresh) : () => {};
    const unsubscribeClientHistory = needsClientHistory
      ? clientHistoryService.subscribeInvalidatedHistory((code, history) => {
        const entry = liveClientMeetingEntriesRef.current.get(code);
        if (entry && validHistoryScope()) { publishHistory(entry.client, history); scheduleRefresh(); }
      }) : () => {};
    refresh();
    if (!includeClientMeetings && list.id === 'meeting-done-list' && !leadSearchService.getState().timestamp) void leadSearchService.loadLeads(refreshCycle);
    if (list.id === 'meeting-done-list' || needsClientHistory) {
      if (!meetingService.getState().timestamp && !meetingService.getState().isLoading) void meetingService.loadMeetings(refreshCycle);
      meetingHistoryLoadingRef.current = includeClientMeetings;
      meetingHistoryErrorRef.current = null;
      refresh();
      if (includeClientMeetings) void loadClientTaskQueue({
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
    } else if (list.id === 'meeting-number-list') {
      if (!meetingService.getState().timestamp) void meetingService.loadMeetings(refreshCycle);
      if (!leadSearchService.getState().timestamp) void leadSearchService.loadLeads(refreshCycle);
    } else if (isMeetingStatusList) {
      if (!meetingService.getState().timestamp && !meetingService.getState().isLoading) void meetingService.loadMeetings(refreshCycle);
      if (!leadSearchService.getState().timestamp && !leadSearchService.getState().isLoading) void leadSearchService.loadLeads(refreshCycle);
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
  }, [employeeCode, includeClientMeetings, isLiveList, isMeetingStatusList, list.id, meetingNumber, meetingCountMode, meetingStatusCategory, showRemovedLeads, userId]);
  const periodFilteredItems = useMemo(() => {
    if (!showPeriodSelector) return liveLeadItems;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    const lastMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const lastMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0);
    return liveLeadItems.filter((item) => {
      if (period === 'custom') return matchesConductedMeetingDateRange(item.dateValue, customRange.from, customRange.to);
      const date = toCalendarDate(item.dateValue);
      if (!date) return false;
      if (period === 'today') return date.getTime() === today.getTime();
      if (period === 'thisWeek') return date >= weekStart && date <= today;
      if (period === 'thisMonth') return date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth();
      return date >= lastMonthStart && date <= lastMonthEnd;
    });
  }, [liveLeadItems, period, showPeriodSelector, customRange]);
  const matchingStatusItems = periodFilteredItems;
  const historicalCount = periodFilteredItems.filter(item => item.historyBadge).length;
  const statusPageResult = paginateMeetingStatusListItems(matchingStatusItems, statusPage);
  const safeStatusPage = statusPageResult.currentPage;
  const statusPageCount = statusPageResult.totalPages;
  const visibleItems = isMeetingStatusList
    ? statusPageResult.items
    : matchingStatusItems;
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
                  <Text numberOfLines={isMeetingStatusList ? 2 : 1} style={[styles.title, isCompactHeader && styles.compactTitle]}>{list.id === 'meeting-number-list' ? 'Meeting Frequency' : list.title}</Text>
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
                      <Text style={[styles.periodText, isMobile && styles.mobilePeriodText, { color: isActive ? '#FFFFFF' : option.color }]}>
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
                {showPeriodSelector ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={period === 'custom' ? `Custom Date Range: ${customRange.from} to ${customRange.to}` : 'Choose custom date range'}
                    accessibilityState={{ selected: period === 'custom' }}
                    onPress={() => { setDraftRange(customRange); setDateTarget('from'); setCalendarOpen(true); }}
                    style={[styles.periodButton, isMobile && styles.mobilePeriodButton, {
                      backgroundColor: period === 'custom' ? '#0F766E' : '#F0FDFA',
                      borderColor: '#0F766E',
                    }]}
                  >
                    <Icon source="calendar-month-outline" size={16} color={period === 'custom' ? '#FFFFFF' : '#0F766E'} />
                    <Text style={[styles.periodText, isMobile && styles.mobilePeriodText, { color: period === 'custom' ? '#FFFFFF' : '#0F766E' }]}>
                      {isMobile ? 'Custom' : period === 'custom' ? `${customRange.from} – ${customRange.to}` : 'Custom Date Range'}
                    </Text>
                  </Pressable>
                ) : null}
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
            <Text style={[styles.listPeriod, { color: list.accentColor }]}>{isMeetingStatusList ? matchingStatusItems.length : visibleItems.length} records</Text>
          </View>
        </View>

        {historicalCount > 0 ? <View style={styles.historyNotice}>
          <Icon source="information-outline" size={15} color="#A16207" />
          <Text style={styles.historyNoticeText}>{`${historicalCount} ${historicalCount === 1 ? 'record is' : 'records are'} outside active prospects. Highlighted below.`}</Text>
        </View> : null}
        <View style={styles.rows}>
          {loading && !(list.id === 'meeting-done-list' && visibleItems.length) ? (
            <View style={styles.emptyState}>
              <ActivityIndicator size="small" color={list.accentColor} />
              <Text style={styles.emptyDescription}>Loading records...</Text>
            </View>
          ) : loadError && !((list.id === 'meeting-done-list' || list.id === 'meeting-number-list' || isMeetingStatusList) && liveLeadItems.length) ? (
            <View style={styles.emptyState}>
              <Icon source="alert-circle-outline" size={30} color="#DC2626" />
              <Text style={styles.emptyTitle}>Records could not be loaded</Text>
              <Text style={styles.emptyDescription}>{loadError}</Text>
            </View>
          ) : visibleItems.length ? (
            visibleItems.map((item, index) => {
              const rowColor = rowColors[((isMeetingStatusList ? safeStatusPage * 10 : 0) + index) % rowColors.length];

              return (
              <View
                key={item.id}
                style={[
                  styles.row,
                  isMobile && styles.mobileRow,
                  { backgroundColor: rowColor.background, borderColor: rowColor.border },
                  item.historyBadge && styles.historicalRow,
                ]}
              >
                <View style={[styles.recordNumber, { backgroundColor: rowColor.soft }]}>
                  <Text style={[styles.recordNumberText, { color: rowColor.accent }]}>{index + 1}</Text>
                </View>
                <View style={[styles.recordCopy, isMobile && styles.mobileRecordCopy]}>
                  <Text style={styles.primaryText}>{item.primaryText}</Text>
                  {item.historyBadge ? <View accessibilityLabel={`${item.historyBadge.label}. ${item.historyBadge.reason}`} style={styles.historyBadge}>
                    <Icon source="history" size={12} color="#A16207" />
                    <Text style={styles.historyBadgeText}>{item.historyBadge.label}</Text>
                  </View> : null}
                  <Text style={styles.secondaryText}>{item.secondaryText}</Text>
                  {isMeetingStatusList && item.mobileNumber ? <Text style={styles.remarksText}>{item.mobileNumber}</Text> : null}
                  {list.id === 'meeting-done-list' ? <Text numberOfLines={2} style={styles.remarksText}>Remarks: {item.remarks}</Text> : null}
                </View>
                {(list.id === 'meeting-number-list' || list.id === 'client-contact-cycle-list') && item.detailsTask && onOpenDetails ? <Pressable accessibilityRole="button" accessibilityLabel={`Details for ${item.primaryText}`} onPress={() => onOpenDetails(item.detailsTask!)} hitSlop={6} style={{ paddingVertical: 4, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 2, borderRadius: 999, backgroundColor: rowColor.soft }}><Text style={{ color: rowColor.accent, fontWeight: '700', fontSize: 10 }}>Details</Text><Icon source="chevron-right" size={13} color={rowColor.accent} /></Pressable> : null}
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
        {isMeetingStatusList && matchingStatusItems.length > 0 ? (
          <View style={styles.statusPagination}>
            <Text style={styles.statusPaginationText}>
              Showing {safeStatusPage * 10 + 1}–{Math.min((safeStatusPage + 1) * 10, matchingStatusItems.length)} of {matchingStatusItems.length}
            </Text>
            <View style={styles.statusPaginationActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous page"
                accessibilityState={{ disabled: safeStatusPage === 0 }}
                disabled={safeStatusPage === 0}
                onPress={() => setStatusPage(current => Math.max(0, current - 1))}
                style={[styles.statusPageButton, safeStatusPage === 0 && styles.statusPageButtonDisabled]}
              >
                <Text style={styles.statusPageButtonText}>Previous</Text>
              </Pressable>
              <Text style={styles.statusPaginationText}>{safeStatusPage + 1} / {statusPageCount}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next page"
                accessibilityState={{ disabled: safeStatusPage >= statusPageCount - 1 }}
                disabled={safeStatusPage >= statusPageCount - 1}
                onPress={() => setStatusPage(current => Math.min(statusPageCount - 1, current + 1))}
                style={[styles.statusPageButton, safeStatusPage >= statusPageCount - 1 && styles.statusPageButtonDisabled]}
              >
                <Text style={styles.statusPageButtonText}>Next</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        </View>
      </ScrollView>
      <Modal transparent visible={calendarOpen} animationType="fade" onRequestClose={() => setCalendarOpen(false)}>
        <Pressable style={styles.rangeBackdrop} onPress={() => setCalendarOpen(false)}>
          <Pressable style={styles.rangeCard} onPress={(event) => event.stopPropagation()}>
            <ScrollView>
              <Text style={styles.rangeTitle}>Custom Date Range</Text>
              <View style={styles.rangeFields}>
                {(['from', 'to'] as const).map((target) => (
                  <Pressable key={target} accessibilityRole="button" onPress={() => setDateTarget(target)}
                    style={[styles.rangeField, dateTarget === target && styles.rangeFieldActive]}>
                    <Text style={styles.periodText}>{target === 'from' ? 'From date' : 'To date'}</Text>
                    <Text>{draftRange[target] || 'Choose date'}</Text>
                  </Pressable>
                ))}
              </View>
              <InlineCalendar key={dateTarget} value={draftRange[dateTarget]} onSelect={(value) => {
                setDraftRange((current) => ({ ...current, [dateTarget]: value }));
                if (dateTarget === 'from') setDateTarget('to');
              }} />
              {draftRange.from && draftRange.to && draftRange.from > draftRange.to
                ? <Text style={styles.rangeError}>To date must be on or after From date.</Text> : null}
              <View style={styles.rangeActions}>
                <Pressable accessibilityRole="button" accessibilityLabel="Clear custom date range"
                  onPress={() => {
                    setCustomRange({ from: '', to: '' });
                    setDraftRange({ from: '', to: '' });
                    setDateTarget('from');
                    setPeriod('today');
                    setCalendarOpen(false);
                  }} style={styles.periodButton}>
                  <Text style={{ color: '#B91C1C', fontWeight: '700' }}>Clear</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => setCalendarOpen(false)} style={styles.periodButton}>
                  <Text>Cancel</Text>
                </Pressable>
                <Pressable accessibilityRole="button" disabled={!draftRange.from || !draftRange.to || draftRange.from > draftRange.to}
                  onPress={() => { setCustomRange(draftRange); setPeriod('custom'); setCalendarOpen(false); }}
                  style={[styles.rangeApply, (!draftRange.from || !draftRange.to || draftRange.from > draftRange.to) && { opacity: 0.4 }]}>
                  <Text style={styles.rangeApplyText}>Apply</Text>
                </Pressable>
              </View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  historicalRow: { borderLeftWidth: 4, borderLeftColor: '#D99A20', borderColor: '#F0D497', backgroundColor: '#FFFBF0' },
  historyBadge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4, paddingHorizontal: 7, paddingVertical: 3, marginVertical: 3, borderRadius: 7, backgroundColor: '#FEF3C7' },
  historyBadgeText: { fontSize: 10, lineHeight: 14, fontWeight: '700', color: '#92400E', flexShrink: 1 },
  historyNotice: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: '#FFFBEB' },
  historyNoticeText: { flex: 1, fontSize: 11, lineHeight: 16, color: '#92400E' },
  rangeBackdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 16, backgroundColor: 'rgba(15,23,42,0.4)' },
  rangeCard: { width: '100%', maxWidth: 390, maxHeight: '90%', padding: 20, borderRadius: 18, backgroundColor: '#FFFFFF' },
  rangeTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A', marginBottom: 16 },
  rangeFields: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  rangeField: { flex: 1, gap: 6, padding: 10, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10 },
  rangeFieldActive: { borderColor: '#0F766E', backgroundColor: '#F0FDFA' },
  rangeError: { color: '#B91C1C', marginTop: 10 },
  rangeActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 16 },
  rangeApply: { paddingVertical: 10, paddingHorizontal: 24, borderRadius: 8, backgroundColor: '#0F766E' },
  rangeApplyText: { color: '#FFFFFF', fontWeight: '700' },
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
  title: { color: theme.colors.text, fontSize: 20, lineHeight: 26, fontWeight: '900' },
  compactTitle: { fontSize: 14, lineHeight: 18, letterSpacing: -0.2 },
  periodSelector: {
    flexShrink: 0, marginLeft: 'auto', flexDirection: 'row', padding: 4, gap: 4, borderRadius: theme.radius.md,
    backgroundColor: 'rgba(255,255,255,0.82)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.95)',
    zIndex: 1,
  },
  compactPeriodSelector: { marginLeft: 0, alignSelf: 'flex-end' },
  mobilePeriodSelector: { width: '100%', marginLeft: 0, flexWrap: 'nowrap', gap: 2, padding: 3 },
  periodButton: {
    minWidth: 82, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    borderWidth: 1, borderColor: 'transparent', borderRadius: theme.radius.sm,
  },
  mobilePeriodButton: { minWidth: 0, flex: 1, flexBasis: 0, paddingHorizontal: 2, paddingVertical: 6, gap: 3 },
  periodDot: { width: 6, height: 6, borderRadius: 3 },
  periodText: { color: theme.colors.muted, fontSize: 11, lineHeight: 15, fontWeight: '800' },
  mobilePeriodText: { fontSize: 8, lineHeight: 10, flexShrink: 1 },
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
  statusPagination: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  statusPaginationActions: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  statusPaginationText: { color: theme.colors.muted, fontSize: 11, fontWeight: '700' },
  statusPageButton: {
    minWidth: 74,
    alignItems: 'center',
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.surface,
  },
  statusPageButtonDisabled: { opacity: 0.45 },
  statusPageButtonText: { color: theme.colors.primary, fontSize: 10, fontWeight: '800' },
});
