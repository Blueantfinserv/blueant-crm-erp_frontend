import { useEffect, useState } from 'react';
import { meetingApi, type RmTlDashboardSummary, type SalesHierarchyMember } from '../../api/meeting';
import { SecureStorageService } from '../../services/SecureStorageService';
import { rmTeamMemberFilter, rmTlConvertedStatusTotal } from './rmTeamTotals';
import { teamCalendarDate } from './taskSelectors';

type Metric = { value?: number; error: string | null };
type Snapshot = {
  identity: string;
  summary?: RmTlDashboardSummary;
  summaryError: string | null;
  loading: boolean;
  clients: Metric;
  prospects: Metric;
  notMet8w: Metric;
  notMet12w: Metric;
  otherClients: Metric;
  metLastWeek: Metric;
  meetings: { today: Metric; thisWeek: Metric; thisMonth: Metric };
};
const pending = (): Metric => ({ error: null });
const fromCount = (value: number | undefined, error: string): Metric =>
  Number.isSafeInteger(value) && value! >= 0 ? { value, error: null } : { error };
const pendingSnapshot = (identity: string, loading = false): Snapshot => ({
  identity,
  summaryError: null,
  loading,
  clients: pending(),
  prospects: pending(),
  notMet8w: pending(),
  notMet12w: pending(),
  otherClients: pending(),
  metLastWeek: pending(),
  meetings: { today: pending(), thisWeek: pending(), thisMonth: pending() },
});

const cache = new Map<string, Snapshot>();
SecureStorageService.subscribeSessionChanges(() => cache.clear());

export function useRmTeamTotals(userId: string | number, members: readonly SalesHierarchyMember[], selectedId: number | undefined, enabled: boolean, rosterLoading: boolean, rosterError: string | null) {
  const rosterKey = members.map(member => `${member.employeeId}:${member.employeeCode}:${member.roleCode}`).join('|');
  const today = teamCalendarDate();
  const identity = `${SecureStorageService.getSessionScope()}:${userId}:${rosterKey}:${selectedId ?? 'all'}:${today}`;
  const [refresh, setRefresh] = useState({ identity: '', count: 0 });
  const [state, setState] = useState<Snapshot>(() => cache.get(identity) ?? pendingSnapshot(identity, enabled && !rosterError));
  useEffect(() => {
    if (!enabled) {
      setState(pendingSnapshot(identity));
      return;
    }
    if (rosterLoading) {
      setState(cache.get(identity) ?? pendingSnapshot(identity, true));
      return;
    }
    if (rosterError) {
      if (!cache.has(identity)) {
        const metric = { error: rosterError };
        setState({
          ...pendingSnapshot(identity),
          summaryError: rosterError,
          clients: metric,
          prospects: metric,
          notMet8w: metric,
          notMet12w: metric,
          meetings: { today: metric, thisWeek: metric, thisMonth: metric },
        });
      }
      return;
    }
    const cached = cache.get(identity);
    if (cached && refresh.identity !== identity) {
      setState(cached);
      return;
    }
    const controller = new AbortController();
    if (!cached) setState(pendingSnapshot(identity, true));
    const run = async () => {
      try {
        if (rosterError) throw new Error(rosterError);
        const filter = rmTeamMemberFilter(members, selectedId);
        const [summaryResult, twelveWeekResult] = await Promise.allSettled([
          meetingApi.getRmTlDashboardSummary({
            ...filter, fromDate: `${today.slice(0, 4)}-01-01`, toDate: today, notMetWeeks: 8,
          }, controller.signal),
          meetingApi.getRmTlDashboardSummary({
            ...filter, fromDate: `${today.slice(0, 4)}-01-01`, toDate: today, notMetWeeks: 12,
          }, controller.signal),
        ]);
        if (controller.signal.aborted) return;
        const summaryError = summaryResult.status === 'rejected'
          ? summaryResult.reason instanceof Error ? summaryResult.reason.message : 'Dashboard summary could not be loaded. Please retry.'
          : null;
        const summaryResponse = summaryResult.status === 'fulfilled' ? summaryResult.value.data : undefined;
        const executiveSummary = summaryResponse?.executiveSummary;
        const clientMeetings = summaryResponse?.combinedTeamClientMetrics;
        const notMet8wError = summaryError ?? 'Dashboard summary is missing the 8-week not-met client count. Please retry.';
        const notMet12wResponse = twelveWeekResult.status === 'fulfilled' ? twelveWeekResult.value.data : undefined;
        const notMet12wError = twelveWeekResult.status === 'rejected'
          ? twelveWeekResult.reason instanceof Error ? twelveWeekResult.reason.message : '12-week client contact count could not be loaded. Please retry.'
          : 'Dashboard summary is missing the 12-week not-met client count. Please retry.';
        const clientsError = 'Dashboard summary is missing the total client count. Please retry.';
        const prospectsError = 'Dashboard summary is missing the total prospect count. Please retry.';
        const meetingsError = 'Dashboard summary is missing conducted client meeting counts. Please retry.';
        if (!controller.signal.aborted) {
          const next: Snapshot = {
            identity,
            summary: summaryResponse,
            summaryError,
            loading: false,
            clients: fromCount(executiveSummary?.totalClients, summaryError ?? clientsError),
            prospects: fromCount(executiveSummary?.totalLeads, summaryError ?? prospectsError),
            notMet8w: fromCount(summaryResponse?.combinedTeamClientMetrics?.contactRecency?.clientsNotMet, notMet8wError),
            notMet12w: fromCount(notMet12wResponse?.combinedTeamClientMetrics?.contactRecency?.clientsNotMet, notMet12wError),
            otherClients: pending(),
            metLastWeek: fromCount(
              clientMeetings?.contactRecency?.clientsMetLastWeek,
              summaryError ?? 'Dashboard summary is missing the client count met last week. Please retry.',
            ),
            meetings: {
              today: fromCount(clientMeetings?.completedClientMeetingsToday, summaryError ?? meetingsError),
              thisWeek: fromCount(clientMeetings?.completedClientMeetingsThisWeek, summaryError ?? meetingsError),
              thisMonth: fromCount(clientMeetings?.completedClientMeetingsThisMonth, summaryError ?? meetingsError),
            },
          };
          cache.set(identity, next);
          setState(next);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : 'Team is unavailable. Please retry.';
        const metric = { error: message };
        setState({
          identity,
          summaryError: message,
          loading: false,
          clients: metric,
          prospects: metric,
          notMet8w: metric,
          notMet12w: metric,
          otherClients: pending(),
          metLastWeek: metric,
          meetings: { today: metric, thisWeek: metric, thisMonth: metric },
        });
      }
    };
    void run();
    return () => controller.abort();
  }, [identity, enabled, refresh, rosterLoading, rosterError]);
  const convertedStatusLeads = !enabled || rosterLoading
    ? pending()
    : rosterError
      ? { error: rosterError }
      : rmTlConvertedStatusTotal(members, selectedId);
  return {
    ...(state.identity === identity ? state : cache.get(identity) ?? pendingSnapshot(identity, enabled && !rosterError)),
    convertedStatusLeads,
    retry: () => setRefresh(value => ({ identity, count: value.count + 1 })),
  };
}
