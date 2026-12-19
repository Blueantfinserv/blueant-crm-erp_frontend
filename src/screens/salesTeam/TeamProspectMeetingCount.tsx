import { palette, fontTokens } from '../../theme/designTokens';
import { FilterActiveOutline } from '../../components/FilterActiveOutline';
import { StyleSheet, Text, View } from 'react-native';
import { Button as Pressable } from '../../components/ui/Button';
import { Icon } from 'react-native-paper';
import { LeadMeetingPerformanceSection } from '../../modules/salesManager/dashboard/components/LeadMeetingPerformanceSection';
import { LoadingSkeleton, SkeletonBlock } from '../../components/LoadingSkeleton';
import type { TeamProspect } from '../../api/meeting';
import type { TeamMeetingPerformanceState } from './useTeamMeetingPerformance';

type Props = {
  filterActive?: boolean;
  performance: TeamMeetingPerformanceState;
  prospects: readonly TeamProspect[] | null;
  prospectError: string | null;
  onRetryProspects: () => void;
  onOpenMeetingCount: (meetingNumber: number, mode?: 'atLeast' | 'exact') => void;
};

export function TeamProspectMeetingCount({ performance, prospects, prospectError, onRetryProspects, onOpenMeetingCount, filterActive = false }: Props) {
  const error = performance.error ?? (!prospects ? prospectError : null);
  const loading = performance.loading || (!prospects && !error);
  const showSkeleton = loading && !error;

  return <View style={styles.container}>
    {showSkeleton ? <View style={styles.chartSkeleton}>
      <View style={styles.skeletonHeader}>
        <View style={styles.skeletonIdentity}><Icon source="account-group-outline" size={22} color={palette.primary} /><Text numberOfLines={2} adjustsFontSizeToFit style={styles.skeletonTitle}>Total Prospect Meeting Count</Text></View>
        <LoadingSkeleton accessibilityLabel="Loading total prospect meeting count" style={styles.skeletonBadge}><SkeletonBlock style={styles.skeletonBadgeBlock} /></LoadingSkeleton>
      </View>
      <View style={styles.skeletonBody}>
        <View style={styles.skeletonYAxis}>{[420, 350, 280, 210, 140, 70, 0].map((_, index) => <SkeletonBlock key={index} style={[styles.skeletonTick, { bottom: `${index * 100 / 6}%` }]} />)}</View>
        <View style={styles.skeletonPlot}>
          {[0, 1, 2, 3, 4, 5].map(index => <View key={index} style={[styles.skeletonGrid, { bottom: `${index * 20}%` }]} />)}
          <LoadingSkeleton accessibilityLabel="Loading meeting-count graph" style={styles.skeletonBars}>
            {[86, 78, 64, 48, 36, 25, 18, 12, 8, 6].map((height, index) => <View key={index} style={styles.skeletonBarColumn}>
              <SkeletonBlock style={[styles.skeletonBarValue, { bottom: height + 5 }]} />
              <SkeletonBlock style={[styles.skeletonBar, { height }]} />
            </View>)}
          </LoadingSkeleton>
        </View>
      </View>
      <View style={styles.skeletonXAxis}>{['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th'].map(label => <Text key={label} style={styles.skeletonXLabel}>{label}</Text>)}</View>
    </View> : <LeadMeetingPerformanceSection
      chartOnly
      animateBars
      chartTitle="Total Prospect Meeting Count"
      clientMetrics={[]}
      meetingMetrics={[]}
      exactMeetingCounts={loading ? Array<number | null>(10).fill(null) : performance.exactMeetingCounts}
      meetingCounts={loading ? Array<number | null>(10).fill(null) : performance.meetingCounts}
      totalMeetingCount={loading ? null : performance.totalMeetingCount}
      meetingEntityLabel="leads"
      meetingError={error}
      onOpenList={(listId, selection) => {
        if (listId === 'meeting-number-list' && selection?.meetingNumber) onOpenMeetingCount(selection.meetingNumber, selection.meetingCountMode);
      }}
    />}
    {error ? <Pressable preserveLayout accessibilityRole="button" onPress={() => {
      performance.retry();
      if (!prospects && prospectError) onRetryProspects();
    }} style={styles.retry}>
      <Text style={styles.retryText}>Retry</Text>
    </Pressable> : null}
    {filterActive ? <FilterActiveOutline /> : null}
  </View>;
}

const styles = StyleSheet.create({
  container: { flex: 1, minWidth: 0 },
  chartSkeleton: { flex: 1, minHeight: 190, minWidth: 0 },
  skeletonHeader: { minHeight: 34, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  skeletonIdentity: { minWidth: 0, flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 5 },
  skeletonTitle: { color: '#111827', fontSize: fontTokens.bodySmall, lineHeight: 15, fontWeight: '900' },
  skeletonBadge: { width: 148, height: 28, marginLeft: 'auto', padding: 6, borderWidth: 1, borderColor: '#D6E4FF', borderRadius: 16, backgroundColor: '#EFF5FF' },
  skeletonBadgeBlock: { width: '100%', height: '100%' },
  skeletonBody: { minWidth: 0, height: 130, flexDirection: 'row', alignItems: 'flex-start' },
  skeletonYAxis: { width: 26, height: 130, position: 'relative' },
  skeletonTick: { position: 'absolute', right: 3, width: 15, height: 7 },
  skeletonPlot: { flex: 1, minWidth: 0, height: 130, position: 'relative' },
  skeletonGrid: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: '#E2EAF6' },
  skeletonBars: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, flexDirection: 'row', alignItems: 'stretch' },
  skeletonBarColumn: { minWidth: 0, flex: 1, alignItems: 'center', justifyContent: 'flex-end', paddingHorizontal: 2 },
  skeletonBarValue: { position: 'absolute', width: 20, height: 9 },
  skeletonBar: { width: '52%', maxWidth: 28, borderTopLeftRadius: 5, borderTopRightRadius: 5 },
  skeletonXAxis: { minHeight: 20, marginLeft: 26, flexDirection: 'row', justifyContent: 'space-around' },
  skeletonXLabel: { flex: 1, color: palette.muted, fontSize: 9, lineHeight: 14, fontWeight: '600', textAlign: 'center' },
  retry: { alignSelf: 'flex-end', paddingHorizontal: 10, paddingVertical: 6 },
  retryText: { color: palette.primary, fontWeight: '700', fontSize: fontTokens.bodySmall },
});
