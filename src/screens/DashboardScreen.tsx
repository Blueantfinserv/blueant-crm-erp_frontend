import { fontTokens } from '../theme/designTokens';
import type { BusinessEntry, BusinessPeriod } from './dashboard/businessGenerated';
import { useClientCreatedMetrics } from './dashboard/useClientCreatedMetrics';
import { meetingTargets } from './dashboard/dashboardTargets';
import { ServiceRequestButton } from './dashboard/ServiceRequestButton';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AppState, Modal, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Button as Pressable } from '../components/ui/Button';
import { dashboardGreeting, nextGreetingDelay } from '../modules/salesManager/dashboard/greeting';
import { isOverdueTaskDate, previousVerifiedMeetingDate, taskLastUpdatedDate } from '../modules/salesManager/tasks/overdueTasks';
import { theme } from '../theme/theme';
import { AuthRole, AuthUser } from '../types/auth';
import { NavigationItem } from '../navigation/navigationConfig';
import { AnalyticsCard } from '../components/superAdminDashboard/AnalyticsCard';
import { DashboardSkeleton, EmptyState, ErrorState, LeaderboardSkeleton, PerformanceTableSkeleton, TeamPerformanceSkeleton } from '../components/superAdminDashboard/DashboardStates';
import { FilterBar } from '../components/superAdminDashboard/FilterBar';
import { InsightCard } from '../components/superAdminDashboard/InsightCard';
import { CurrentWeekPerformanceSection } from '../components/superAdminDashboard/CurrentWeekPerformanceSection';
import { AdditionalPerformanceSection } from '../components/superAdminDashboard/AdditionalPerformanceSection';
import { dashboardLeaderboardCards, dashboardSecondaryPerformanceGroups, dashboardTeamPerformanceGroups } from './dashboard/dashboardData';
import { useDashboardDatePicker } from './dashboard/useDashboardDatePicker';
import { useClientConductedMetrics } from './dashboard/useClientConductedMetrics';
import { useBusinessGenerated } from './dashboard/useBusinessGenerated';
import { useOtherMeetings } from './dashboard/useOtherMeetings';
import { BusinessGeneratedSummary, BusinessGeneratedTrend } from './dashboard/BusinessGeneratedWidgets';
import { TodayOverviewSection } from '../modules/salesManager/dashboard/components/TodayOverviewSection';
import { ClientTaskOverviewSection } from '../modules/salesManager/dashboard/components/ClientTaskOverviewSection';
import { todayOverviewData, smTaskOverviewCards } from '../modules/salesManager/dashboard/mock/todayOverviewData';
import { SalesActivitySection } from '../modules/salesManager/dashboard/components/SalesActivitySection';
import { salesActivityData } from '../modules/salesManager/dashboard/mock/salesActivityData';
import { MeetingStatusTrendsSection } from '../modules/salesManager/dashboard/components/MeetingStatusTrendsSection';
import { buildMeetingTrends } from '../modules/salesManager/dashboard/meetingTrends';
import type { MeetingStatusCategory } from '../modules/salesManager/dashboard/meetingTrends';
import { LeadMeetingPerformanceSection } from '../modules/salesManager/dashboard/components/LeadMeetingPerformanceSection';
import { DashboardListsSection } from '../modules/salesManager/dashboard/components/DashboardListsSection';
import { dashboardListsData } from '../modules/salesManager/dashboard/mock/dashboardListsData';
import { DashboardListCard, DashboardListPeriod, DashboardListSelection, DashboardTaskFilter, SalesActivityCard } from '../modules/salesManager/dashboard/types/dashboard';
import { ConversionPerformanceSection } from '../modules/salesManager/dashboard/components/ConversionPerformanceSection';
import { conversionPerformanceData } from '../modules/salesManager/dashboard/mock/conversionPerformanceData';
import { FrontendExperience, isSalesWorkspaceExperience } from '../navigation/roleExperience';
import { meetingService } from '../services/MeetingService';
import { getCompletedMeetingCounts, getLeadsByExactCompletedMeetingCounts, isConductedMeeting, mergeConductedMeetings } from '../modules/salesManager/dashboard/components/conductedMeetingList';
import { filterActiveProspectMeetings } from '../modules/salesManager/dashboard/components/meetingProspectHighlight';
import { getClientConversionDate } from '../modules/salesManager/dashboard/components/clientConversionDate';
import { leadSearchService } from '../services/LeadSearchService';
import { clientCreatedService } from '../services/ClientCreatedService';
import type { MeetingQueueState } from '../types/meeting';
import type { LeadSearchState } from '../types/lead';
import { getActionableTaskMeetings, getTaskSchedule, isHiddenCompletedLead, isRemovedLead } from '../modules/salesManager/tasks/taskMeetingSelectors';
import { matchesAssignmentTaskFilter } from '../modules/salesManager/tasks/SalesManagerTasksScreen';
const salesIcon = require('../../assets/perfomancecardlogo.png');
const meetingsIcon = require('../../assets/meetingcardlogo.png');
const convertedClientIcon = require('../../assets/convertedclientcardlogo.png');
const teamIcon = require('../../assets/teamcardlogo.png');

type Props = {
  onOpenBusiness?: (period: BusinessPeriod, entries: BusinessEntry[]) => void;
  onLogout: () => void;
  role: AuthRole | null;
  title: string;
  subtitle: string;
  menuItems: NavigationItem[];
  user: AuthUser | null;
  onMenuItemPress: (item: NavigationItem) => void;
  dashboardState?: 'loading' | 'success' | 'empty' | 'error';
  onRetryDashboard?: () => void;
  onOpenDashboardList?: (listId: DashboardListCard['id'], selection?: DashboardListSelection) => void;
  onOpenMeetingStatus?: (category: MeetingStatusCategory) => void;
  onOpenTaskFilter?: (filter: DashboardTaskFilter) => void;
  experience: FrontendExperience;
};

const insightCards = [
  'Reserved for future revenue widgets, forecasting overlays, and executive alerts.',
  'Reserved for future funnel efficiency widgets and conversion variance breakdowns.',
  'Reserved for future branch-level engagement widgets and SLA compliance metrics.',
  'Reserved for future portfolio health widgets and exception monitoring panels.',
];

export function DashboardScreen({ onOpenBusiness, onLogout, role, user, onMenuItemPress, menuItems, experience, dashboardState = 'success', onRetryDashboard = () => {}, onOpenDashboardList = () => {}, onOpenMeetingStatus = () => {}, onOpenTaskFilter = () => {} }: Props) {
  const { width } = useWindowDimensions();
  const isCompactAnalyticsLayout = width < 768;
  const period = 'Current Week';
  const currentDate = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());
  const { calendarDays, datePicker, openDatePicker, closeDatePicker, shiftViewedMonth, selectCalendarDay, displayedDateFilter } =
    useDashboardDatePicker();

  const displayName = user?.fullName ?? 'Executive';
  const isSuperAdmin = experience === 'SUPER_ADMIN';
  const isSalesWorkspace = isSalesWorkspaceExperience(experience);
  const isLayoutOnlyDashboard = role === 'RELATIONSHIP_MANAGER' || role === 'SALES_COORDINATOR';
  const hasSalesDashboardLayout = role === 'SALES_MANAGER' || isLayoutOnlyDashboard;
  const createdClients = useClientCreatedMetrics(isLayoutOnlyDashboard, user?.employeeId, user?.id);
  const clientConducted = useClientConductedMetrics(isLayoutOnlyDashboard, user?.employeeId, user?.id);
  const business = useBusinessGenerated(isLayoutOnlyDashboard, user?.employeeId, user?.id);
  const otherMeetings = useOtherMeetings(isLayoutOnlyDashboard, user?.employeeId, user?.fullName);
  const isLoading = dashboardState === 'loading';
  const isEmpty = dashboardState === 'empty';
  const isError = dashboardState === 'error';
  const [meetingState, setMeetingState] = useState<MeetingQueueState>(() => meetingService.getState());
  const [leadState, setLeadState] = useState<LeadSearchState>(() => leadSearchService.getState());
  const [clientCreatedState, setClientCreatedState] = useState(() => clientCreatedService.getState());
  const [greeting, setGreeting] = useState(() => dashboardGreeting(new Date()));
  const greetingTextRef = useRef<Text>(null);
  const greetingLabel = `${greeting}${width < 768 ? ' ' : '\n'}${user?.fullName?.trim().split(/\s+/)[0] || 'Executive'} 👋`;
  const greetingMaxFontSize = width >= 1024 ? 22 : width < 360 ? 22 : width < 768 ? 24 : 28;

  useLayoutEffect(() => {
    if (Platform.OS !== 'web' || !hasSalesDashboardLayout) return;
    const element = greetingTextRef.current as unknown as HTMLElement | null;
    const container = element?.parentElement;
    if (!element || !container) return;
    let disposed = false;
    let lastWidth = -1;
    const fit = (force = false) => {
      if (disposed || (!force && container.clientWidth === lastWidth)) return;
      lastWidth = container.clientWidth;
      if (!lastWidth) return;
      element.style.fontSize = `${greetingMaxFontSize}px`;
      // React Native Web does not implement adjustsFontSizeToFit. Measure the
      // actual text, including the emoji, rather than estimating by name length.
      if (element.scrollWidth > element.clientWidth) {
        element.style.fontSize = `${Math.max(1, Math.floor(greetingMaxFontSize * (element.clientWidth - 2) / element.scrollWidth))}px`;
      }
    };
    fit();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => fit()) : undefined;
    observer?.observe(container);
    void document.fonts?.ready.then(() => fit(true)).catch(() => undefined);
    return () => { disposed = true; observer?.disconnect(); };
  }, [greetingLabel, greetingMaxFontSize, width, hasSalesDashboardLayout]);

  useEffect(() => {
    if (!hasSalesDashboardLayout) return;
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      clearTimeout(timer);
      const now = new Date();
      setGreeting(dashboardGreeting(now));
      timer = setTimeout(update, nextGreetingDelay(now) + 50);
    };
    update();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') update();
    });
    return () => { clearTimeout(timer); subscription.remove(); };
  }, [hasSalesDashboardLayout]);

  useEffect(() => {
    if (!isSalesWorkspace) return;
    const refreshCycle = Symbol('dashboard refresh');
    let disposed = false;
    const unsubscribeMeetings = meetingService.subscribe(setMeetingState);
    const unsubscribeLeads = leadSearchService.subscribe(setLeadState);
    // App establishes the authenticated employee scope in its parent effect.
    // Start after that effect so its reset cannot invalidate these initial reads.
    void Promise.resolve().then(() => {
      if (disposed) return;
      if (isLayoutOnlyDashboard) {
        void meetingService.ensureLoaded();
        void leadSearchService.ensureLoaded();
        return;
      }
      if (!meetingService.getState().isLoading) void meetingService.loadMeetings(refreshCycle);
      if (!leadSearchService.getState().isLoading) void leadSearchService.loadLeads(refreshCycle);
    });
    return () => {
      disposed = true;
      unsubscribeMeetings();
      unsubscribeLeads();
    };
  }, [isSalesWorkspace, isLayoutOnlyDashboard, user?.id, user?.employeeId]);

  useEffect(() => {
    if (role !== 'SALES_MANAGER') return;
    let disposed = false;
    const unsubscribe = clientCreatedService.subscribe(setClientCreatedState);
    void Promise.resolve().then(() => {
      if (disposed || clientCreatedService.getState().isLoading) return;
      void clientCreatedService.loadClients(
        typeof user?.id === 'number' ? user.id : undefined,
        user?.employeeId,
      );
    });
    return () => {
      disposed = true;
      unsubscribe();
    };
  }, [role, user?.employeeId, user?.id]);

  const salesOverviewCards = useMemo(() => {
    const actionableMeetings = getActionableTaskMeetings(meetingState.meetings, leadState.leads);
    const meetingHistory = Array.from(
      new Map(
        [
          ...meetingState.meetings,
          ...meetingService.getPendingVerificationMeetings(),
          ...meetingService.getVerifiedMeetings(),
        ]
          .map((meeting) => [meeting.meetingCode ?? String(meeting.id ?? ''), meeting] as const)
          .filter(([meetingCode]) => Boolean(meetingCode)),
      ).values(),
    );
    const meetingLeadKeys = new Set(actionableMeetings.flatMap((meeting) => [
      meeting.leadId !== undefined ? `id:${meeting.leadId}` : '',
      meeting.leadCode ? `code:${meeting.leadCode}` : '',
    ]).filter(Boolean));
    const actionableLeads = leadState.leads
      .filter((lead) => !isHiddenCompletedLead(lead.leadStatus) && !isRemovedLead(lead.leadStatus))
      .filter((lead) => [lead.leadId !== undefined ? `id:${lead.leadId}` : '', lead.leadCode ? `code:${lead.leadCode}` : ''].filter(Boolean).every((key) => !meetingLeadKeys.has(key)));
    const getLeadTaskDate = (lead: (typeof actionableLeads)[number]) => meetingHistory
      .filter((meeting) => Boolean(meeting.nextMeetingDate) && (
        (lead.leadId !== undefined && meeting.leadId === lead.leadId)
        || (Boolean(lead.leadCode) && lead.leadCode === meeting.leadCode)
        || Boolean(lead.mobileNumber && meeting.mobileNumber && lead.mobileNumber.replace(/\D/g, '') === meeting.mobileNumber.replace(/\D/g, ''))
      ))
      .sort((left, right) => String(right.workflowUpdatedAt ?? right.updatedAt ?? right.lastModifiedDate ?? right.meetingDate ?? '').localeCompare(
        String(left.workflowUpdatedAt ?? left.updatedAt ?? left.lastModifiedDate ?? left.meetingDate ?? ''),
      ))[0]?.nextMeetingDate ?? lead.nextPlanDate ?? lead.assignmentDate ?? lead.assignedDate ?? lead.assignedAt;
    const todayTasks = actionableMeetings.filter((meeting) => getTaskSchedule(meeting.meetingDate) === 'Today').length
      + actionableLeads.filter((lead) => matchesAssignmentTaskFilter(getLeadTaskDate(lead), 'Today')).length;
    const pendingTasks = actionableMeetings.filter((meeting) => getTaskSchedule(meeting.meetingDate) === 'Pending').length
      + actionableLeads.filter((lead) => matchesAssignmentTaskFilter(getLeadTaskDate(lead), 'Pending')).length;
    if (role === 'SALES_MANAGER' || isLayoutOnlyDashboard) {
      const overdueMeetings = new Set(actionableMeetings.filter(meeting => {
        const lead = leadState.leads.find(candidate => (
          (meeting.leadId !== undefined && candidate.leadId === meeting.leadId)
          || (Boolean(meeting.leadCode) && candidate.leadCode === meeting.leadCode)
        ));
        return isOverdueTaskDate(taskLastUpdatedDate(lead, previousVerifiedMeetingDate(meeting, meetingHistory)));
      }));
      const overdueLeads = new Set(actionableLeads.filter(lead => isOverdueTaskDate(taskLastUpdatedDate(lead))));
      const overdueTasks = overdueMeetings.size + overdueLeads.size;
      const normalPendingTasks = actionableMeetings.filter(meeting => (
        getTaskSchedule(meeting.meetingDate) === 'Pending' && !overdueMeetings.has(meeting)
      )).length + actionableLeads.filter(lead => (
        matchesAssignmentTaskFilter(getLeadTaskDate(lead), 'Pending') && !overdueLeads.has(lead)
      )).length;
      const futureTasks = actionableMeetings.filter(meeting => getTaskSchedule(meeting.meetingDate) === 'Future 3 Days').length
        + actionableLeads.filter(lead => matchesAssignmentTaskFilter(getLeadTaskDate(lead), 'Future 3 Days')).length;
      const allTasks = actionableLeads.length + actionableMeetings.length;
      const cards = smTaskOverviewCards({ today: todayTasks, overdue: overdueTasks, pending: normalPendingTasks, taskToDo: todayTasks + overdueTasks + normalPendingTasks, future: futureTasks, allTasks })
        .map(card => isLayoutOnlyDashboard && !['todays-meetings', 'task-to-do', 'future-3-days', 'all-task'].includes(card.id)
          ? { ...card, value: '-' }
          : card.id === 'all-task' && !isLayoutOnlyDashboard ? { ...card, title: 'All Prospect' } : card);
      // A fresh read must not hide values already available for this account.
      const waitingForLeads = (leadState.isLoading || leadState.error) && !leadState.timestamp && leadState.leads.length === 0;
      const waitingForMeetings = (meetingState.isLoading || meetingState.error) && !meetingState.timestamp && meetingState.meetings.length === 0;
      return waitingForLeads || waitingForMeetings
        ? cards.map(card => card.scoreDetails || (isLayoutOnlyDashboard && !['todays-meetings', 'task-to-do', 'future-3-days', 'all-task'].includes(card.id))
          ? card
          : { ...card, value: '—' })
        : cards;
    }
    return todayOverviewData.map((card) => {
      if (card.id === 'todays-meetings') return { ...card, value: todayTasks };
      if (card.id === 'pending-meetings') return { ...card, value: pendingTasks };
      return card;
    });
  }, [leadState.leads, leadState.timestamp, leadState.isLoading, leadState.error, meetingState.meetings, meetingState.timestamp, meetingState.isLoading, meetingState.error, role, isLayoutOnlyDashboard]);

  const salesActivityCards = useMemo<readonly SalesActivityCard[]>(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    const lastMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const lastMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0);
    const asDate = (value?: string) => {
      const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
      return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
    };
    const countForPeriods = (values: readonly (string | undefined)[]) => values.reduce((counts, value) => {
      const date = asDate(value);
      if (!date) return counts;
      if (date.getTime() === today.getTime()) counts.today += 1;
      if (date >= weekStart && date <= today) counts.week += 1;
      if (date >= lastMonthStart && date <= lastMonthEnd) counts.lastMonth += 1;
      return counts;
    }, { today: 0, week: 0, lastMonth: 0 });
    const clientDates = leadState.leads
      .filter((lead) => ['CONVERTED', 'ALREADY_CLIENT'].includes(String(lead.leadStatus ?? '').toUpperCase()))
      .map((lead) => lead.audit?.updatedAt ?? lead.assignmentDate ?? lead.assignedDate ?? lead.assignedAt);
    const meetingDates = meetingService.getVerifiedMeetings()
      .filter((meeting) => meeting.verificationStatus === 'VERIFIED' || Boolean(meeting.verifiedBy))
      .filter(isConductedMeeting)
      .map((meeting) => meeting.meetingDate);
    const clients = countForPeriods(clientDates);
    const meetings = countForPeriods(meetingDates);
    return salesActivityData.map((card) => {
      if (card.id === 'clients-created' && card.type === 'summary') return { ...card, values: [{ label: 'Today', value: clients.today }, { label: 'This Week', value: clients.week }, { label: 'Last Month', value: clients.lastMonth }] };
      if (card.id === 'meetings-done' && card.type === 'summary') return { ...card, values: [{ label: 'Today Meeting', value: meetings.today }, { label: 'This Week Meeting', value: meetings.week }, { label: 'Last Month Meeting', value: meetings.lastMonth }] };
      return card;
    });
  }, [leadState.leads, meetingState.meetings]);

  const leadMeetingPerformance = useMemo(() => {
    if (isLayoutOnlyDashboard) return {
      clientMetrics: [
        { label: 'This Week', value: '-', period: 'thisWeek' as DashboardListPeriod },
        { label: 'This Month', value: '-', period: 'thisMonth' as DashboardListPeriod },
        { label: 'Last Month', value: '-', period: 'lastMonth' as DashboardListPeriod },
      ],
      meetingMetrics: [
        { label: 'Today', value: '-', period: 'today' as DashboardListPeriod },
        { label: 'This Week', value: '-', period: 'thisWeek' as DashboardListPeriod },
        { label: 'Last Month', value: '-', period: 'lastMonth' as DashboardListPeriod },
      ],
      exactMeetingCounts: Array<number | null>(10).fill(null),
      meetingCounts: Array<number | null>(10).fill(null),
      outsideMeetingCounts: Array<number | null>(10).fill(null),
      totalMeetingCount: null,
      clientError: null,
      meetingError: null,
    };
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    const thisMonthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const lastMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const lastMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0);
    const asDate = (value?: string) => {
      const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
      return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
    };
    const countDates = (values: readonly (string | undefined)[]) => values.reduce((counts, value) => {
      const date = asDate(value);
      if (!date) return counts;
      if (date.getTime() === today.getTime()) counts.today += 1;
      if (date >= weekStart && date <= today) counts.week += 1;
      if (date >= thisMonthStart && date <= today) counts.thisMonth += 1;
      if (date >= lastMonthStart && date <= lastMonthEnd) counts.lastMonth += 1;
      return counts;
    }, { today: 0, week: 0, thisMonth: 0, lastMonth: 0 });
    const meetingHistory = [
      ...meetingService.getPendingVerificationMeetings(),
      ...meetingService.getVerifiedMeetings(),
      ...meetingService.getConductedMeetingSource(),
    ];
    const clientDates = clientCreatedState.leads.map((lead) => getClientConversionDate(lead, meetingHistory));
    const verifiedMeetings = meetingService.getVerifiedMeetings()
      .filter((meeting) => meeting.verificationStatus === 'VERIFIED' || Boolean(meeting.verifiedBy))
      .filter(isConductedMeeting);
    const meetings = countDates(verifiedMeetings.map((meeting) => meeting.meetingDate));
    const clients = countDates(clientDates);
    const waitingForClients = (clientCreatedState.isLoading || clientCreatedState.error !== null)
      && clientCreatedState.leads.length === 0;
    const waitingForMeetings = (meetingState.isLoading || meetingState.error !== null)
      && !meetingState.timestamp && verifiedMeetings.length === 0;
    const graphReady = !waitingForMeetings && Boolean(leadState.timestamp) && !leadState.isLoading && !leadState.error;
    const activeGraphMeetings = graphReady ? filterActiveProspectMeetings(verifiedMeetings, leadState.leads) : [];

    return {
      clientMetrics: [
        { label: 'This Week', value: waitingForClients ? '—' : clients.week, target: 2, period: 'thisWeek' as DashboardListPeriod },
        { label: 'This Month', value: waitingForClients ? '—' : clients.thisMonth, target: 8, period: 'thisMonth' as DashboardListPeriod },
        { label: 'Last Month', value: waitingForClients ? '—' : clients.lastMonth, target: 8, period: 'lastMonth' as DashboardListPeriod },
      ],
      meetingMetrics: [
        { label: 'Today', value: waitingForMeetings ? '—' : meetings.today, target: 8, period: 'today' as DashboardListPeriod },
        { label: 'This Week', value: waitingForMeetings ? '—' : meetings.week, target: 40, period: 'thisWeek' as DashboardListPeriod },
        { label: 'Last Month', value: waitingForMeetings ? '—' : meetings.lastMonth, target: 160, period: 'lastMonth' as DashboardListPeriod },
      ],
      exactMeetingCounts: !graphReady ? Array<number | null>(10).fill(null) : getLeadsByExactCompletedMeetingCounts(activeGraphMeetings).map(rows => rows.length),
      meetingCounts: !graphReady ? Array<number | null>(10).fill(null)
        : getCompletedMeetingCounts(activeGraphMeetings),
      totalMeetingCount: !graphReady ? null : mergeConductedMeetings(activeGraphMeetings).length,
      clientError: clientCreatedState.error,
      meetingError: meetingState.error ?? (!graphReady ? leadState.error : null),
    };
  }, [clientCreatedState, leadState, meetingState, isLayoutOnlyDashboard]);

  const meetingTrends = useMemo(() => isLayoutOnlyDashboard ? buildMeetingTrends({
    leads: [], clients: [], meetings: [], conversionHistory: [],
    leadsReady: false, meetingsReady: false, clientsReady: false,
  }) : role === 'SALES_MANAGER' ? buildMeetingTrends({
    leads: leadState.leads,
    clients: clientCreatedState.leads,
    meetings: meetingService.getVerifiedMeetings(),
    conversionHistory: [...meetingService.getPendingVerificationMeetings(), ...meetingService.getVerifiedMeetings(), ...meetingService.getConductedMeetingSource()],
    employeeCode: user?.employeeId,
    userId: user?.id,
    leadsReady: !leadState.isLoading && !leadState.error,
    meetingsReady: !meetingState.isLoading && !meetingState.error,
    clientsReady: !clientCreatedState.isLoading && !clientCreatedState.error,
  }) : null, [role, isLayoutOnlyDashboard, leadState, meetingState, clientCreatedState, user?.id, user?.employeeId]);

  if (!isSuperAdmin) {
    return (
      <View style={styles.container}>
        <View style={styles.shell}>
          {isSalesWorkspace ? (
            <>
              {hasSalesDashboardLayout ? (
                <View style={[styles.smTopRow, width < 1024 && styles.smTopStack, width < 768 && styles.smTopPhone]}>
                <View style={[styles.greeting, width >= 1024 && styles.greetingInline, width < 768 && styles.greetingMobile]}>
                  <Text ref={greetingTextRef} accessibilityRole="header" numberOfLines={width < 768 ? 1 : 2} adjustsFontSizeToFit minimumFontScale={0.1} style={[
                    styles.greetingText,
                    width < 1024 && styles.greetingTextTablet,
                    width < 768 && styles.greetingTextMobile,
                    width < 360 && styles.greetingTextNarrow,
                    width >= 1024 && styles.greetingTextInline,
                  ]}>
                    {greetingLabel}
                  </Text>
                  <ServiceRequestButton compact={width < 768} />
                </View>
                {isLayoutOnlyDashboard ? <ClientTaskOverviewSection onOpenTaskFilter={onOpenTaskFilter} employeeCode={user?.employeeId} /> : <TodayOverviewSection cards={salesOverviewCards} onOpenTaskFilter={onOpenTaskFilter} dashboardLayout />}
                </View>
              ) : <TodayOverviewSection cards={salesOverviewCards} onOpenTaskFilter={onOpenTaskFilter} />}
              {hasSalesDashboardLayout ? (
                <>
                  <LeadMeetingPerformanceSection
                    animateBars
                    showSecondCoverageGraph={role === 'RELATIONSHIP_MANAGER'}
                    contactCycles={isLayoutOnlyDashboard ? clientConducted.contactCycles : undefined}
                    cycleError={isLayoutOnlyDashboard ? clientConducted.cycleError : null}
                    clientMetrics={isLayoutOnlyDashboard ? createdClients.metrics : leadMeetingPerformance.clientMetrics}
                    meetingMetrics={isLayoutOnlyDashboard ? clientConducted.metrics.map((metric, index) => ({ ...metric, target: meetingTargets(role === 'RELATIONSHIP_MANAGER' ? 'RELATIONSHIP_MANAGER' : 'SALES_COORDINATOR')[index] })) : leadMeetingPerformance.meetingMetrics}
                    exactMeetingCounts={isLayoutOnlyDashboard ? undefined : leadMeetingPerformance.exactMeetingCounts}
                    meetingCounts={isLayoutOnlyDashboard ? clientConducted.meetingCounts : leadMeetingPerformance.meetingCounts}
                    totalMeetingCount={isLayoutOnlyDashboard ? clientConducted.totalMeetingCount : leadMeetingPerformance.totalMeetingCount}
                    meetingEntityLabel={isLayoutOnlyDashboard ? 'clients' : 'leads'}
                    businessGeneratedLayout={isLayoutOnlyDashboard}
                    showOtherMeetings={isLayoutOnlyDashboard}
                    otherMeetingCount={otherMeetings.count}
                    otherMeetingError={isLayoutOnlyDashboard ? otherMeetings.error : null}
                    onOpenOtherMeetings={() => onOpenDashboardList('other-meeting-list')}
                    clientMeetingTrends={isLayoutOnlyDashboard && meetingTrends ? { ...meetingTrends, status: clientConducted.status } : undefined}
                    onSelectStatus={onOpenMeetingStatus}
                    clientStatusError={isLayoutOnlyDashboard ? clientConducted.statusError : null}
                    businessSummary={isLayoutOnlyDashboard ? <BusinessGeneratedSummary onOpen={onOpenBusiness} model={business} role={role === 'RELATIONSHIP_MANAGER' ? 'RELATIONSHIP_MANAGER' : 'SALES_COORDINATOR'} showYearToDate={false} /> : undefined}
                    clientError={isLayoutOnlyDashboard ? createdClients.error : leadMeetingPerformance.clientError}
                    meetingError={isLayoutOnlyDashboard ? clientConducted.error : leadMeetingPerformance.meetingError}
                    onOpenList={(listId, selection) => {
                      if (!isLayoutOnlyDashboard || listId === 'meeting-done-list' || listId === 'meeting-number-list' || listId === 'client-contact-cycle-list') onOpenDashboardList(listId, selection);
                    }}
                  />
                  {meetingTrends ? <MeetingStatusTrendsSection data={isLayoutOnlyDashboard ? { ...meetingTrends, status: clientConducted.status, clients: createdClients.trend, meetings: clientConducted.meetingTrend } : meetingTrends} sipTrend={isLayoutOnlyDashboard ? <BusinessGeneratedTrend model={business} kind="sip" /> : undefined} businessTrend={isLayoutOnlyDashboard ? <BusinessGeneratedTrend model={business} /> : undefined} statusError={isLayoutOnlyDashboard ? clientConducted.statusError : null} clientStatusLayout={isLayoutOnlyDashboard} hideStatus={isLayoutOnlyDashboard} onSelectStatus={isLayoutOnlyDashboard ? undefined : onOpenMeetingStatus} /> : null}
                </>
              ) : (
                <>
                  <SalesActivitySection cards={salesActivityCards} />
                  <DashboardListsSection cards={dashboardListsData} onOpenList={onOpenDashboardList} />
                </>
              )}
              {!hasSalesDashboardLayout ? <ConversionPerformanceSection data={conversionPerformanceData} /> : null}
            </>
          ) : (
            <>
              <Text style={styles.legacyTitle}>{displayName}</Text>
              <Text style={styles.legacySubtitle}>{currentDate}</Text>
              <Text style={styles.legacyText}>
                This dashboard view is currently optimized for SUPER_ADMIN. Other role dashboards will be expanded later.
              </Text>
            </>
          )}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.shell}>
        {isLoading ? (
          <View style={styles.loadingStack}>
            <DashboardSkeleton tone="dashboard" />
            <View style={styles.loadingRow}>
              <LeaderboardSkeleton />
              <LeaderboardSkeleton />
              <LeaderboardSkeleton />
              <LeaderboardSkeleton />
            </View>
            <PerformanceTableSkeleton />
            <TeamPerformanceSkeleton />
          </View>
        ) : isError ? (
          <ErrorState title="Dashboard failed to load" description="We couldn't load the latest dashboard data." onRetry={onRetryDashboard} />
        ) : null}

        {!isLoading && !isError ? (
          <>
            <FilterBar
              period="Past Week"
              dateFilter={displayedDateFilter}
              onPeriodChange={() => {}}
              onOpenDatePicker={openDatePicker}
              onApply={() => {}}
            />

            <View style={[styles.analyticsRow, isCompactAnalyticsLayout && styles.analyticsRowCompact]}>
              {dashboardLeaderboardCards.performers.length ? (
                <AnalyticsCard
                  title="Top 3 Performers"
                  metricLabel="Based on points"
                  items={dashboardLeaderboardCards.performers}
                  backgroundColor="rgba(255, 243, 238, 0.95)"
                  accentColor="rgba(244, 114, 71, 0.55)"
                  iconSource={salesIcon}
                  fullWidth={isCompactAnalyticsLayout}
                />
              ) : (
                <EmptyState title="No leaderboard data" description="This section will populate once the backend returns leaderboard records." />
              )}
              {dashboardLeaderboardCards.meetings.length ? (
                <AnalyticsCard
                  title="Top 3 by Meetings"
                  metricLabel="Meeting volume"
                  items={dashboardLeaderboardCards.meetings}
                  backgroundColor="rgba(239, 248, 255, 0.96)"
                  accentColor="rgba(14, 165, 233, 0.55)"
                  iconSource={meetingsIcon}
                  fullWidth={isCompactAnalyticsLayout}
                />
              ) : null}
              {dashboardLeaderboardCards.convertedClients.length ? (
                <AnalyticsCard
                  title="Top 3 Converted Clients"
                  metricLabel="Conversion count"
                  items={dashboardLeaderboardCards.convertedClients}
                  backgroundColor="rgba(238, 252, 242, 0.96)"
                  accentColor="rgba(34, 197, 94, 0.55)"
                  iconSource={convertedClientIcon}
                  fullWidth={isCompactAnalyticsLayout}
                />
              ) : null}
              {dashboardLeaderboardCards.teamPerformance.length ? (
                <AnalyticsCard
                  title="Team Performance"
                  metricLabel="Top 3 teams"
                  items={dashboardLeaderboardCards.teamPerformance}
                  backgroundColor="rgba(245, 240, 255, 0.96)"
                  accentColor="rgba(124, 58, 237, 0.55)"
                  iconSource={teamIcon}
                  fullWidth={isCompactAnalyticsLayout}
                />
              ) : null}
            </View>

            <View style={styles.section}>
              {isEmpty ? (
                <EmptyState title="No performance data" description="Performance records will appear here once available from the backend." />
              ) : (
                <CurrentWeekPerformanceSection
                  title="Sales Manager Dashboard"
                  period={period}
                  onPeriodChange={() => {}}
                  groups={dashboardTeamPerformanceGroups}
                />
              )}
            </View>

            <View style={styles.section}>
              {isEmpty ? (
                <TeamPerformanceSkeleton />
              ) : (
                <View style={styles.insightGrid}>
                  {insightCards.map((text, index) => (
                    <InsightCard key={index} title={`Insight ${index + 1}`} description={text} />
                  ))}
                </View>
              )}
            </View>

            <View style={styles.section}>
              <AdditionalPerformanceSection title="Sales Leader Chart" groups={dashboardSecondaryPerformanceGroups} />
            </View>

          </>
        ) : null}
      </View>

      <Modal visible={datePicker.openField !== null} transparent animationType="fade" onRequestClose={closeDatePicker}>
        <Pressable preserveLayout style={styles.modalBackdrop} onPress={closeDatePicker}>
          <Pressable preserveLayout style={styles.modalCard} onPress={() => {}}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Select {datePicker.openField === 'from' ? 'Start' : 'End'} Date</Text>
                <Text style={styles.modalSubtitle}>
                  {new Intl.DateTimeFormat('en-US', {
                    month: 'long',
                    year: 'numeric',
                  }).format(datePicker.viewedMonth)}
                </Text>
              </View>
              <View style={styles.monthControls}>
                <Pressable preserveLayout onPress={() => shiftViewedMonth(-1)} style={styles.monthButton}>
                  <Text style={styles.monthButtonText}>‹</Text>
                </Pressable>
                <Pressable preserveLayout onPress={() => shiftViewedMonth(1)} style={styles.monthButton}>
                  <Text style={styles.monthButtonText}>›</Text>
                </Pressable>
              </View>
            </View>
            <View style={styles.weekRow}>
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => (
                <Text key={`weekday-${index}`} style={styles.weekLabel}>
                  {day}
                </Text>
              ))}
            </View>
            <View style={styles.calendarGrid}>
              {calendarDays.map((day, index) => {
                const isEmpty = !day;
                return (
                  <Pressable preserveLayout
                    key={day ? day : `empty-${index}`}
                    disabled={isEmpty}
                    onPress={() => selectCalendarDay(day)}
                    style={[styles.dayCell, isEmpty && styles.dayEmpty]}
                  >
                    {day ? <Text style={styles.dayText}>{day}</Text> : null}
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.modalActions}>
              <Pressable preserveLayout onPress={closeDatePicker} style={styles.secondaryButton}>
                <Text style={styles.secondaryButtonText}>Cancel</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  smTopRow: { width: '100%', minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 8 },
  smTopStack: { flexDirection: 'column', alignItems: 'stretch', gap: 12 },
  smTopPhone: { marginTop: -12, paddingTop: 0, paddingBottom: 4, gap: 8 },
  greetingInline: { width: 'auto', flexBasis: '16%', maxWidth: 230, flexShrink: 1, paddingVertical: 0 },
  greetingTextInline: { fontSize: 22, lineHeight: 30 },
  greeting: {
    width: '100%',
    minWidth: 0,
    minHeight: 64,
    justifyContent: 'center',
    paddingVertical: 12,
  },
  greetingMobile: { minHeight: 44, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 8 },
  greetingText: {
    color: theme.colors.text,
    fontSize: 30,
    lineHeight: 40,
    fontWeight: '800',
    textAlign: 'left',
    flexShrink: 1,
    minWidth: 0,
  },
  greetingTextTablet: { fontSize: fontTokens.display, lineHeight: 38 },
  greetingTextMobile: { flex: 1, fontSize: fontTokens.title, lineHeight: 32 },
  greetingTextNarrow: { fontSize: 22, lineHeight: 30 },
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
    padding: 0,
  },
  shell: {
    gap: 10,
    width: '100%',
    maxWidth: 1480,
    alignSelf: 'center',
  },
  loadingStack: {
    gap: 10,
  },
  loadingRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  analyticsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  analyticsRowCompact: {
    flexDirection: 'column',
    flexWrap: 'nowrap',
  },
  insightGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  section: {
    gap: 4,
    alignSelf: 'stretch',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 24,
    backgroundColor: theme.colors.surface,
    padding: 18,
    gap: 14,
    ...theme.shadow.card,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  modalTitle: {
    color: theme.colors.text,
    fontSize: fontTokens.heading,
    fontWeight: '800',
  },
  modalSubtitle: {
    color: theme.colors.muted,
    fontSize: fontTokens.body,
    fontWeight: '600',
  },
  monthControls: {
    flexDirection: 'row',
    gap: 8,
  },
  monthButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.background,
  },
  monthButtonText: {
    color: theme.colors.primary,
    fontSize: 22,
    lineHeight: 22,
    fontWeight: '800',
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  weekLabel: {
    width: 40,
    textAlign: 'center',
    color: theme.colors.subtle,
    fontSize: fontTokens.bodySmall,
    fontWeight: '800',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  dayCell: {
    width: '12.2%',
    aspectRatio: 1,
    borderRadius: 12,
    backgroundColor: theme.colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayEmpty: {
    backgroundColor: 'transparent',
  },
  dayText: {
    color: theme.colors.text,
    fontSize: fontTokens.body,
    fontWeight: '700',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  secondaryButton: {
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: theme.colors.background,
  },
  secondaryButtonText: {
    color: theme.colors.text,
    fontSize: fontTokens.body,
    fontWeight: '800',
  },
  legacyTitle: {
    color: theme.colors.text,
    fontSize: 26,
    fontWeight: '900',
  },
  legacySubtitle: {
    color: theme.colors.muted,
    fontSize: fontTokens.bodyMedium,
    fontWeight: '600',
  },
  legacyText: {
    color: theme.colors.muted,
    fontSize: fontTokens.bodyMedium,
    lineHeight: 22,
    fontWeight: '600',
  },
});
