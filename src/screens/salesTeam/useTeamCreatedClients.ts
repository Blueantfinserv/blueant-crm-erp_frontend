import { useEffect, useState } from 'react';
import { getTeamCreatedClients, loadTeamCreatedClients, subscribeTeamCreatedClients } from './teamCreatedClientsStore';
import { teamProspectScope } from './teamProspectStore';

export function useTeamCreatedClients(userId: string | number | undefined, day: string, enabled = true) {
  const identity = `${teamProspectScope(userId)}:${day}`;
  const [state, setState] = useState(() => getTeamCreatedClients(identity));
  useEffect(() => {
    if (!enabled) return;
    const update = () => setState(getTeamCreatedClients(identity));
    const unsubscribe = subscribeTeamCreatedClients(update);
    update(); void loadTeamCreatedClients(identity, day);
    return unsubscribe;
  }, [identity, day, enabled]);
  return { ...(state.identity === identity ? state : getTeamCreatedClients(identity)), reload: () => loadTeamCreatedClients(identity, day, true) };
}
