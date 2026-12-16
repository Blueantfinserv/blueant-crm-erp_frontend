import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Icon } from 'react-native-paper';
import { LoadingSkeleton, SkeletonBlock } from '../components/LoadingSkeleton';
import { RankBlock } from '../modules/salesManager/dashboard/components/TodayOverviewCard';
import { useTeamProspects } from './salesTeam/useTeamProspects';
import { teamTaskBuckets, type TeamTaskMode } from './salesTeam/taskSelectors';
import { TeamMeetingsCard } from './salesTeam/TeamMeetingsCard';
import { TeamProspectMeetingCount } from './salesTeam/TeamProspectMeetingCount';
import { useTeamMeetingPerformance } from './salesTeam/useTeamMeetingPerformance';
import { useTeamCreatedClients } from './salesTeam/useTeamCreatedClients';
import { buildTeamWeeklyTrends } from './salesTeam/teamTrendSelectors';
import { TeamWeeklyTrends } from './salesTeam/TeamWeeklyTrends';
import type { TeamMeetingPeriod } from './salesTeam/meetingPeriods';
import type { AuthUser } from '../types/auth';
import { dashboardGreeting, nextGreetingDelay } from '../modules/salesManager/dashboard/greeting';
import { theme } from '../theme/theme';

export function SalesTeamLeaderDashboard({ user, onOpenProspects, onOpenTask, onOpenMeetings, onOpenClients, onOpenMeetingCount }: { user: AuthUser; onOpenProspects: () => void; onOpenTask: (mode: Exclude<TeamTaskMode, 'all'>) => void; onOpenMeetings: (period: TeamMeetingPeriod) => void; onOpenClients: (period: TeamMeetingPeriod) => void; onOpenMeetingCount: (meetingNumber: number) => void }) {
  const source = useTeamProspects(user.id);
  const meetingPerformance = useTeamMeetingPerformance(user.id, source.day, source.prospects);
  const teamClients = useTeamCreatedClients(user.id, source.day);
  const trends = useMemo(() => {
    const [year, month, date] = source.day.split('-').map(Number);
    return buildTeamWeeklyTrends(
      meetingPerformance.conductedMeetings,
      teamClients.records,
      new Date(year, month - 1, date, 12),
    );
  }, [meetingPerformance.conductedMeetings, source.day, teamClients.records]);
  const meetingTrendError = meetingPerformance.error ?? (!source.prospects ? source.error : null);
  const buckets = useMemo(() => source.prospects ? teamTaskBuckets(source.prospects) : null, [source.prospects, source.day]);
  const cards = [
    { title: 'Total Prospect', count: buckets?.all.length, icon: 'account-plus-outline', color: '#0096B9', background: '#F0FBFF', border: '#C4EAF4', open: onOpenProspects },
    { title: "Today's Task", count: buckets?.today.length, icon: 'calendar-today', color: '#2563EB', background: '#F4F7FF', border: '#D5E2FF', open: () => onOpenTask('today') },
    { title: 'Pending Task', count: buckets?.pending.length, icon: 'calendar-clock-outline', color: '#D98200', background: '#FFF9F0', border: '#FFE2B8', open: () => onOpenTask('pending') },
    { title: 'Overdue Task', count: buckets?.overdue.length, icon: 'alert-outline', color: '#F02049', background: '#FFF5F6', border: '#FFD4DC', open: () => onOpenTask('overdue') },
    { title: 'This Week Task', count: buckets?.week.length, icon: 'calendar-week', color: '#8754F7', background: '#FAF6FF', border: '#E8D8FF', open: () => onOpenTask('week') },
  ].map(card => ({ ...card, failed: !!source.error && !buckets, retry: () => { void source.reload(); } }));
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
  return <View style={styles.container}><View style={[styles.page, desktop && styles.desktopPage, compact && styles.mobilePage]}>
    <View style={[styles.greeting, desktop && styles.desktopGreeting, compact && styles.greetingCompact]}>
      <Text accessibilityRole="header" numberOfLines={compact ? 1 : 2} adjustsFontSizeToFit minimumFontScale={0.5} style={[styles.greetingText, compact && styles.greetingTextCompact]}>
        {`${greeting}${compact ? ' ' : '\n'}${user.fullName.trim().split(/\s+/)[0] || 'Executive'} \u{1F44B}`}
      </Text>
    </View>
    {cards.map(card => <Pressable key={card.title} accessibilityRole="button" accessibilityLabel={card.failed ? `Retry ${card.title}` : `Open ${card.title}`} onPress={card.failed ? card.retry : card.open} style={[styles.card, desktop && styles.desktopCard, compact && styles.mobileCard, { backgroundColor: card.background, borderColor: card.border }]}>
      <View style={styles.cardTitle}><Icon source={card.icon} size={21} color={card.color} /><Text style={[styles.cardLabel, compact && styles.mobileCardLabel]}>{card.title}</Text></View>
      {card.count !== undefined ? <Text style={[styles.count, compact && styles.mobileCount, { color: card.color }]}>{card.count.toLocaleString('en-IN')}</Text>
        : card.failed ? <Text style={[styles.count, compact && styles.mobileCount, { color: card.color }]}>Retry</Text>
          : <LoadingSkeleton accessibilityLabel={`Loading ${card.title}`} style={[styles.countSkeleton, compact && styles.mobileCountSkeleton]}><SkeletonBlock style={styles.countSkeletonBlock} /></LoadingSkeleton>}
    </Pressable>)}
    <View style={[styles.rankSlot, compact && styles.mobileRankSlot]}><RankBlock rank={null} label="Team Ranking" emptyValue=" " compact={compact} /></View>
    {source.error ? <Pressable style={desktop && styles.desktopError} accessibilityRole="button" onPress={() => void source.reload()}><Text style={styles.error}>{source.error} Tap to retry.</Text></Pressable> : null}
  </View><View style={[styles.scorecardSection, compact && styles.mobileScorecardSection]}>
    <View style={styles.scorecardHeading}><Icon source="chart-bar" size={21} color="#2563EB" /><Text accessibilityRole="header" style={styles.scorecardTitle}>Sales Scorecard</Text></View>
    <View style={[styles.secondRow, desktop && styles.desktopSecondRow]}>
      <View style={[styles.metricStack, desktop && styles.desktopMetricStack]}>
        <TeamMeetingsCard userId={user.id} day={source.day} onOpen={onOpenMeetings} />
        <TeamMeetingsCard userId={user.id} day={source.day} kind="clients" onOpen={onOpenClients} />
      </View>
      <View style={[styles.chartFrame, compact && styles.mobileChartFrame, desktop && styles.desktopChartFrame]}>
        <TeamProspectMeetingCount performance={meetingPerformance} prospects={source.prospects} prospectError={source.error} onRetryProspects={() => { void source.reload(); }} onOpenMeetingCount={onOpenMeetingCount} />
      </View>
    </View>
  </View>
  <TeamWeeklyTrends clients={trends.clients} meetings={trends.meetings} clientError={teamClients.error} meetingError={meetingTrendError}
    clientLoading={teamClients.records === null && !teamClients.error} meetingLoading={meetingPerformance.conductedMeetings === null && !meetingTrendError} />
  </View>;
}
const styles = StyleSheet.create({
  container: { width: '100%', marginTop: -5, paddingBottom: 20 },
  scorecardSection: { marginHorizontal: 18, marginTop: 0, padding: 10, gap: 8, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#DCE7FA', borderRadius: 16 },
  scorecardHeading: { minHeight: 26, flexDirection: 'row', alignItems: 'center', gap: 8 },
  scorecardTitle: { color: '#0F172A', fontSize: 16, lineHeight: 20, fontWeight: '900' },
  secondRow: { width: '100%', gap: 8 },
  desktopSecondRow: { flexDirection: 'row', alignItems: 'stretch' },
  metricStack: { width: '100%', gap: 8 },
  desktopMetricStack: { width: 370, flexShrink: 0 },
  chartFrame: { width: '100%', minWidth: 0, minHeight: 190 },
  mobileChartFrame: { marginTop: 8 },
  desktopChartFrame: { flex: 1, minHeight: 0, paddingLeft: 12, borderLeftWidth: 1, borderLeftColor: '#E7EDF8' },
  page: { width: '100%', marginTop: 0, paddingHorizontal: 18, paddingBottom: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center' },
  card: { width: 156, minHeight: 90, borderRadius: 16, padding: 10, backgroundColor: '#F0FBFF', borderWidth: 1, borderColor: '#C4EAF4' },
  desktopPage: { flexWrap: 'nowrap' },
  desktopCard: { flexBasis: 156, flexShrink: 1, minWidth: 0 },
  desktopGreeting: { width: 140, flexShrink: 0 },
  rankSlot: { width: 200, height: 90, flexShrink: 0 },
  mobilePage: { gap: 6, paddingHorizontal: 3, alignItems: 'stretch' },
  mobileRankSlot: { width: '31%', height: 64, minWidth: 0 },
  desktopError: { position: 'absolute', top: 120, left: 18, right: 18 },
  mobileCard: { width: '31%', minWidth: 0, minHeight: 64, paddingVertical: 4 },
  mobileScorecardSection: { marginHorizontal: 3 },
  error: { color: '#B45309', fontSize: 12 },
  cardTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardLabel: { fontWeight: '800', color: '#142039', fontSize: 13, flexShrink: 1 },
  mobileCardLabel: { fontSize: 9, lineHeight: 11 },
  count: { color: '#0096B9', fontWeight: '900', fontSize: 28, textAlign: 'center', marginTop: 8 },
  mobileCount: { fontSize: 16, lineHeight: 19, marginTop: 3 },
  countSkeleton: { width: 74, height: 28, alignSelf: 'center', marginTop: 8 },
  mobileCountSkeleton: { width: 48, height: 19, marginTop: 3 },
  countSkeletonBlock: { width: '100%', height: '100%' },
  greeting: { width: 160, minHeight: 112, justifyContent: 'center' },
  greetingCompact: { width: '100%', minHeight: 38, paddingVertical: 0 },
  greetingText: { color: theme.colors.text, fontSize: 19, lineHeight: 26, fontWeight: '800' },
  greetingTextCompact: { fontSize: 25, lineHeight: 30 },
});
