import { Surface } from '../../components/ui/Surface';
import { palette, fontTokens } from '../../theme/designTokens';
import { FilterActiveOutline } from '../../components/FilterActiveOutline';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Button as Pressable } from '../../components/ui/Button';
import { Icon } from 'react-native-paper';
import { LoadingSkeleton, SkeletonBlock } from '../../components/LoadingSkeleton';
import { teamMeetingPeriods, type TeamMeetingPeriod } from './meetingPeriods';
import { useTeamMeetingCounts, type TeamPeriodMetric } from './useTeamMeetingCounts';
import type { TeamMeetingPeriodCounts } from './teamTrendSelectors';

export function TeamMeetingsCard({ userId, day, onOpen, kind = 'meetings', meetingCounts, onRetryMeetingCounts, targets, filterActive = false }: {
  filterActive?: boolean;
  userId: string | number;
  day: string;
  onOpen: (period: TeamMeetingPeriod) => void;
  kind?: TeamPeriodMetric;
  targets?: Partial<Record<TeamMeetingPeriod, number | null>>;
  meetingCounts?: TeamMeetingPeriodCounts;
  onRetryMeetingCounts?: () => void;
}) {
  const compact = useWindowDimensions().width < 768;
  const query = useTeamMeetingCounts(userId, day, kind, meetingCounts === undefined);
  const counts = meetingCounts ?? query.counts;
  const retry = onRetryMeetingCounts ?? query.retry;
  const clients = kind === 'clients';
  const accent = clients ? palette.primary : '#0DAD45';
  const periods = teamMeetingPeriods.filter(period => !clients || period.id !== 'yesterday');
  return <Surface preserveLayout style={[styles.card, clients && styles.clientsCard, compact && styles.mobile]}>
    <View style={[styles.heading, compact && styles.mobileHeading]}><View style={[styles.icon, clients && styles.clientsIcon, compact && styles.mobileIcon]}><Icon source={clients ? 'account-plus-outline' : 'calendar-check-outline'} size={compact ? 16 : 18} color={accent} /></View><Text numberOfLines={1} style={[styles.title, compact && styles.mobileTitle]}>{clients ? 'Number of Clients Made' : 'Number of Meetings'}</Text></View>
    <View style={styles.periods}>{periods.map((period, index) => {
      const count = counts[period.id] ?? { value: null, error: false };
      return <Pressable preserveLayout key={period.id} accessibilityRole="button" accessibilityLabel={`${period.label} ${clients ? 'clients made' : 'conducted meetings'}${count.value !== null ? `: ${count.value}${targets ? `, target ${targets[period.id] ?? 'unavailable'}` : ''}` : ''}`} onPress={count.error && count.value === null ? retry : () => onOpen(period.id)} style={[styles.period, index < periods.length - 1 && styles.divider, compact && styles.mobilePeriod]}>
        <Text numberOfLines={1} style={[styles.label, compact && styles.mobileLabel]}>{period.label}</Text>
        {count.value !== null ? <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.value, compact && styles.mobileValue, { color: accent }]}>{targets ? <>{count.value.toLocaleString('en-IN')}<Text style={[styles.target, compact && styles.mobileTarget]}> / {targets[period.id] === null ? '-' : targets[period.id]!.toLocaleString('en-IN')}</Text></> : count.value.toLocaleString('en-IN')}</Text>
          : count.error ? <Text style={[styles.value, compact && styles.mobileValue, { color: accent }]}>Retry</Text>
            : <LoadingSkeleton accessibilityLabel={`Loading ${period.label.toLowerCase()} ${clients ? 'clients made' : 'conducted meetings'}`} style={[styles.valueSkeleton, compact && styles.mobileValueSkeleton]}><SkeletonBlock style={styles.valueSkeletonBlock} /></LoadingSkeleton>}
      </Pressable>;
    })}</View>
    {filterActive ? <FilterActiveOutline /> : null}
  </Surface>;
}
const styles = StyleSheet.create({
  card: { width: 370, maxWidth: '100%', borderWidth: 1, borderLeftWidth: 4, borderColor: '#CBEED9', borderLeftColor: '#0DAD45', backgroundColor: '#F2FBF6', borderRadius: 18, padding: 4, gap: 2 }, mobile: { width: '100%', paddingHorizontal: 8, paddingVertical: 2, gap: 0, borderRadius: 14 }, clientsCard: { borderColor: '#D5E2FF', borderLeftColor: palette.primary, backgroundColor: '#F4F7FF' }, clientsIcon: { backgroundColor: '#E5EEFF' },
  mobileHeading: { minHeight: 18, marginBottom: 0, gap: 4 },
  mobileIcon: { width: 18, height: 18, borderRadius: 9 },
  mobileTitle: { flex: 1, minWidth: 0, fontSize: fontTokens.small, lineHeight: 14, fontWeight: '900' },
  mobilePeriod: { minWidth: 0, minHeight: 34, paddingVertical: 0, paddingHorizontal: 2, justifyContent: 'center', gap: 1 },
  mobileLabel: { fontSize: 7, lineHeight: 9, fontWeight: '700' },
  mobileValue: { fontSize: fontTokens.bodyLarge, lineHeight: 18 },
  mobileValueSkeleton: { width: 32, height: 18, marginTop: 0 },
  heading: { marginBottom: 2, flexDirection: 'row', alignItems: 'center', gap: 8 }, icon: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#DFF5E8', alignItems: 'center', justifyContent: 'center' }, title: { fontSize: 15, lineHeight: 18, fontWeight: '800', color: '#142039' },
  periods: { flexDirection: 'row' }, period: { flex: 1, alignItems: 'center', paddingVertical: 3, gap: 2 }, divider: { borderRightWidth: 1, borderRightColor: '#D8E8E1' }, label: { fontSize: fontTokens.small, lineHeight: 14, color: '#526A80', fontWeight: '600' }, value: { color: '#0DAD45', fontWeight: '900', fontSize: 22, lineHeight: 26 },
  target: { fontSize: fontTokens.bodySmall, lineHeight: 16, fontWeight: '600', color: palette.muted },
  mobileTarget: { fontSize: 9, lineHeight: 12 },
  valueSkeleton: { width: 42, height: 22, marginTop: 4 },
  valueSkeletonBlock: { width: '100%', height: '100%' },
});
