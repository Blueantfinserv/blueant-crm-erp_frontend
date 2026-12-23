import { useEffect, useState } from 'react';
import { meetingApi, type SalesHierarchyMember } from '../../api/meeting';
import { loadRmAssignedClientCount, rmTeamMemberFilter } from './rmTeamTotals';

type Metric = { value?: number; error: string | null };
type Snapshot = { identity: string; clients: Metric; prospects: Metric };
const pending = (): Metric => ({ error: null });

export function useRmTeamTotals(userId: string | number, members: readonly SalesHierarchyMember[], selectedId: number | undefined, enabled: boolean, rosterLoading: boolean, rosterError: string | null) {
  const rosterKey = members.map(member => `${member.employeeId}:${member.employeeCode}:${member.roleCode}`).join('|');
  const identity = `${userId}:${rosterKey}:${selectedId ?? 'all'}:${rosterLoading}:${rosterError ?? ''}`;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<Snapshot>({ identity: '', clients: pending(), prospects: pending() });
  useEffect(() => {
    if (!enabled || rosterLoading) return;
    const controller = new AbortController();
    setState({ identity, clients: pending(), prospects: pending() });
    const publish = (key: 'clients' | 'prospects', metric: Metric) => {
      if (!controller.signal.aborted) setState(previous => previous.identity === identity ? { ...previous, [key]: metric } : previous);
    };
    const run = async () => {
      try {
        if (rosterError) throw new Error(rosterError);
        const filter = rmTeamMemberFilter(members, selectedId);
        const selected = selectedId === undefined ? members : members.filter(member => member.employeeId === selectedId);
        const tasks = {
          clients: () => loadRmAssignedClientCount(selected, controller.signal),
          prospects: () => members.length ? meetingApi.getRmTeamProspectTotal(filter, controller.signal) : Promise.resolve(0),
        };
        await Promise.all((['clients', 'prospects'] as const).map(async key => {
          try { publish(key, { value: await tasks[key](), error: null }); }
          catch (error) { publish(key, { error: error instanceof Error ? error.message : 'Count could not load. Please retry.' }); }
        }));
      } catch (error) {
        const metric = { error: error instanceof Error ? error.message : 'Team is unavailable. Please retry.' };
        publish('clients', metric); publish('prospects', metric);
      }
    };
    void run();
    return () => controller.abort();
  }, [identity, enabled, attempt]);
  return { ...(state.identity === identity ? state : { identity, clients: pending(), prospects: pending() }), retry: () => setAttempt(value => value + 1) };
}
