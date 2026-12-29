import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { BusinessGeneratedCache } from './businessGeneratedCache';
import { clientMeetingApi } from '../../api/clientMeeting';
import { clientHistoryService } from '../../services/ClientHistoryService';
import type { ClientMeetingVerificationResponse } from '../../types/crm';
import { BUSINESS_START_DATE, businessDateKey, businessEntries, buildBusinessGeneratedReport } from './businessGenerated';

export const businessGeneratedCache = new BusinessGeneratedCache();
clientHistoryService.subscribeAccountChange(businessGeneratedCache.clear);
clientHistoryService.subscribeClientChange(businessGeneratedCache.clear);

export const businessGeneratedScope = (userId: string | number | undefined, employeeCode: string) =>
  `since-${BUSINESS_START_DATE}:${userId ?? ''}:${employeeCode}`;

export function loadBusinessGeneratedRecords(userId: string | number | undefined, employeeCode: string, today: string) {
  const scope = businessGeneratedScope(userId, employeeCode);
  return businessGeneratedCache.load(scope, today, async signal => {
    const records: ClientMeetingVerificationResponse[] = [];
    let pages = 1;
    for (let page = 0; page < pages; page++) {
      const response = await clientMeetingApi.searchVerifications({
        employeeCode,
        verificationStatus: 'VERIFIED',
        businessGenerated: 'YES',
        fromDate: BUSINESS_START_DATE,
        toDate: today,
      }, page, 100, signal);
      if (!Array.isArray(response.content)) throw new Error('Business data is incomplete. Please retry.');
      records.push(...response.content);
      pages = Math.max(1, response.totalPages ?? Math.ceil((response.totalElements ?? response.content.length) / 100));
    }
    return records;
  });
}

export function useBusinessGenerated(enabled: boolean, employeeCode?: string, userId?: string | number) {
  const scope = businessGeneratedScope(userId, employeeCode ?? '');
  const [state, setState] = useState<{ scope: string; records: ClientMeetingVerificationResponse[]; loading: boolean; error: string | null; ready: boolean }>(() => ({ scope, records: businessGeneratedCache.peek(scope) ?? [], loading: false, error: null, ready: businessGeneratedCache.peek(scope) !== undefined }));
  const [revision, setRevision] = useState(0);
  const [today, setToday] = useState(() => businessDateKey(new Date()));
  const refresh = useCallback(() => { businessGeneratedCache.invalidate(scope); setRevision(value => value + 1); }, [scope]);
  useEffect(() => {
    if (!enabled) return;
    const update = () => { setToday(businessDateKey(new Date())); refresh(); };
    const subscription = AppState.addEventListener('change', next => { if (next === 'active') update(); });
    const timer = setInterval(() => setToday(businessDateKey(new Date())), 60_000);
    const unsubscribe = clientHistoryService.subscribeClientChange(update);
    return () => { subscription.remove(); clearInterval(timer); unsubscribe(); };
  }, [enabled, refresh]);
  useEffect(() => {
    if (!enabled) return;
    if (!employeeCode) { setState({ scope, records: [], loading: false, error: 'Employee code is unavailable.', ready: false }); return; }
    let disposed = false;
    const previous = businessGeneratedCache.peek(scope);
    if (businessGeneratedCache.fresh(scope, today)) {
      setState({ scope, records: previous!, loading: false, error: null, ready: true });
      return;
    }
    setState(current => ({ scope, records: previous ?? (current.scope === scope ? current.records : []), loading: true, error: null,
      ready: previous !== undefined || (current.scope === scope && current.ready) }));
    void loadBusinessGeneratedRecords(userId, employeeCode, today)
      .then(records => { if (!disposed) setState({ scope, records, loading: false, error: null, ready: true }); })
      .catch(error => { if (!disposed) setState(current => ({ ...current, loading: false, error: error instanceof Error ? error.message : 'Business data could not be loaded.' })); });
    return () => { disposed = true; };
  }, [enabled, employeeCode, scope, revision, today]);
  const data = useMemo(() => {
    const all = state.scope === scope && employeeCode ? businessEntries(state.records, employeeCode, today) : [];
    return buildBusinessGeneratedReport(all, today);
  }, [state.records, state.scope, scope, employeeCode, today]);
  return { ...data, refresh, loading: state.scope !== scope || state.loading,
    ready: state.scope === scope && state.ready, error: state.scope === scope ? state.error : null };
}
export type BusinessGeneratedModel = ReturnType<typeof useBusinessGenerated>;
