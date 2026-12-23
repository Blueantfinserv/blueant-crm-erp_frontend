import { palette, fontTokens } from '../theme/designTokens';
import { FilterActiveOutline } from '../components/FilterActiveOutline';
import { teamDashboardTargets } from './salesTeam/dashboardTargets';
import { SalesManagerFilter } from '../components/SalesManagerFilter';
import { scopeDashboardRecords } from './salesTeam/dashboardMemberScope';
import { getTeamMeetingPerformance } from './salesTeam/teamMeetingPerformance';
import { filterTeamCreatedClients } from './salesTeam/clientCreatedSelectors';
import { selectSalesManagers } from './salesTeam/teamMemberSelectors';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Button as Pressable } from '../components/ui/Button';
import { Icon } from 'react-native-paper';
import { LoadingSkeleton, SkeletonBlock } from '../components/LoadingSkeleton';
import { RankBlock } from '../modules/salesManager/dashboard/components/TodayOverviewCard';
import { useTeamProspects } from './salesTeam/useTeamProspects';
import { teamCalendarDate, teamTaskBuckets, type TeamTaskMode } from './salesTeam/taskSelectors';
import { buildNotMetProspects } from './salesTeam/notMetSelectors';
import { buildTeamTaskMemberCounts } from './salesTeam/teamTaskMemberCounts';
import { TeamMeetingsCard } from './salesTeam/TeamMeetingsCard';
import { TeamProspectMeetingCount } from './salesTeam/TeamProspectMeetingCount';
import { useTeamMeetingPerformance } from './salesTeam/useTeamMeetingPerformance';
import { useTeamCreatedClients } from './salesTeam/useTeamCreatedClients';
import { buildTeamMeetingPeriodCounts, buildTeamWeeklyTrends, type TeamMeetingPeriodCounts } from './salesTeam/teamTrendSelectors';
import { buildTeamJoinedLeadMetrics, cacheTeamJoinedLeadMetrics, getCachedTeamJoinedLeadMetrics, type TeamJoinedLeadMetric } from './salesTeam/teamJoinedLeadSelectors';
import { teamProspectScope } from './salesTeam/teamProspectStore';
import { TeamWeeklyTrends } from './salesTeam/TeamWeeklyTrends';
import type { TeamMeetingPeriod } from './salesTeam/meetingPeriods';
import type { AuthUser } from '../types/auth';
import { dashboardGreeting, nextGreetingDelay } from '../modules/salesManager/dashboard/greeting';
import { theme } from '../theme/theme';
import { useMappedRmTeam } from './salesTeam/useMappedRmTeam';
import { useRmTeamTotals } from './salesTeam/useRmTeamTotals';

type DashboardProps = { uiOnly?: boolean;  initialEmployeeId?: number; onSelectEmployee?: (employeeId?: number) => void; user: AuthUser; onOpenProspects: (employeeId?: number) => void; onOpenTask: (mode: Exclude<TeamTaskMode, 'all'>, employeeId?: number) => void; onOpenMeetings: (period: TeamMeetingPeriod, employeeId?: number) => void; onOpenClients: (period: TeamMeetingPeriod, employeeId?: number) => void; onOpenMeetingCount: (meetingNumber: number, employeeId?: number, mode?: 'atLeast' | 'exact') => void; onOpenJoinedLeads: (member: TeamJoinedLeadMetric) => void };
type DashboardData = {
  source: ReturnType<typeof useTeamProspects>;
  meetingPerformance: ReturnType<typeof useTeamMeetingPerformance>;
  teamClients: ReturnType<typeof useTeamCreatedClients>;
};
const noop = () => {};

// RM-TL reuses the shared view; roster and the two total cards load separately.
export function SalesTeamLeaderDashboard(props: DashboardProps) {
  return props.uiOnly ? <RmTeamLeaderDashboard {...props} /> : <LiveTeamLeaderDashboard {...props} />;
}

function RmTeamLeaderDashboard(props: DashboardProps) {
  const team = useMappedRmTeam(props.user.id);
  const day = teamCalendarDate();
  const data: DashboardData = {
    source: { scope: 'ui-only', day, prospects: [], loading: false, error: null, reload: async () => {} },
    meetingPerformance: { ...getTeamMeetingPerformance([], []), loading: false, error: null, retry: noop },
    teamClients: { identity: 'ui-only', records: [], members: team.members, loading: team.loading, error: team.error, reload: team.reload },
  };
  return <TeamLeaderDashboardView {...props} {...data} initialEmployeeId={undefined} onSelectEmployee={undefined}
    onOpenProspects={noop} onOpenTask={noop} onOpenMeetings={noop} onOpenClients={noop} onOpenMeetingCount={noop} onOpenJoinedLeads={noop} />;
}

function LiveTeamLeaderDashboard(props: DashboardProps) {
  const source = useTeamProspects(props.user.id);
  const meetingPerformance = useTeamMeetingPerformance(props.user.id, source.day, source.prospects);
  const teamClients = useTeamCreatedClients(props.user.id, source.day);
  return <TeamLeaderDashboardView {...props} source={source} meetingPerformance={meetingPerformance} teamClients={teamClients} />;
}

function TeamLeaderDashboardView({ user, onOpenProspects, onOpenTask, onOpenMeetings, onOpenClients, onOpenMeetingCount, onOpenJoinedLeads, initialEmployeeId, onSelectEmployee, source, meetingPerformance, teamClients, uiOnly }: DashboardProps & DashboardData) {
  const [employeeId, setEmployeeId] = useState<number | undefined>(initialEmployeeId);
  const roster = useMemo(() => uiOnly ? teamClients.members : selectSalesManagers(teamClients.members), [teamClients.members, uiOnly]);
  const totals = useRmTeamTotals(user.id, roster, employeeId, Boolean(uiOnly), teamClients.loading, teamClients.error);
  const targets = teamDashboardTargets(uiOnly ? 0 : teamClients.records === null ? null : roster.length, uiOnly ? undefined : employeeId);
  const scoped = useMemo(() => scopeDashboardRecords(source.prospects, meetingPerformance.conductedMeetings, teamClients.records, roster, employeeId),
    [source.prospects, meetingPerformance.conductedMeetings, teamClients.records, roster, employeeId]);
  const scopeError = employeeId !== undefined && scoped.prospects === null ? teamClients.error : null;
  const scopedPerformance = useMemo(() => employeeId === undefined ? meetingPerformance : {
    ...meetingPerformance,
    ...(scoped.meetings && scoped.prospects ? getTeamMeetingPerformance(scoped.meetings, scoped.prospects) : {
      exactMeetingCounts: Array<number | null>(10).fill(null), exactMeetingsByCount: null, meetingCounts: Array<number | null>(10).fill(null), outsideMeetingCounts: Array<number | null>(10).fill(null), totalMeetingCount: null,
    }),
    conductedMeetings: scoped.meetings ? [...scoped.meetings] : null,
    error: meetingPerformance.error ?? scopeError,
    loading: scoped.meetings === null || scoped.prospects === null,
  }, [employeeId, meetingPerformance, scoped, scopeError]);
  const scopedBuckets = useMemo(() => scoped.prospects ? teamTaskBuckets(scoped.prospects) : null, [scoped.prospects, source.day]);
  const clientPeriodCounts = useMemo(() => Object.fromEntries((['today', 'thisWeek', 'last4Weeks'] as const).map(period => [period, {
    value: scoped.clients ? filterTeamCreatedClients(scoped.clients, period, source.day).length : null,
    error: scoped.clients === null && Boolean(teamClients.error),
  }])) as TeamMeetingPeriodCounts, [scoped.clients, source.day, teamClients.error]);
  const trends = useMemo(() => {
    const [year, month, date] = source.day.split('-').map(Number);
    return buildTeamWeeklyTrends(
      scoped.meetings,
      scoped.clients,
      new Date(year, month - 1, date, 12),
    );
  }, [scoped.meetings, source.day, scoped.clients]);
  const joinedLeadIdentity = `${teamProspectScope(user.id)}:${source.day}`;
  const calculatedJoinedLeadStats = useMemo(() => source.prospects && meetingPerformance.conductedMeetings && teamClients.records !== null
    ? buildTeamJoinedLeadMetrics(teamClients.members, source.prospects, meetingPerformance.conductedMeetings)
    : null, [meetingPerformance.conductedMeetings, source.prospects, teamClients.members, teamClients.records]);
  useEffect(() => {
    if (!uiOnly && calculatedJoinedLeadStats !== null) cacheTeamJoinedLeadMetrics(joinedLeadIdentity, calculatedJoinedLeadStats);
  }, [calculatedJoinedLeadStats, joinedLeadIdentity, uiOnly]);
  const joinedLeadStats = calculatedJoinedLeadStats ?? getCachedTeamJoinedLeadMetrics(joinedLeadIdentity);
  const joinedLeadError = joinedLeadStats === null ? teamClients.error ?? source.error ?? meetingPerformance.error : null;
  const joinedLeadLoading = joinedLeadStats === null && !joinedLeadError
    && (teamClients.records === null || source.prospects === null || meetingPerformance.conductedMeetings === null);
  const meetingTrendError = scopeError ?? meetingPerformance.error ?? (!source.prospects ? source.error : null);
  const meetingPeriodCounts = useMemo(
    () => buildTeamMeetingPeriodCounts(scopeDashboardRecords(source.prospects, meetingPerformance.periodMeetings ?? meetingPerformance.conductedMeetings, teamClients.records, roster, employeeId).meetings, trends.meetings, source.day, Boolean(meetingTrendError)),
    [source.prospects, meetingPerformance.periodMeetings, meetingPerformance.conductedMeetings, teamClients.records, roster, employeeId, meetingTrendError, source.day, trends.meetings],
  );
  const buckets = useMemo(() => source.prospects ? teamTaskBuckets(source.prospects) : null, [source.prospects, source.day]);
  const notMet = useMemo(() => scoped.prospects && meetingPerformance.conductedMeetings
    ? buildNotMetProspects(scoped.prospects, meetingPerformance.conductedMeetings, source.day) : null,
    [scoped.prospects, meetingPerformance.conductedMeetings, source.day]);
  const taskMembers = useMemo(() => buckets && teamClients.records !== null
    ? buildTeamTaskMemberCounts(teamClients.members, buckets) : null, [buckets, teamClients.members, teamClients.records]);
  const taskMemberError = taskMembers === null ? teamClients.error : null;
  const cards = [
    { title: 'Total Prospect', target: uiOnly ? undefined : targets.prospects, count: uiOnly ? totals.prospects.value : scopedBuckets?.all.length, icon: 'account-plus-outline', color: '#0096B9', background: '#F0FBFF', border: '#C4EAF4', open: () => onOpenProspects(employeeId) },
    { title: "Today's Task", count: buckets?.today.length, icon: 'calendar-today', color: palette.primary, background: '#F4F7FF', border: '#D5E2FF', open: () => onOpenTask('today') },
    { title: 'Pending Task', count: buckets?.pending.length, icon: 'calendar-clock-outline', color: '#D98200', background: '#FFF9F0', border: '#FFE2B8', open: () => onOpenTask('pending') },
    { title: 'Overdue Task', count: buckets?.overdue.length, icon: 'alert-outline', color: '#F02049', background: '#FFF5F6', border: '#FFD4DC', open: () => onOpenTask('overdue') },
    { title: 'This Week Task', target: targets.week, count: scopedBuckets?.week.length, icon: 'calendar-week', color: '#8754F7', background: '#FAF6FF', border: '#E8D8FF', open: () => onOpenTask('week', employeeId) },
  ].map((card, index) => ({ target: undefined as number | null | undefined, ...card, errorMessage: uiOnly && index === 0 ? totals.prospects.error : null, failed: uiOnly && index === 0 ? Boolean(totals.prospects.error) : (!!source.error && !buckets) || Boolean(scopeError && (index === 0 || index === 4)), retry: () => { if (uiOnly && index === 0) { if (teamClients.error) void teamClients.reload(); totals.retry(); } else if (scopeError) void teamClients.reload(); else void source.reload(); } }));
  const width = useWindowDimensions().width;
  const compact = width < 768;
  const desktop = width >= 1024;
  const [greeting, setGreeting] = useState(() => dashboardGreeting(new Date()));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      const now = new Date();
      setGreeting(dashboardGreeting(now));
      timer = setTimeout(update, nextGreetingDelay(now));
    };
    update();
    return () => clearTimeout(timer);
  }, []);
  const renderCard = (card: (typeof cards)[number], task = false) => <Pressable preserveLayout key={card.title} accessibilityRole="button" accessibilityHint={card.errorMessage ?? undefined} accessibilityLabel={card.failed ? `Retry ${card.title}` : `Open ${card.title}`} onPress={card.failed ? card.retry : card.open} style={[styles.card, desktop && styles.desktopCard, compact && styles.mobileCard, uiOnly && desktop && !task && styles.rmDesktopCard, task && styles.taskCard, { backgroundColor: card.background, borderColor: card.border }]}>
      <View style={[styles.cardTitle, compact && styles.mobileCardTitle, task && styles.taskCardTitle]}><View style={[styles.cardIcon, compact && styles.mobileCardIcon]}><Icon source={card.icon} size={compact ? 14 : 21} color={card.color} /></View><Text numberOfLines={compact || uiOnly ? 2 : 1} style={[styles.cardLabel, !task && !compact && styles.topCardLabel, uiOnly && desktop && !task && styles.rmCardLabel, compact && styles.mobileCardLabel]}>{card.title}</Text></View>
      {card.count !== undefined ? <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.count, compact && styles.mobileCount, task && styles.taskTotal, { color: card.color }]}>{card.target === undefined ? card.count.toLocaleString('en-IN') : <>{card.count.toLocaleString('en-IN')}<Text style={[styles.countTarget, compact && styles.mobileCountTarget]}> / {card.target === null ? '-' : card.target.toLocaleString('en-IN')}</Text></>}</Text>
        : card.failed ? <Text style={[styles.count, compact && styles.mobileCount, { color: card.color }]}>Retry</Text>
          : <LoadingSkeleton accessibilityLabel={`Loading ${card.title}`} style={[styles.countSkeleton, compact && styles.mobileCountSkeleton]}><SkeletonBlock style={styles.countSkeletonBlock} /></LoadingSkeleton>}
      {task ? <ScrollView nativeID={`team-task-scroll-${card.title.replace(/\W+/g, '-').toLowerCase()}`} nestedScrollEnabled showsVerticalScrollIndicator style={styles.taskMembers} contentContainerStyle={styles.taskMembersContent}>
        {taskMembers ? taskMembers.length ? taskMembers.map(member => {
          const mode = card.title === "Today's Task" ? 'today' : card.title === 'Pending Task' ? 'pending' : 'overdue';
          return <Pressable preserveLayout key={member.employeeId} accessibilityRole="button" accessibilityLabel={`Open ${member.employeeName}: ${member[mode]} ${card.title}`} onPress={event => { event.stopPropagation(); onOpenTask(mode, member.employeeId); }} style={({ pressed }) => [styles.taskMemberRow, { backgroundColor: `${card.color}14`, borderColor: `${card.color}38`, shadowColor: card.color }, pressed && styles.capsulePressed]}>
            <Text numberOfLines={1} style={styles.taskMemberName}>{member.employeeName}</Text>
            <Text style={[styles.taskMemberCount, { color: palette.white, backgroundColor: card.color }]}>{member[mode].toLocaleString('en-IN')}</Text>
            <View pointerEvents="none" style={styles.capsuleShine} />
          </Pressable>;
        }) : <Text style={styles.taskMemberEmpty}>No Sales Managers found in this team.</Text>
          : taskMemberError ? <Pressable preserveLayout accessibilityRole="button" onPress={() => { void teamClients.reload(); }}><Text style={styles.error}>Team members could not load. Tap to retry.</Text></Pressable>
            : !card.failed ? <LoadingSkeleton accessibilityLabel={`Loading Sales Manager breakdown for ${card.title}`} style={styles.memberSkeleton}><SkeletonBlock style={styles.countSkeletonBlock} /></LoadingSkeleton> : null}
      </ScrollView> : null}
      {!task && employeeId !== undefined ? <FilterActiveOutline /> : null}
      {card.errorMessage ? <Text numberOfLines={2} style={styles.totalError}>{card.errorMessage}</Text> : null}
    </Pressable>;
  return <View style={styles.container}><View style={[styles.page, desktop && styles.desktopPage, uiOnly && desktop && styles.rmDesktopPage, compact && styles.mobilePage]}>
    <View style={[styles.greeting, desktop && styles.desktopGreeting, uiOnly && desktop && styles.rmDesktopGreeting, compact && styles.greetingCompact]}>
      <Text accessibilityRole="header" numberOfLines={compact ? 1 : 2} adjustsFontSizeToFit minimumFontScale={0.5} style={[styles.greetingText, compact && styles.greetingTextCompact, width < 360 && styles.greetingTextNarrow]}>
        {`${greeting}${compact ? ' ' : '\n'}${user.fullName.trim().split(/\s+/)[0] || 'Executive'} \u{1F44B}`}
      </Text>
      <View style={styles.universalFilter}><SalesManagerFilter memberLabel={uiOnly ? 'RM / SC' : undefined} allLabel={uiOnly && teamClients.loading ? 'Loading team…' : 'Entire Team'} members={roster} value={employeeId === undefined ? '' : String(employeeId)} onChange={value => {
        const selected = value ? Number(value) : undefined;
        setEmployeeId(selected); onSelectEmployee?.(selected);
      }} /></View>
      {teamClients.error && (uiOnly || teamClients.records === null) ? <Pressable preserveLayout accessibilityRole="button" onPress={() => { void teamClients.reload(); }}><Text style={styles.error}>{uiOnly ? teamClients.error : 'Team filter unavailable.'} Tap to retry.</Text></Pressable> : null}
    </View>
    {[...(uiOnly ? [renderCard({ ...cards[0], title: 'Total Clients', icon: 'account-group-outline', count: totals.clients.value, failed: Boolean(totals.clients.error), errorMessage: totals.clients.error, color: '#0C9572', background: '#F0FCF7', border: '#BFEBD8', retry: () => { if (teamClients.error) void teamClients.reload(); totals.retry(); }, open: noop })] : []), ...cards.map((card, index) => index === 0 || index === 4 ? renderCard(card) : index === 1 ? renderCard({ ...card, title: 'Met Last Week', target: targets.metLastWeek, count: scopedBuckets?.metLastWeek.length, failed: !scopedBuckets && Boolean(source.error || scopeError), open: () => onOpenTask('metLastWeek', employeeId) }) : renderCard({ ...card,
      title: index === 2 ? 'Not Met (2W)' : 'Not Met (4W)', target: index === 2 ? targets.notMet2 : targets.notMet4,
      count: notMet?.[index === 2 ? 'notMet2' : 'notMet4'].length,
      failed: !notMet && Boolean(scopeError || source.error || meetingPerformance.error),
      retry: () => { meetingPerformance.retry(); if (scopeError) void teamClients.reload(); if (!source.prospects) void source.reload(); },
      open: () => onOpenTask(index === 2 ? 'notMet2' : 'notMet4', employeeId),
    }))]}
    <View style={[styles.rankSlot, uiOnly && desktop && styles.rmRankSlot, compact && styles.mobileRankSlot]}><RankBlock rank={null} label="Team Ranking" emptyValue=" " compact={compact} /></View>
    {source.error ? <Pressable preserveLayout style={desktop && styles.desktopError} accessibilityRole="button" onPress={() => void source.reload()}><Text style={styles.error}>{source.error} Tap to retry.</Text></Pressable> : null}
  </View><View style={[styles.scorecardSection, compact && styles.mobileScorecardSection]}>
    <View style={styles.scorecardHeading}><Icon source="chart-bar" size={21} color={palette.primary} /><Text accessibilityRole="header" style={styles.scorecardTitle}>Sales Scorecard</Text></View>
    <View style={[styles.secondRow, desktop && styles.desktopSecondRow]}>
      <View style={[styles.metricStack, desktop && styles.desktopMetricStack]}>
        <TeamMeetingsCard filterActive={employeeId !== undefined} userId={user.id} day={source.day} onOpen={period => onOpenMeetings(period, employeeId)} meetingCounts={meetingPeriodCounts} targets={targets.meetings}
          onRetryMeetingCounts={() => {
            meetingPerformance.retry();
            if (scopeError) void teamClients.reload();
            if (!source.prospects && source.error) void source.reload();
          }} />
        <TeamMeetingsCard filterActive={employeeId !== undefined} userId={user.id} day={source.day} kind="clients" onOpen={period => onOpenClients(period, employeeId)} meetingCounts={clientPeriodCounts} targets={targets.clients} onRetryMeetingCounts={() => { void teamClients.reload(); }} />
      </View>
      <View style={[styles.chartFrame, compact && styles.mobileChartFrame, desktop && styles.desktopChartFrame]}>
        <TeamProspectMeetingCount filterActive={employeeId !== undefined} performance={scopedPerformance} prospects={scoped.prospects} prospectError={source.error} onRetryProspects={() => { if (scopeError) void teamClients.reload(); else void source.reload(); }} onOpenMeetingCount={(number, mode) => onOpenMeetingCount(number, employeeId, mode)} />
      </View>
    </View>
  </View>
  <TeamWeeklyTrends filterActive={employeeId !== undefined} clients={trends.clients} meetings={trends.meetings} clientError={teamClients.error} meetingError={meetingTrendError}
    clientLoading={scoped.clients === null && !teamClients.error} meetingLoading={scoped.meetings === null && !meetingTrendError}
    fromDate={trends.meetings.points[0]?.month ?? source.day} toDate={source.day}
    joinedLeadStats={joinedLeadStats} joinedLeadLoading={joinedLeadLoading}
    joinedLeadError={joinedLeadError} onOpenJoinedLeads={onOpenJoinedLeads}
    taskCard={<View style={styles.taskPanel}>
      <View style={styles.scorecardHeading}><Icon source="clipboard-check-outline" size={21} color={palette.primary} /><Text accessibilityRole="header" style={styles.scorecardTitle}>Team Tasks</Text></View>
      {cards.slice(1, 4).map(card => renderCard(card, true))}
    </View>} />
  </View>;
}
const styles = StyleSheet.create({
  rmDesktopPage: { gap: 8 },
  rmDesktopGreeting: { width: 150 },
  rmDesktopCard: { width: 'auto', flexBasis: 0, flexGrow: 1, flexShrink: 1, paddingHorizontal: 7 },
  rmCardLabel: { fontSize: 11, lineHeight: 14 },
  rmRankSlot: { width: 150 },
  totalError: { color: '#B42318', fontSize: 9, lineHeight: 11, marginTop: 2 },
  container: { width: '100%', marginTop: -5, paddingBottom: 20 },
  scorecardSection: { marginHorizontal: 18, marginTop: 0, padding: 10, gap: 8, backgroundColor: palette.white, borderWidth: 1, borderColor: '#DCE7FA', borderRadius: 16 },
  scorecardHeading: { minHeight: 26, flexDirection: 'row', alignItems: 'center', gap: 8 },
  scorecardTitle: { color: palette.text, fontSize: fontTokens.bodyLarge, lineHeight: 20, fontWeight: '900' },
  secondRow: { width: '100%', gap: 8 },
  desktopSecondRow: { flexDirection: 'row', alignItems: 'stretch' },
  metricStack: { width: '100%', gap: 8 },
  desktopMetricStack: { width: 370, flexShrink: 0 },
  chartFrame: { width: '100%', minWidth: 0, minHeight: 190 },
  mobileChartFrame: { marginTop: 0 },
  desktopChartFrame: { flex: 1, minHeight: 0, paddingLeft: 12, borderLeftWidth: 1, borderLeftColor: '#E7EDF8' },
  page: { width: '100%', marginTop: 0, paddingHorizontal: 18, paddingBottom: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center' },
  card: { width: 156, minHeight: 90, borderRadius: 16, padding: 10, backgroundColor: '#F0FBFF', borderWidth: 1, borderColor: '#C4EAF4' },
  desktopPage: { flexWrap: 'nowrap' },
  desktopCard: { flexBasis: 156, flexShrink: 1, minWidth: 0, height: 90, minHeight: 90, maxHeight: 90 },
  taskPanel: { flex: 1, minWidth: 0, gap: 10 },
  taskCard: { width: '100%', flexBasis: 'auto', flexGrow: 0, flexShrink: 0, height: 90, minHeight: 90, maxHeight: 90, paddingVertical: 5, overflow: 'hidden' },
  taskCardTitle: { paddingRight: 30 },
  taskTotal: { position: 'absolute', right: 10, top: 8, fontSize: fontTokens.caption, lineHeight: 12, marginTop: 0, textAlign: 'right' },
  taskMembers: { flex: 1, minHeight: 0, marginTop: 2 },
  taskMembersContent: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, paddingBottom: 2 },
  taskMemberRow: { flexBasis: '30%', flexGrow: 1, minWidth: 100, maxWidth: '49%', flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 8, paddingRight: 4, paddingVertical: 3, borderWidth: 1, borderRadius: 999, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.16, shadowRadius: 3, elevation: 2, overflow: 'hidden' },
  taskMemberName: { flex: 1, minWidth: 0, color: '#24334B', fontSize: fontTokens.caption, lineHeight: 13, fontWeight: '700', zIndex: 1 },
  taskMemberCount: { minWidth: 21, textAlign: 'center', fontSize: fontTokens.small, lineHeight: 13, fontWeight: '800', borderRadius: 999, paddingHorizontal: 4, borderWidth: 1, borderColor: 'rgba(255,255,255,0.65)', shadowColor: palette.text, shadowOpacity: 0.15, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, zIndex: 1 },
  capsuleShine: { position: 'absolute', top: 0, left: 0, right: 0, height: '48%', backgroundColor: 'rgba(255,255,255,0.45)', borderTopLeftRadius: 999, borderTopRightRadius: 999 },
  capsulePressed: { opacity: 0.85, transform: [{ translateY: 1 }], shadowOpacity: 0.1 },
  taskMemberEmpty: { color: palette.muted, fontSize: fontTokens.small, lineHeight: 16 },
  memberSkeleton: { width: '100%', height: 36 },
  universalFilter: { width: '100%', marginTop: 6 },
  desktopGreeting: { width: 180, flexShrink: 0 },
  rankSlot: { width: 200, height: 90, flexShrink: 0 },
  mobilePage: { gap: 6, paddingHorizontal: 0, paddingBottom: 4, marginTop: -7, alignItems: 'stretch' },
  mobileRankSlot: { flexBasis: '100%', width: '100%', height: 46, minWidth: 0 },
  desktopError: { position: 'absolute', top: 120, left: 18, right: 18 },
  mobileCard: { width: 'auto', flexBasis: '30%', flexGrow: 1, minWidth: 0, minHeight: 46, paddingHorizontal: 5, paddingVertical: 2, borderRadius: 10, overflow: 'hidden', shadowColor: palette.text, shadowOpacity: 0.09, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 5 },
  mobileScorecardSection: { marginHorizontal: 0, marginTop: 6, padding: theme.spacing.sm, gap: theme.spacing.xs, borderRadius: theme.radius.lg, ...theme.shadow.card },
  error: { color: palette.warning, fontSize: fontTokens.bodySmall },
  cardTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  topCardLabel: { fontSize: fontTokens.small, lineHeight: 15 },
  cardLabel: { fontWeight: '800', color: '#142039', fontSize: fontTokens.body, flexShrink: 1 },
  mobileCardTitle: { width: '100%', gap: 0, minHeight: 14 },
  cardIcon: { alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  mobileCardIcon: { position: 'absolute', top: 5, left: -1, width: 17, height: 18 },
  mobileCardLabel: { flex: 1, minWidth: 0, paddingLeft: 18, minHeight: 14, fontSize: 8, lineHeight: 9, fontWeight: '700' },
  count: { color: '#0096B9', fontWeight: '900', fontSize: fontTokens.display, textAlign: 'center', marginTop: 8 },
  mobileCount: { fontSize: fontTokens.bodyLarge, lineHeight: 19, marginTop: 1, fontWeight: '800' },
  countTarget: { fontSize: fontTokens.body, lineHeight: 19, fontWeight: '600', color: palette.muted },
  mobileCountTarget: { fontSize: 9, lineHeight: 13 },
  countSkeleton: { width: 74, height: 28, alignSelf: 'center', marginTop: 8 },
  mobileCountSkeleton: { width: 48, height: 19, marginTop: 1 },
  countSkeletonBlock: { width: '100%', height: '100%' },
  greeting: { width: 160, minHeight: 112, justifyContent: 'center' },
  greetingCompact: { width: '100%', minHeight: 44, paddingVertical: 6, marginBottom: 2 },
  greetingText: { color: theme.colors.text, fontSize: 15, lineHeight: 22, fontWeight: '800' },
  greetingTextCompact: { fontSize: fontTokens.headingLarge, lineHeight: 28, flexShrink: 1, minWidth: 0 },
  greetingTextNarrow: { fontSize: fontTokens.heading, lineHeight: 26 },
});
