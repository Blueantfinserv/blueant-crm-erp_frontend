import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { AuthUser } from '../types/auth';
import { meetingApi } from '../api/meeting';
import { SecureStorageService } from '../services/SecureStorageService';
import { dashboardGreeting, nextGreetingDelay } from '../modules/salesManager/dashboard/greeting';
import { TodayOverviewCard } from '../modules/salesManager/dashboard/components/TodayOverviewCard';
import { theme } from '../theme/theme';

type MemberState = { scope: string; loading: boolean; count?: number; error?: string };

export function SalesTeamLeaderDashboard({ user }: { user: AuthUser }) {
  const { width } = useWindowDimensions();
  const compact = width < 768;
  const [greeting, setGreeting] = useState(() => dashboardGreeting(new Date()));
  const [scope, setScope] = useState(SecureStorageService.getSessionScope());
  const [members, setMembers] = useState<MemberState>({ scope, loading: true });
  const [prospects, setProspects] = useState<MemberState>({ scope, loading: true });
  const [revision, setRevision] = useState(0);
  const [prospectRevision, setProspectRevision] = useState(0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      const now = new Date(); setGreeting(dashboardGreeting(now));
      timer = setTimeout(update, nextGreetingDelay(now));
    };
    update(); return () => clearTimeout(timer);
  }, []);
  useEffect(() => SecureStorageService.subscribeSessionChanges(() => setScope(SecureStorageService.getSessionScope())), []);
  useEffect(() => {
    const controller = new AbortController();
    const owner = SecureStorageService.getSessionScope();
    const current = () => !controller.signal.aborted && owner === SecureStorageService.getSessionScope();
    setMembers({ scope: owner, loading: true });
    // One authorized list request. No lead, meeting-history, or detail reads.
    meetingApi.getSalesTeamMembers(controller.signal).then(response => {
      if (!current()) return;
      if (!Array.isArray(response.data)) throw new Error('Team member list is unavailable. Please retry.');
      const ids = new Set<number>();
      for (const member of response.data) {
        if (member.roleCode !== 'SALES_MANAGER' && member.roleCode !== 'SM') continue;
        if (!Number.isSafeInteger(member.employeeId) || member.employeeId! <= 0) throw new Error('Team member data is incomplete. Please retry.');
        ids.add(member.employeeId!);
      }
      setMembers({ scope: owner, loading: false, count: ids.size });
    }).catch(error => {
      if (current()) setMembers({ scope: owner, loading: false, error: error instanceof Error ? error.message : 'Could not load team members.' });
    });
    return () => controller.abort();
  }, [scope, revision]);
  useEffect(() => {
    const controller = new AbortController();
    const owner = SecureStorageService.getSessionScope();
    const current = () => !controller.signal.aborted && owner === SecureStorageService.getSessionScope();
    setProspects({ scope: owner, loading: true });
    // Backend computes the authorized team's total; do not fetch prospects or
    // sum individual member lists just to display this card.
    meetingApi.getSalesDashboardSummary(controller.signal).then(response => {
      if (!current()) return;
      const count = response.data?.teamMetrics?.totalLeads;
      if (!Number.isSafeInteger(count) || count! < 0) throw new Error('Team lead total is unavailable. Please retry.');
      setProspects({ scope: owner, loading: false, count });
    }).catch(error => {
      if (current()) setProspects({ scope: owner, loading: false, error: error instanceof Error ? error.message : 'Could not load team leads.' });
    });
    return () => controller.abort();
  }, [scope, prospectRevision]);
  const ready = members.scope === scope;
  const prospectsReady = prospects.scope === scope;
  return <View style={styles.page}>
    <View style={[styles.row, compact && styles.rowCompact]}>
      <View style={[styles.greeting, compact && styles.greetingCompact]}>
        <Text accessibilityRole="header" numberOfLines={compact ? 1 : 2} adjustsFontSizeToFit minimumFontScale={0.5} style={[styles.greetingText, compact && styles.greetingTextCompact]}>
          {`${greeting}${compact ? ' ' : '\n'}${user.fullName.trim().split(/\s+/)[0] || 'Executive'} \u{1F44B}`}
        </Text>
      </View>
      <View style={[styles.cards, compact && styles.cardsCompact]}>
      <View style={[styles.memberCard, compact && styles.cardCompact]}>
        <TodayOverviewCard columns={2} dashboardLayout showRankCircle={false} card={{
          id: 'total-members', title: 'Total Members', value: !ready || members.loading ? '...' : members.count ?? '\u2014',
          icon: 'account-multiple-outline', accentColor: '#2563EB', iconBackgroundColor: '#E3ECFF', cardBackgroundColor: '#F5F8FF',
        }} />
      </View>
      <View style={[styles.memberCard, compact && styles.cardCompact]}>
        <TodayOverviewCard columns={2} dashboardLayout showRankCircle={false} card={{
          id: 'all-prospect', title: 'All Prospect', value: !prospectsReady || prospects.loading ? '...' : prospects.count ?? '\u2014',
          icon: 'account-plus-outline', accentColor: '#0891B2', iconBackgroundColor: '#DBF5FC', cardBackgroundColor: '#F0FAFD',
        }} />
      </View>
      </View>
    </View>
    {ready && members.error && <View style={styles.errorRow}><Text accessibilityRole="alert" style={styles.error}>{members.error}</Text><Pressable accessibilityRole="button" onPress={() => setRevision(value => value + 1)}><Text style={styles.retry}>Retry</Text></Pressable></View>}
    {prospectsReady && prospects.error && <View style={styles.errorRow}><Text accessibilityRole="alert" style={styles.error}>All Prospect: {prospects.error}</Text><Pressable accessibilityRole="button" onPress={() => setProspectRevision(value => value + 1)}><Text style={styles.retry}>Retry</Text></Pressable></View>}
  </View>;
}

const styles = StyleSheet.create({
  page: { width: '100%', paddingHorizontal: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  rowCompact: { flexDirection: 'column', alignItems: 'flex-start', gap: 10 },
  greeting: { width: 200, minHeight: 88, justifyContent: 'center' },
  greetingCompact: { width: '100%', minHeight: 44 },
  greetingText: { color: theme.colors.text, fontSize: 22, lineHeight: 30, fontWeight: '800' },
  greetingTextCompact: { fontSize: 24, lineHeight: 32 },
  cards: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 16, minWidth: 0 },
  cardsCompact: { flex: 0, width: '100%', gap: 10 },
  memberCard: { width: 190, maxWidth: '100%' },
  cardCompact: { width: undefined, flexBasis: '45%', flexGrow: 1, minWidth: 0 },
  errorRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginTop: 12 },
  error: { color: '#DC2626', fontSize: 12 }, retry: { color: '#2563EB', fontWeight: '700', padding: 8 },
});
