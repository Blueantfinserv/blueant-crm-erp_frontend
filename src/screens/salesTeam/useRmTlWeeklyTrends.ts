import { useEffect, useState } from 'react';
import { meetingApi, type SalesHierarchyMember } from '../../api/meeting';
import type { RmTlClientAnalytics } from '../../api/rmTlDashboardTypes';
import { SecureStorageService } from '../../services/SecureStorageService';
import { rmTeamMemberFilter } from './rmTeamTotals';
import { teamCalendarDate } from './taskSelectors';
import { buildRmTlWeeklyTrends } from './rmTlWeeklyTrends';

export function useRmTlWeeklyTrends(userId: string | number, members: readonly SalesHierarchyMember[], selectedId: number | undefined, rosterLoading: boolean, rosterError: string | null) {
  const today = teamCalendarDate();
  const year = today.slice(0, 4);
  const fromDate = `${year}-01-01`, toDate = `${year}-12-31`;
  const rosterKey = members.map(member => `${member.employeeId}:${member.roleCode}`).join('|');
  const identity = `${SecureStorageService.getSessionScope()}:${userId}:${rosterKey}:${selectedId ?? 'all'}:${today}:weekly`;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{identity: string; data?: RmTlClientAnalytics; error: string | null}>({identity, error: null});
  useEffect(() => {
    if (rosterLoading || rosterError) return;
    const controller = new AbortController();
    setState({identity, error: null});
    void (async () => {
      try {
        const response = await meetingApi.getRmTlClientAnalytics({
          ...rmTeamMemberFilter(members, selectedId), fromDate, toDate, granularity: 'WEEKLY',
        }, controller.signal);
        const data = response.data;
        if (!data || !Array.isArray(data.buckets)
          || (data.fromDate ?? data.scope?.fromDate) !== fromDate
          || (data.toDate ?? data.scope?.toDate) !== toDate
          || (data.granularity ?? data.scope?.granularity) !== 'WEEKLY') {
          throw new Error('Weekly analytics returned a different range or granularity. Please retry.');
        }
        if (!controller.signal.aborted) setState({identity, data, error: null});
      } catch (reason) {
        if (!controller.signal.aborted) setState({identity, error: reason instanceof Error ? reason.message : 'Weekly trends could not be loaded.'});
      }
    })();
    return () => controller.abort();
  }, [identity, attempt, rosterLoading, rosterError]);
  const current = !rosterLoading && !rosterError && state.identity === identity ? state : undefined;
  const error = rosterError ?? current?.error ?? null;
  return { ...buildRmTlWeeklyTrends(current?.data, today), error,
    loading: !current?.data && !error, retry: () => setAttempt(value => value + 1) };
}
