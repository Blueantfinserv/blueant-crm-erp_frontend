import { useEffect, useState } from 'react';
import { meetingApi } from '../../api/meeting';
import { selectRmScMembers } from './teamMemberSelectors';
import type { SalesHierarchyMember } from '../../api/meeting';

export function useMappedRmTeam(userId: string | number) {
  const identity = String(userId);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ identity: string; members: SalesHierarchyMember[]; loading: boolean; error: string | null }>({ identity: '', members: [], loading: true, error: null });
  useEffect(() => {
    const controller = new AbortController();
    setState({ identity, members: [], loading: true, error: null });
    void meetingApi.getSalesTeamMembers(controller.signal).then(response => {
      if (!Array.isArray(response.data)) throw new Error('Mapped team response is incomplete. Please retry.');
      const members = selectRmScMembers(response.data);
      if (!controller.signal.aborted) setState({ identity, members, loading: false, error: null });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ identity, members: [], loading: false, error: error instanceof Error ? error.message : 'Mapped team could not load. Please retry.' });
    });
    return () => controller.abort();
  }, [identity, attempt]);
  return {
    ...(state.identity === identity ? state : { identity, members: [], loading: true, error: null }),
    reload: async () => { setAttempt(value => value + 1); },
  };
}
