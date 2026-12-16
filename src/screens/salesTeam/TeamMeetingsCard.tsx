import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Icon } from 'react-native-paper';
import { LoadingSkeleton, SkeletonBlock } from '../../components/LoadingSkeleton';
import { teamMeetingPeriods, type TeamMeetingPeriod } from './meetingPeriods';
import { useTeamMeetingCounts, type TeamPeriodMetric } from './useTeamMeetingCounts';

export function TeamMeetingsCard({ userId, day, onOpen, kind = 'meetings' }: { userId: string | number; day: string; onOpen: (period: TeamMeetingPeriod) => void; kind?: TeamPeriodMetric }) {
  const compact = useWindowDimensions().width < 768;
  const { counts, retry } = useTeamMeetingCounts(userId, day, kind);
  const clients = kind === 'clients';
  const accent = clients ? '#2563EB' : '#0DAD45';
  return <View style={[styles.card, clients && styles.clientsCard, compact && styles.mobile]}>
    <View style={styles.heading}><View style={[styles.icon, clients && styles.clientsIcon]}><Icon source={clients ? 'account-plus-outline' : 'calendar-check-outline'} size={18} color={accent} /></View><Text style={styles.title}>{clients ? 'Number of Clients Made' : 'Number of Meetings'}</Text></View>
    <View style={styles.periods}>{teamMeetingPeriods.map((period, index) => {
      const count = counts[period.id];
      return <Pressable key={period.id} accessibilityRole="button" accessibilityLabel={`${period.label} ${clients ? 'clients made' : 'conducted meetings'}${count.value !== null ? `: ${count.value}` : ''}`} onPress={count.error && count.value === null ? retry : () => onOpen(period.id)} style={[styles.period, index < 2 && styles.divider]}>
        <Text style={styles.label}>{period.label}</Text>
        {count.value !== null ? <Text style={[styles.value, { color: accent }]}>{count.value.toLocaleString('en-IN')}</Text>
          : count.error ? <Text style={[styles.value, { color: accent }]}>Retry</Text>
            : <LoadingSkeleton accessibilityLabel={`Loading ${period.label.toLowerCase()} ${clients ? 'clients made' : 'conducted meetings'}`} style={styles.valueSkeleton}><SkeletonBlock style={styles.valueSkeletonBlock} /></LoadingSkeleton>}
      </Pressable>;
    })}</View>
  </View>;
}
const styles = StyleSheet.create({
  card: { width: 370, maxWidth: '100%', borderWidth: 1, borderLeftWidth: 4, borderColor: '#CBEED9', borderLeftColor: '#0DAD45', backgroundColor: '#F2FBF6', borderRadius: 18, padding: 4, gap: 2 }, mobile: { width: '100%', paddingTop: 8 }, clientsCard: { borderColor: '#D5E2FF', borderLeftColor: '#2563EB', backgroundColor: '#F4F7FF' }, clientsIcon: { backgroundColor: '#E5EEFF' },
  heading: { marginBottom: 2, flexDirection: 'row', alignItems: 'center', gap: 8 }, icon: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#DFF5E8', alignItems: 'center', justifyContent: 'center' }, title: { fontSize: 15, lineHeight: 18, fontWeight: '800', color: '#142039' },
  periods: { flexDirection: 'row' }, period: { flex: 1, alignItems: 'center', paddingVertical: 3, gap: 2 }, divider: { borderRightWidth: 1, borderRightColor: '#D8E8E1' }, label: { fontSize: 11, lineHeight: 14, color: '#526A80', fontWeight: '600' }, value: { color: '#0DAD45', fontWeight: '900', fontSize: 22, lineHeight: 26 },
  valueSkeleton: { width: 42, height: 22, marginTop: 4 },
  valueSkeletonBlock: { width: '100%', height: '100%' },
});
