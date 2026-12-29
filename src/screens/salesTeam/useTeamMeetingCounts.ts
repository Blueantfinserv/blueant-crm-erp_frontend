import { useEffect, useState } from 'react';
import { meetingApi } from '../../api/meeting';
import { SecureStorageService } from '../../services/SecureStorageService';
import { teamProspectScope } from './teamProspectStore';
import { teamMeetingPeriods, teamMeetingRange, teamMeetingVerificationStatuses, type TeamMeetingPeriod } from './meetingPeriods';
import { useTeamCreatedClients } from './useTeamCreatedClients';
import { filterTeamCreatedClients } from './clientCreatedSelectors';

type Count = { value: number | null; error: boolean };
const emptyCounts = (): Record<TeamMeetingPeriod, Count> => ({ yesterday: { value: null, error: false }, today: { value: null, error: false }, thisWeek: { value: null, error: false }, last4Weeks: { value: null, error: false } });
const cache = new Map<string, number>();
SecureStorageService.subscribeSessionChanges(() => cache.clear());
export type TeamPeriodMetric = 'meetings' | 'clients';
const keyFor = (scope: string, kind: TeamPeriodMetric, period: TeamMeetingPeriod, day: string) => `${scope}:${kind}:${period}:${teamMeetingRange(period, day).fromDate}:${day}`;
function cachedCounts(scope: string, day: string, kind: TeamPeriodMetric) {
  const counts = emptyCounts();
  for (const period of teamMeetingPeriods) counts[period.id].value = cache.get(keyFor(scope, kind, period.id, day)) ?? null;
  return counts;
}
export function useTeamMeetingCounts(userId: string | number, day: string, kind: TeamPeriodMetric = 'meetings', enabled = true) {
  const clients = useTeamCreatedClients(userId, day, enabled && kind === 'clients');
  const scope = teamProspectScope(userId);
  const identity = `${scope}:${kind}:${day}`;
  const [state, setState] = useState(() => ({ identity, counts: cachedCounts(scope, day, kind) }));
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (kind === 'clients' || !enabled) return;
    const controller = new AbortController();
    setState({ identity, counts: cachedCounts(scope, day, kind) });
    const load = meetingApi.getTeamConductedMeetings;
    for (const period of teamMeetingPeriods) {
      const key = keyFor(scope, kind, period.id, day), previous = cache.get(key);
      if (previous !== undefined) continue;
      void load({ ...teamMeetingRange(period.id, day), verificationStatuses: teamMeetingVerificationStatuses(period.id) }, 0, 1, controller.signal).then(result => {
        if (controller.signal.aborted) return;
        const value = result.data?.totalElements;
        if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new Error('Meeting count unavailable');
        cache.set(key, value);
        setState(current => current.identity === identity ? { identity, counts: { ...current.counts, [period.id]: { value, error: false } } } : current);
      }).catch(() => {
        if (!controller.signal.aborted) setState(current => current.identity === identity ? { identity, counts: { ...current.counts, [period.id]: { value: previous ?? null, error: true } } } : current);
      });
    }
    return () => controller.abort();
  }, [identity, scope, day, kind, retry, enabled]);
  if (kind === 'clients') {
    const counts = emptyCounts();
    for (const period of teamMeetingPeriods) counts[period.id] = {
      value: clients.records ? filterTeamCreatedClients(clients.records, period.id, day).length : null,
      error: clients.records === null && Boolean(clients.error),
    };
    return { counts, retry: clients.reload };
  }
  return { counts: state.identity === identity ? state.counts : cachedCounts(scope, day, kind), retry: () => setRetry(value => value + 1) };
}
