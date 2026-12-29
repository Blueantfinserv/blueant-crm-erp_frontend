import { useEffect, useState } from 'react';
import { meetingApi } from '../../api/meeting';
import { teamProspectScope } from './teamProspectStore';
import { teamMeetingRange, teamMeetingVerificationStatuses } from './meetingPeriods';

export function useTeamTodayMeetingCount(userId: string | number, day: string, memberId: number | undefined, enabled: boolean, scopeReady = true) {
  const identity = `${teamProspectScope(userId)}:${day}:${memberId ?? 'all'}`;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ identity: string; value: number | null; error: boolean }>({ identity: '', value: null, error: false });
  useEffect(() => {
    if (!enabled || !scopeReady) return;
    const controller = new AbortController();
    const refresh = async () => {
      try {
        const response = await meetingApi.getTeamConductedMeetings({
          ...teamMeetingRange('today', day), verificationStatuses: teamMeetingVerificationStatuses('today'),
          ...(memberId === undefined ? {} : { smEmployeeId: memberId }),
        }, 0, 1, controller.signal);
        const value = response.data?.totalElements;
        if (!Number.isSafeInteger(value) || value! < 0) throw new Error('Today meeting count is unavailable.');
        if (!controller.signal.aborted) setState({ identity, value: value!, error: false });
      } catch {
        if (!controller.signal.aborted) setState({ identity, value: null, error: true });
      }
    };
    void refresh();
    return () => controller.abort();
  }, [identity, enabled, scopeReady, attempt]);
  return {
    count: state.identity === identity && scopeReady ? { value: state.value, error: state.error } : { value: null, error: false },
    retry: () => setAttempt(value => value + 1),
  };
}
