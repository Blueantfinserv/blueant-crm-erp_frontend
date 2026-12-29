import { useEffect, useState } from 'react';
import { meetingApi } from '../../api/meeting';
import { SecureStorageService } from '../../services/SecureStorageService';
import { selectRmScMembers } from './teamMemberSelectors';
import type { SalesHierarchyMember } from '../../api/meeting';

type RosterState = { identity: string; members: SalesHierarchyMember[]; loading: boolean; error: string | null };
const rosterCache = new Map<string, SalesHierarchyMember[]>();
SecureStorageService.subscribeSessionChanges(() => rosterCache.clear());

export function useMappedRmTeam(userId: string | number) {
  const identity = `${SecureStorageService.getSessionScope()}:${userId}`;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<RosterState>(() => {
    const cached = rosterCache.get(identity);
    return { identity, members: cached ?? [], loading: !cached, error: null };
  });
  useEffect(() => {
    const cached = rosterCache.get(identity);
    if (cached && attempt === 0) {
      setState({ identity, members: cached, loading: false, error: null });
      return;
    }
    const controller = new AbortController();
    setState({ identity, members: cached ?? [], loading: !cached, error: null });
    void meetingApi.getSalesTeamMembers(controller.signal).then(response => {
      if (!Array.isArray(response.data)) throw new Error('Mapped team response is incomplete. Please retry.');
      const members = selectRmScMembers(response.data);
      if (!controller.signal.aborted) {
        rosterCache.set(identity, members);
        setState({ identity, members, loading: false, error: null });
      }
    }).catch(error => {
      if (!controller.signal.aborted) setState({ identity, members: cached ?? [], loading: false, error: error instanceof Error ? error.message : 'Mapped team could not load. Please retry.' });
    });
    return () => controller.abort();
  }, [identity, attempt]);
  return {
    ...(state.identity === identity
      ? state
      : { identity, members: rosterCache.get(identity) ?? [], loading: !rosterCache.has(identity), error: null }),
    reload: async () => { setAttempt(value => value + 1); },
  };
}
