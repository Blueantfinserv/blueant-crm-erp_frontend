import { fontTokens } from '../../theme/designTokens';
import { Surface } from '../../components/ui/Surface';
import { FilterActiveOutline } from '../../components/FilterActiveOutline';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Icon } from 'react-native-paper';
import { Trend } from '../../modules/salesManager/dashboard/components/MeetingStatusTrendsSection';
import type { TrendPoint, TrendSeries } from '../../modules/salesManager/dashboard/meetingTrends';
import { LoadingSkeleton, SkeletonBlock } from '../../components/LoadingSkeleton';
import { TeamJoinedLeadsGraph } from './TeamJoinedLeadsGraph';
import type { TeamJoinedLeadMetric } from './teamJoinedLeadSelectors';

const formatDate = (value: string) => {
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return value;
  return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    .format(new Date(year, month - 1, day, 12));
};

export function TeamWeeklyTrends({ clients, meetings, clientError, meetingError, clientLoading = false, meetingLoading = false, fromDate, toDate, joinedLeadStats = null, joinedLeadLoading = false, joinedLeadError = null, onOpenJoinedLeads, taskCard, filterActive = false }: {
  filterActive?: boolean;
  taskCard?: ReactNode;
  clients: TrendSeries;
  meetings: TrendSeries;
  clientError: string | null;
  meetingError: string | null;
  clientLoading?: boolean;
  meetingLoading?: boolean;
  fromDate?: string;
  toDate?: string;
  joinedLeadStats?: readonly TeamJoinedLeadMetric[] | null;
  joinedLeadLoading?: boolean;
  joinedLeadError?: string | null;
  onOpenJoinedLeads?: (member: TeamJoinedLeadMetric) => void;
}) {
  const width = useWindowDimensions().width;
  const compact = width < 1200;
  const stacked = width < 768;
  const [selectedWeek, setSelectedWeek] = useState<string | null>(null);
  const [activeTrend, setActiveTrend] = useState<'clients' | 'meetings' | null>(null);
  const [hoveredWeek, setHoveredWeek] = useState<string | null>(null);
  const [hoveredTrend, setHoveredTrend] = useState<'clients' | 'meetings' | null>(null);
  const selectedClientPoint = clients.points.find(point => point.month === selectedWeek);
  const selectedMeetingPoint = meetings.points.find(point => point.month === selectedWeek);
  const selectedLabel = selectedClientPoint?.label ?? selectedMeetingPoint?.label;
  const selectedClientDetail = selectedLabel
    ? `${selectedLabel} · Clients: ${selectedClientPoint?.count?.toLocaleString('en-IN') ?? '—'}`
    : undefined;
  const selectedMeetingDetail = selectedLabel
    ? `${selectedLabel} · Meetings: ${selectedMeetingPoint?.count?.toLocaleString('en-IN') ?? '—'}`
    : undefined;
  const weekTitle = (label: string | undefined) => label?.replace(/\sweek$/i, '') ?? '';
  const weekDateRange = (pointMonth: string | undefined) => {
    if (!pointMonth) return '';
    const [year, month, day] = pointMonth.split('-').map(Number);
    if (!year || !month || !day) return '';
    const start = new Date(year, month - 1, day, 12);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const short = (date: Date) => date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
    return `${short(start)} - ${short(end)}, ${end.getFullYear()}`;
  };
  const hoveredClientPoint = clients.points.find(point => point.month === hoveredWeek);
  const hoveredMeetingPoint = meetings.points.find(point => point.month === hoveredWeek);
  const hoveredLabel = hoveredClientPoint?.label ?? hoveredMeetingPoint?.label;
  const hoveredClientDetail = hoveredLabel
    ? `${hoveredLabel} · Clients: ${hoveredClientPoint?.count?.toLocaleString('en-IN') ?? '—'}`
    : undefined;
  const hoveredMeetingDetail = hoveredLabel
    ? `${hoveredLabel} · Meetings: ${hoveredMeetingPoint?.count?.toLocaleString('en-IN') ?? '—'}`
    : undefined;
  const selectClientWeek = (point: TrendPoint) => {
    setHoveredWeek(null);
    setHoveredTrend(null);
    setSelectedWeek(point.month);
    setActiveTrend('clients');
  };
  const selectMeetingWeek = (point: TrendPoint) => {
    setHoveredWeek(null);
    setHoveredTrend(null);
    setSelectedWeek(point.month);
    setActiveTrend('meetings');
  };
  const hoverClientWeek = (point: TrendPoint | null) => {
    setHoveredWeek(point?.month ?? null);
    setHoveredTrend(point ? 'clients' : null);
  };
  const hoverMeetingWeek = (point: TrendPoint | null) => {
    setHoveredWeek(point?.month ?? null);
    setHoveredTrend(point ? 'meetings' : null);
  };
  const selectedClientTooltip = selectedLabel ? {
    title: weekTitle(selectedLabel),
    dateRange: weekDateRange(selectedWeek ?? undefined),
    label: 'Clients' as const,
    value: selectedClientPoint?.count?.toLocaleString('en-IN') ?? '—',
  } : null;
  const selectedMeetingTooltip = selectedLabel ? {
    title: weekTitle(selectedLabel),
    dateRange: weekDateRange(selectedWeek ?? undefined),
    label: 'Meetings' as const,
    value: selectedMeetingPoint?.count?.toLocaleString('en-IN') ?? '—',
  } : null;
  const hoveredClientTooltip = hoveredLabel ? {
    title: weekTitle(hoveredLabel),
    dateRange: weekDateRange(hoveredWeek ?? undefined),
    label: 'Clients' as const,
    value: hoveredClientPoint?.count?.toLocaleString('en-IN') ?? '—',
  } : null;
  const hoveredMeetingTooltip = hoveredLabel ? {
    title: weekTitle(hoveredLabel),
    dateRange: weekDateRange(hoveredWeek ?? undefined),
    label: 'Meetings' as const,
    value: hoveredMeetingPoint?.count?.toLocaleString('en-IN') ?? '—',
  } : null;
  const rangeLabel = fromDate && toDate ? `(${formatDate(fromDate)} to ${formatDate(toDate)})` : '';
  const mobileGraphHeight = 296;

  const joinedGraph = <View style={[styles.graphSection, !!taskCard && styles.narrowGraphSection, stacked && styles.mobileGraphSection, stacked && { height: mobileGraphHeight }]}>
    <TeamJoinedLeadsGraph data={joinedLeadStats} loading={joinedLeadLoading} error={joinedLeadError} onSelectMember={onOpenJoinedLeads} mobile={stacked} />
  </View>;

  return <View style={[styles.row, stacked && styles.stacked]}>
    <View style={[styles.section, styles.trendSection, !!taskCard && styles.narrowTrendSection, stacked && styles.mobileTrendSection]}>
      <View style={[styles.trendStack, stacked && styles.mobileTrendStack]}>
      <Surface preserveLayout style={[styles.card, styles.compactTrendCard, stacked && styles.mobileCard]}>
        {clientError || !clientLoading ? <Trend title="Client Created Trend" icon="account-multiple-plus-outline" color="#0865F9" data={clients} compact={compact && !stacked} stacked={stacked} dense={!stacked} chartHeight={stacked ? 100 : 96} animate showChartDetails showPointLabels={false} showValues={false} selectedPointMonth={activeTrend === 'clients' && !hoveredTrend ? selectedWeek : null} selectedPointDetail={!hoveredTrend && activeTrend === 'clients' ? selectedClientDetail : undefined} hoveredPointMonth={hoveredTrend === 'clients' ? hoveredWeek : null} hoveredPointDetail={hoveredTrend === 'clients' ? hoveredClientDetail : undefined} tooltip={hoveredTrend === 'clients' ? hoveredClientTooltip : !hoveredTrend && activeTrend === 'clients' ? selectedClientTooltip : null} onSelectPoint={selectClientWeek} onHoverPoint={hoverClientWeek} valueFontSize={10} titleSuffix={rangeLabel ? <Text numberOfLines={1} style={styles.dateRange}>{rangeLabel}</Text> : null} />
          : <TrendSkeleton title="Client Created Trend" icon="account-multiple-plus-outline" color="#0865F9" points={clients.points} rangeLabel={rangeLabel} />}
        {clientError ? <Text accessibilityRole="alert" style={styles.error}>{clientError}</Text> : null}
        {filterActive ? <FilterActiveOutline /> : null}
      </Surface>
      <Surface preserveLayout style={[styles.card, styles.compactTrendCard, stacked && styles.mobileCard, stacked && styles.mobileSecondCard]}>
        {meetingError || !meetingLoading ? <Trend title="Meeting Conducted Trend" icon="calendar-check-outline" color="#14852A" data={meetings} compact={compact && !stacked} stacked={stacked} dense={!stacked} chartHeight={stacked ? 100 : 96} animate showChartDetails showPointLabels={false} showValues={false} selectedPointMonth={activeTrend === 'meetings' && !hoveredTrend ? selectedWeek : null} selectedPointDetail={!hoveredTrend && activeTrend === 'meetings' ? selectedMeetingDetail : undefined} hoveredPointMonth={hoveredTrend === 'meetings' ? hoveredWeek : null} hoveredPointDetail={hoveredTrend === 'meetings' ? hoveredMeetingDetail : undefined} tooltip={hoveredTrend === 'meetings' ? hoveredMeetingTooltip : !hoveredTrend && activeTrend === 'meetings' ? selectedMeetingTooltip : null} onSelectPoint={selectMeetingWeek} onHoverPoint={hoverMeetingWeek} valueFontSize={10} titleSuffix={rangeLabel ? <Text numberOfLines={1} style={styles.dateRange}>{rangeLabel}</Text> : null} />
          : <TrendSkeleton title="Meeting Conducted Trend" icon="calendar-check-outline" color="#14852A" points={meetings.points} rangeLabel={rangeLabel} />}
        {meetingError ? <Text accessibilityRole="alert" style={styles.error}>{meetingError}</Text> : null}
        {filterActive ? <FilterActiveOutline /> : null}
      </Surface>
      </View>
    </View>
    {taskCard ? <View style={[styles.section, styles.teamPanel, stacked && styles.mobileTeamPanel]}>
      {joinedGraph}
      <View style={[styles.taskSection, styles.taskDivider, stacked && styles.mobileTaskSection]}>{taskCard}</View>
    </View> : <View style={[styles.section, styles.graphSection, stacked && styles.mobileGraphSection, stacked && { height: mobileGraphHeight }]}>
      <TeamJoinedLeadsGraph data={joinedLeadStats} loading={joinedLeadLoading} error={joinedLeadError} onSelectMember={onOpenJoinedLeads} mobile={stacked} />
    </View>}
  </View>;
}

function TrendSkeleton({ title, icon, color, points, rangeLabel }: { title: string; icon: string; color: string; points: TrendSeries['points']; rangeLabel: string }) {
  const heights = [16, 36, 24, 24, 25, 16, 16, 16, 43, 23, 42, 22];
  return <View style={styles.trend}>
    <View style={styles.trendHeader}><View style={styles.headingCopy}><Icon source={icon} size={18} color={color} /><Text style={styles.trendTitle}>{title}</Text>{rangeLabel ? <Text numberOfLines={1} style={styles.dateRange}>{rangeLabel}</Text> : null}</View></View>
    <LoadingSkeleton accessibilityLabel={`Loading ${title}`} style={styles.skeletonBody}>
      <View style={styles.skeletonChart}>
        {points.map((point, index) => <View key={point.month} style={styles.skeletonChartCell}>
          <SkeletonBlock style={[styles.skeletonBar, { height: heights[index % heights.length], backgroundColor: `${color}30` }]} />
        </View>)}
      </View>
    </LoadingSkeleton>
  </View>;
}

const styles = StyleSheet.create({
  row: { marginHorizontal: 18, marginTop: 12, flexDirection: 'row', alignItems: 'stretch', gap: 12 },
  stacked: { marginHorizontal: 0, marginTop: 10, flexDirection: 'column', gap: 10 },
  section: { minWidth: 0, padding: 10, borderWidth: 1, borderColor: '#DCE5FF', borderRadius: 17, backgroundColor: '#FCFDFF', shadowColor: '#365DA8', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.12, shadowRadius: 7, elevation: 2 },
  trendSection: { flex: 2 },
  narrowTrendSection: { flex: 1.2 },
  narrowGraphSection: { flex: 0.7 },
  teamPanel: { flex: 1.8, height: 348, flexDirection: 'row', gap: 12 },
  mobileTeamPanel: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', height: 'auto', width: '100%', flexDirection: 'column', gap: 8 },
  taskSection: { flex: 1.1, minWidth: 0 },
  taskDivider: { paddingLeft: 12, borderLeftWidth: 1, borderLeftColor: '#E6ECF5' },
  mobileTaskSection: { width: '100%', flex: 0, flexBasis: 'auto', paddingLeft: 0, paddingTop: 8, borderLeftWidth: 0, borderTopWidth: 1, borderTopColor: '#E6ECF5' },
  mobileTrendSection: { width: '100%', flex: 0, flexGrow: 0, flexShrink: 0, flexBasis: 380, height: 380, minHeight: 380 },
  mobileCard: { flex: 0, flexGrow: 0, flexShrink: 0, flexBasis: 174, height: 174, minHeight: 174, padding: 0, borderWidth: 0, borderRadius: 0, overflow: 'hidden', shadowOpacity: 0, elevation: 0 },
  mobileSecondCard: { paddingTop: 10, borderTopWidth: 1, borderTopColor: '#C0CCE9' },
  card: { minWidth: 0, minHeight: 0, padding: 14, borderWidth: 1, borderColor: '#DCE5FF', borderRadius: 17, backgroundColor: '#FCFDFF' },
  trendStack: { flex: 1, minWidth: 0, gap: 10 },
  mobileTrendStack: { width: '100%', flex: 0 },
  compactTrendCard: { flex: 1, minHeight: 0, paddingVertical: 8, paddingHorizontal: 12 },
  graphSection: { flex: 1, minHeight: 220, height: 326, maxHeight: 326, overflow: 'hidden' },
  mobileGraphSection: { width: '100%', flex: 0, flexGrow: 0, flexShrink: 0, flexBasis: 'auto', minHeight: 0, maxHeight: 296 },
  error: { marginTop: 6, color: '#B91C1C', fontSize: fontTokens.small },
  trend: { flex: 1, minWidth: 0 },
  trendHeader: { minHeight: 24, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 5 },
  headingCopy: { flexDirection: 'row', alignItems: 'center', gap: 5, minWidth: 0, flexShrink: 1 },
  dateRange: { color: '#718096', fontSize: 8, lineHeight: 11, fontWeight: '600', flexShrink: 1 },
  trendTitle: { color: '#10172B', fontSize: fontTokens.small, lineHeight: 15, fontWeight: '800', flexShrink: 1 },
  skeletonBody: { minWidth: 0 },
  skeletonChart: { height: 64, marginTop: -2, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  skeletonChartCell: { height: '100%', flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  skeletonBar: { width: 2, maxWidth: '60%', borderRadius: 4 },
});
