import { meetingApi, type TeamProspect } from '../../api/meeting';
import { SecureStorageService } from '../../services/SecureStorageService';
import { teamProspectKey } from './taskSelectors';
import { TEAM_DASHBOARD_PAGE_SIZE } from './dashboardRequestConfig';

export type TeamProspectSnapshot = { scope: string; prospects: TeamProspect[] | null; loading: boolean; error: string | null };
let snapshot: TeamProspectSnapshot = { scope: '', prospects: null, loading: false, error: null };
let request: { scope: string; controller: AbortController; promise: Promise<void> } | null = null;
const listeners = new Set<() => void>();
const publish = (value: TeamProspectSnapshot) => { snapshot = value; listeners.forEach(listener => listener()); };
export const teamProspectScope = (userId: string | number | undefined) => `${SecureStorageService.getSessionScope()}:${userId}:team-scope`;
export function getTeamProspects(scope: string): TeamProspectSnapshot {
  return snapshot.scope === scope ? snapshot : { scope, prospects: null, loading: false, error: null };
}
export const subscribeTeamProspects = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
SecureStorageService.subscribeSessionChanges(() => {
  request?.controller.abort(); request = null;
  publish({ scope: '', prospects: null, loading: false, error: null });
});

export function loadTeamProspects(scope: string, force = false): Promise<void> {
  if (snapshot.scope !== scope) {
    request?.controller.abort(); request = null;
    snapshot = { scope, prospects: null, loading: false, error: null };
  }
  const previous = getTeamProspects(scope);
  if (request?.scope === scope) return request.promise;
  if (!force && previous.prospects) return Promise.resolve();
  const controller = new AbortController();
  publish({ ...previous, loading: true, error: null });
  const current = () => !controller.signal.aborted && snapshot.scope === scope;
  const promise = (async () => {
    try {
      const first = (await meetingApi.getTeamProspects({}, 0, TEAM_DASHBOARD_PAGE_SIZE, controller.signal)).data;
      if (!current()) return;
      if (!Array.isArray(first?.content) || !Number.isSafeInteger(first.totalElements) || first.totalElements! < 0
        || !Number.isSafeInteger(first.totalPages) || first.totalPages! < 0
        || typeof first.pageSize !== 'number' || first.pageSize <= 0) throw new Error('Team prospect pagination is incomplete.');
      const total = first.totalElements!;
      const pages: TeamProspect[][] = [first.content];
      let next = 1;
      await Promise.all(Array.from({ length: Math.min(3, Math.max(0, first.totalPages! - 1)) }, async () => {
        while (current() && next < first.totalPages!) {
          const page = next++;
          const data = (await meetingApi.getTeamProspects({}, page, first.pageSize, controller.signal)).data;
          if (!current()) return;
          if (!Array.isArray(data?.content) || data.pageNumber !== page || data.totalElements !== total || data.totalPages !== first.totalPages) throw new Error('Team list changed while loading. Please retry.');
          pages[page] = data.content;
        }
      }));
      if (!current()) return;
      const records = pages.flat();
      const unique = new Set(records.map(teamProspectKey));
      if (records.length !== total || unique.has(null) || unique.size !== total) throw new Error('The complete team list could not be loaded. Please retry.');
      publish({ scope, prospects: records, loading: false, error: null });
    } catch (error) {
      if (!current()) return;
      controller.abort();
      publish({ ...snapshot, loading: false, error: error instanceof Error ? error.message : 'Team prospects could not load.' });
    } finally {
      if (request?.controller === controller) request = null;
    }
  })();
  request = { scope, controller, promise };
  return promise;
}
