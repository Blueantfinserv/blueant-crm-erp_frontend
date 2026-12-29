import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { SalesHierarchyMember } from '../../api/meeting';
import { SecureStorageService } from '../../services/SecureStorageService';
import { Button as Pressable } from '../../components/ui/Button';
import { palette } from '../../theme/designTokens';
import { previousTeamWeek, teamCalendarDate } from './taskSelectors';
import { loadLastWeekClientBreakdown } from './lastWeekClientBreakdown';

const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function lastWeekDays(today: string) {
  const { start } = previousTeamWeek(today);
  return labels.map((label, index) => {
    const date = new Date(`${start}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + index);
    return { label, date: date.toISOString().slice(0, 10) };
  });
}

export function WeekMeetingBifurcation({ userId, members, selectedId, loading, error, expectedCount, weekStart, weekEnd }: {
  userId: string | number; members: readonly SalesHierarchyMember[]; selectedId?: number; loading: boolean; error: string | null;
  expectedCount?: number; weekStart?: string; weekEnd?: string;
}) {
  const today = teamCalendarDate();
  const days = weekStart && weekEnd ? labels.map((label, index) => {
    const date = new Date(`${weekStart}T12:00:00Z`); date.setUTCDate(date.getUTCDate() + index);
    return {label, date: date.toISOString().slice(0,10)};
  }) : lastWeekDays(today);
  const scoped = selectedId === undefined ? members : members.filter(member => member.employeeId === selectedId);
  const identity = `${SecureStorageService.getSessionScope()}:${userId}:${today}:${days[0].date}:${expectedCount}:${selectedId ?? 'all'}:${scoped.map(member => `${member.employeeId}:${member.roleCode}`).join('|')}`;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ identity: string; counts: Record<string, number>; failed: string | null }>({identity, counts: {}, failed: null});
  useEffect(() => {
    if (loading || error || expectedCount === undefined) return;
    const controller = new AbortController();
    setState({identity, counts: {}, failed: null});
    void loadLastWeekClientBreakdown(members, days.map(day => day.date), expectedCount, controller.signal, selectedId)
      .then(counts => { if (!controller.signal.aborted) setState({identity, counts, failed: null}); })
      .catch(reason => { if (!controller.signal.aborted) setState({identity, counts: {}, failed: reason instanceof Error ? reason.message : 'Breakdown unavailable.'}); });
    return () => controller.abort();
  }, [identity, attempt, loading, error]);
  const current = state.identity === identity && !loading && !error ? state : undefined;
  return <View style={styles.container}>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    {current?.failed ? <Pressable preserveLayout onPress={() => setAttempt(value => value + 1)}><Text style={styles.error}>{current.failed} Tap to retry.</Text></Pressable> : null}
    <View style={styles.sheet}>
    <View style={styles.weekHeader}>
      <Text style={styles.memberColumnLabel}>Member</Text>
      <View style={styles.days}>{days.map(day => <Text key={day.date} style={styles.dayLabel}>{day.label}</Text>)}</View>
    </View>
    <ScrollView style={styles.rows} contentContainerStyle={styles.memberList} showsVerticalScrollIndicator={false} nestedScrollEnabled>
      {scoped.map((member, index) => <View key={member.employeeId} style={[styles.memberCard, index % 2 === 0 && styles.tintedRow]}>
        <View style={styles.memberHeading}>
          <Text numberOfLines={2} style={styles.name}>{member.employeeName ?? member.employeeCode ?? 'Member'}</Text>
        </View>
        <View style={styles.days}>
          {days.map(day => {
            const count = current?.counts[`${member.employeeId}:${day.date}`];
            return <View key={day.date} style={styles.day} accessible
              accessibilityLabel={`${member.employeeName ?? 'Member'}, ${day.label} ${day.date}: ${count ?? 'unavailable'} unique clients met`}>
              <Text style={[styles.count, count === 0 && styles.zeroCount]}>{count ?? '—'}</Text>
            </View>;
          })}
        </View>
      </View>)}
      {!loading && !error && scoped.length === 0 ? <Text style={styles.empty}>{selectedId === undefined ? 'No mapped team members.' : 'Selected member unavailable.'}</Text> : null}
    </ScrollView>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  container: {flex: 1, minHeight: 0, gap: 4, marginTop: 8},
  sheet: {flex: 1, minHeight: 0, backgroundColor: palette.white, borderRadius: 8, paddingHorizontal: 7, overflow: 'hidden'},
  rows: {flex: 1, minHeight: 0}, memberList: {paddingBottom: 2},
  weekHeader: {flexDirection: 'row', alignItems: 'center', minHeight: 25, gap: 5, borderBottomWidth: 1, borderBottomColor: '#D7E5FC', backgroundColor: '#EDF4FF', borderRadius: 5},
  memberColumnLabel: {width: '32%', fontSize: 9, fontWeight: '600', color: '#3D639D'},
  memberCard: {flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36, paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: '#F0F3F9'},
  tintedRow: {backgroundColor: '#F5F9FF'},
  memberHeading: {width: '32%', minWidth: 0},
  name: {fontSize: 9, lineHeight: 12, fontWeight: '600', color: '#263B59'},
  days: {flex: 1, minWidth: 0, flexDirection: 'row'},
  day: {flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center'},
  dayLabel: {flex: 1, minWidth: 0, textAlign: 'center', fontSize: 8, lineHeight: 11, fontWeight: '600', color: '#3D639D'},
  count: {fontSize: 11, lineHeight: 15, fontWeight: '700', color: '#128563'},
  zeroCount: {fontWeight: '400', color: '#A4B0C2'},
  error: {fontSize: 9, color: palette.danger}, empty: {padding: 8, fontSize: 10, color: palette.muted},
});
