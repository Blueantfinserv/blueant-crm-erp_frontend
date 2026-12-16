import { useEffect, useState } from 'react';
import { getTeamProspects, loadTeamProspects, subscribeTeamProspects, teamProspectScope } from './teamProspectStore';
import { teamCalendarDate } from './taskSelectors';

export function useTeamProspects(userId: string | number | undefined) {
  const scope = teamProspectScope(userId);
  const [state, setState] = useState(() => getTeamProspects(scope));
  const [day, setDay] = useState(() => teamCalendarDate());
  useEffect(() => {
    const update = () => setState(getTeamProspects(scope));
    const unsubscribe = subscribeTeamProspects(update);
    update(); void loadTeamProspects(scope);
    let lastDay = teamCalendarDate();
    const timer = setInterval(() => {
      const nextDay = teamCalendarDate();
      if (lastDay !== nextDay) { lastDay = nextDay; setDay(nextDay); void loadTeamProspects(scope); }
    }, 30_000);
    return () => { unsubscribe(); clearInterval(timer); };
  }, [scope]);
  return { ...(state.scope === scope ? state : getTeamProspects(scope)), day, reload: () => loadTeamProspects(scope, true) };
}
