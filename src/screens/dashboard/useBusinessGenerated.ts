import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { BusinessGeneratedCache } from './businessGeneratedCache';
import { clientMeetingApi } from '../../api/clientMeeting';
import { clientHistoryService } from '../../services/ClientHistoryService';
import type { ClientMeetingVerificationResponse } from '../../types/crm';
import { BUSINESS_START_DATE, businessDateKey, businessEntries, businessPeriodDates, summarizeBusiness, summarizeNetBusiness, type BusinessPeriod } from './businessGenerated';

const cache = new BusinessGeneratedCache();
clientHistoryService.subscribeAccountChange(cache.clear);
clientHistoryService.subscribeClientChange(cache.clear);
export function useBusinessGenerated(enabled: boolean, employeeCode?: string, userId?: string | number) {
  const scope = `since-2026-11-28:${userId ?? ''}:${employeeCode ?? ''}`;
  const [state, setState] = useState<{ scope: string; records: ClientMeetingVerificationResponse[]; loading: boolean; error: string | null; ready: boolean }>(() => ({ scope, records: cache.peek(scope) ?? [], loading: false, error: null, ready: cache.peek(scope) !== undefined }));
  const [revision, setRevision] = useState(0);
  const [today, setToday] = useState(() => businessDateKey(new Date()));
  const refresh = useCallback(() => { cache.invalidate(scope); setRevision(value => value + 1); }, [scope]);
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
    const previous = cache.peek(scope);
    if (cache.fresh(scope, today)) {
      setState({ scope, records: previous!, loading: false, error: null, ready: true });
      return;
    }
    setState(current => ({ scope, records: previous ?? (current.scope === scope ? current.records : []), loading: true, error: null,
      ready: previous !== undefined || (current.scope === scope && current.ready) }));
    void cache.load(scope, today, async signal => {
      const records: ClientMeetingVerificationResponse[] = [];
      const fromDate = BUSINESS_START_DATE;
      let pages = 1;
      for (let page = 0; page < pages; page++) {
        const response = await clientMeetingApi.searchVerifications({ employeeCode,
          verificationStatus: 'VERIFIED', businessGenerated: 'YES', fromDate, toDate: today,
        }, page, 100, signal);
        if (!Array.isArray(response.content)) throw new Error('Business data is incomplete. Please retry.');
        records.push(...response.content);
        pages = Math.max(1, response.totalPages ?? Math.ceil((response.totalElements ?? response.content.length) / 100));
      }
      return records;
    }).then(records => { if (!disposed) setState({ scope, records, loading: false, error: null, ready: true }); })
      .catch(error => { if (!disposed) setState(current => ({ ...current, loading: false, error: error instanceof Error ? error.message : 'Business data could not be loaded.' })); });
    return () => { disposed = true; };
  }, [enabled, employeeCode, scope, revision, today]);
  const data = useMemo(() => {
    const all = state.scope === scope && employeeCode ? businessEntries(state.records, employeeCode, today) : [];
    const periods: BusinessPeriod[] = ['WTD', 'YTD'];
    const summaries = periods.map(period => {
      const dates = new Set(businessPeriodDates(period));
      const entries = all.filter(entry => dates.has(entry.date));
      return {
        period,
        label: period === 'WTD' ? 'Week till date' : 'Year till date',
        ...summarizeNetBusiness(entries),
        entries,
      };
    });
    const now = new Date();
    const months = [1, 0].map(offset => {
      const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const month = businessDateKey(date).slice(0, 7);
      return { month, label: `${date.toLocaleString('en-US', { month: 'short' })} '${String(date.getFullYear()).slice(-2)}`,
        summary: summarizeBusiness(all.filter(entry => entry.date.startsWith(month))) };
    });
    return { periods: summaries, months, entries: all };
  }, [state.records, state.scope, scope, employeeCode, today]);
  return { ...data, refresh, loading: state.scope !== scope || state.loading,
    ready: state.scope === scope && state.ready, error: state.scope === scope ? state.error : null };
}
export type BusinessGeneratedModel = ReturnType<typeof useBusinessGenerated>;
