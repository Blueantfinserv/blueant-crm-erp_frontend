import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Icon } from 'react-native-paper';
import { Trend } from '../../modules/salesManager/dashboard/components/MeetingStatusTrendsSection';
import type { TrendSeries } from '../../modules/salesManager/dashboard/meetingTrends';
import { LoadingSkeleton, SkeletonBlock } from '../../components/LoadingSkeleton';

export function TeamWeeklyTrends({ clients, meetings, clientError, meetingError, clientLoading = false, meetingLoading = false }: {
  clients: TrendSeries;
  meetings: TrendSeries;
  clientError: string | null;
  meetingError: string | null;
  clientLoading?: boolean;
  meetingLoading?: boolean;
}) {
  const width = useWindowDimensions().width;
  const compact = width < 1200;
  const stacked = width < 768;

  return <View style={[styles.row, stacked && styles.stacked, stacked && styles.mobileRow]}>
    <View style={[styles.card, stacked && styles.mobileCard]}>
      {clientError || !clientLoading ? <Trend title="Client Created Trend" icon="account-multiple-plus-outline" color="#0865F9" data={clients} compact={compact && !stacked} stacked={stacked} dense={!stacked} chartHeight={stacked ? 56 : 84} horizontalScroll={stacked} animate />
        : <TrendSkeleton title="Client Created Trend" icon="account-multiple-plus-outline" color="#0865F9" points={clients.points} horizontalScroll={stacked} viewportWidth={width} />}
      {clientError ? <Text accessibilityRole="alert" style={styles.error}>{clientError}</Text> : null}
    </View>
    <View style={[styles.card, stacked && styles.mobileCard, stacked && styles.mobileSecondCard]}>
      {meetingError || !meetingLoading ? <Trend title="Meeting Conducted Trend" icon="calendar-check-outline" color="#14852A" data={meetings} compact={compact && !stacked} stacked={stacked} dense={!stacked} chartHeight={stacked ? 56 : 84} horizontalScroll={stacked} animate />
        : <TrendSkeleton title="Meeting Conducted Trend" icon="calendar-check-outline" color="#14852A" points={meetings.points} horizontalScroll={stacked} viewportWidth={width} />}
      {meetingError ? <Text accessibilityRole="alert" style={styles.error}>{meetingError}</Text> : null}
    </View>
  </View>;
}

function TrendSkeleton({ title, icon, color, points, horizontalScroll, viewportWidth }: { title: string; icon: string; color: string; points: TrendSeries['points']; horizontalScroll: boolean; viewportWidth: number }) {
  const heights = [16, 36, 24, 24, 25, 16, 16, 16, 43, 23, 42, 22];
  const contentWidth = Math.max(viewportWidth - 48, points.length * 52);
  return <View style={styles.trend}>
    <View style={styles.trendHeader}><View style={styles.headingCopy}><Icon source={icon} size={18} color={color} /><Text style={styles.trendTitle}>{title}</Text></View></View>
    {horizontalScroll
      ? <ScrollView horizontal showsHorizontalScrollIndicator style={styles.skeletonScroll}><LoadingSkeleton accessibilityLabel={`Loading ${title}`} style={[styles.skeletonBody, { width: contentWidth }]}>{renderSkeletonContents()}</LoadingSkeleton></ScrollView>
      : <LoadingSkeleton accessibilityLabel={`Loading ${title}`} style={styles.skeletonBody}>{renderSkeletonContents()}</LoadingSkeleton>}
  </View>;

  function renderSkeletonContents() {
    return <>
      <View style={styles.monthLabels}>{points.map(point => <View key={point.month} style={styles.monthCell}>
        <Text numberOfLines={1} adjustsFontSizeToFit style={styles.month}>{point.label}</Text>
        <SkeletonBlock style={styles.skeletonCount} />
      </View>)}</View>
      <View style={styles.skeletonChart}>
        {heights.slice(0, points.length).map((height, index) => <View key={points[index].month} style={styles.skeletonChartCell}>
          <SkeletonBlock style={[styles.skeletonBar, { height, backgroundColor: `${color}30` }]} />
        </View>)}
      </View>
    </>;
  }
}

const styles = StyleSheet.create({
  row: { marginHorizontal: 18, marginTop: 12, flexDirection: 'row', gap: 12 },
  stacked: { flexDirection: 'column' },
  mobileRow: { marginHorizontal: 0, marginTop: 10, gap: 10, padding: 10, borderWidth: 1, borderColor: '#DCE5FF', borderRadius: 17, backgroundColor: '#FCFDFF', shadowColor: '#365DA8', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.12, shadowRadius: 7, elevation: 2 },
  mobileCard: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', minHeight: 0, padding: 0, borderWidth: 0, borderRadius: 0, shadowOpacity: 0, elevation: 0 },
  mobileSecondCard: { paddingTop: 10, borderTopWidth: 1, borderTopColor: '#C0CCE9' },
  card: { flex: 1, minWidth: 0, minHeight: 170, padding: 14, borderWidth: 1, borderColor: '#DCE5FF', borderRadius: 17, backgroundColor: '#FCFDFF', shadowColor: '#365DA8', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.12, shadowRadius: 7, elevation: 2 },
  error: { marginTop: 6, color: '#B91C1C', fontSize: 11 },
  trend: { flex: 1, minWidth: 0 },
  trendHeader: { minHeight: 24, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 5 },
  headingCopy: { flexDirection: 'row', alignItems: 'center', gap: 5, minWidth: 0, flexShrink: 1 },
  trendTitle: { color: '#10172B', fontSize: 11, lineHeight: 15, fontWeight: '800', flexShrink: 1 },
  skeletonBody: { minWidth: 0 },
  skeletonScroll: { width: '100%' },
  monthLabels: { flexDirection: 'row', marginTop: 5 },
  monthCell: { flex: 1, minWidth: 0, alignItems: 'center' },
  month: { color: '#25324A', fontSize: 8, lineHeight: 12, fontWeight: '600' },
  skeletonCount: { width: 14, height: 14, marginTop: 3 },
  skeletonChart: { height: 64, marginTop: -2, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around', gap: 4 },
  skeletonChartCell: { height: '100%', flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  skeletonBar: { width: 8, maxWidth: '60%', borderRadius: 4 },
});
