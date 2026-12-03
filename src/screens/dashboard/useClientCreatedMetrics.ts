import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { leadSearchApi } from '../../api/leadSearch';
import { meetingService } from '../../services/MeetingService';
import { clientHistoryService } from '../../services/ClientHistoryService';
import type { LeadResponse } from '../../types/lead';
import { BusinessGeneratedCache } from './businessGeneratedCache';
import { businessDateKey } from './businessGenerated';
import { clientCreatedMetrics, isUserConvertedProspect } from './clientCreatedMetrics';

const cache = new BusinessGeneratedCache<LeadResponse>();
clientHistoryService.subscribeAccountChange(cache.clear);
clientHistoryService.subscribeClientChange(cache.clear);

export function useClientCreatedMetrics(enabled: boolean, employeeCode?: string, userId?: string | number) {
  const scope = `prospect-conversions:${userId ?? ''}:${employeeCode ?? ''}`;
  const [revision, setRevision] = useState(0);
  const [meetingRevision, setMeetingRevision] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const signature = () => [...meetingService.getPendingVerificationMeetings(), ...meetingService.getVerifiedMeetings(), ...meetingService.getConductedMeetingSource()]
      .filter(meeting => meeting.leadStatus === 'CONVERTED_CLIENT')
      .map(meeting => `${meeting.meetingCode}:${meeting.workflowUpdatedAt ?? meeting.meetingDate}`).sort().join('|');
    let previous = signature();
    return meetingService.subscribe(() => {
      setMeetingRevision(value => value + 1);
      const next = signature();
      if (next !== previous) { previous = next; cache.invalidate(scope); setRevision(value => value + 1); }
    });
  }, [enabled, scope]);
  const [today, setToday] = useState(() => businessDateKey(new Date()));
  const [state, setState] = useState(() => ({ scope, records: cache.peek(scope) ?? [], ready: cache.peek(scope) !== undefined, error: null as string | null }));
  useEffect(() => {
    if (!enabled) return;
    const refresh = () => { cache.invalidate(scope); setToday(businessDateKey(new Date())); setRevision(value => value + 1); };
    const unsubscribe = clientHistoryService.subscribeClientChange(refresh);
    const subscription = AppState.addEventListener('change', next => { if (next === 'active') refresh(); });
    const timer = setInterval(() => setToday(businessDateKey(new Date())), 60_000);
    return () => { unsubscribe(); subscription.remove(); clearInterval(timer); };
  }, [enabled, scope]);
  useEffect(() => {
    if (!enabled) return;
    if (!employeeCode) { setState({ scope, records: [], ready: false, error: 'Employee code is unavailable.' }); return; }
    let disposed = false;
    const previous = cache.peek(scope);
    setState({ scope, records: previous ?? [], ready: previous !== undefined, error: null });
    void cache.load(scope, today, async signal => {
      const records: LeadResponse[] = [];
      const readPage = async (page: number) => {
        if (signal.aborted) throw new Error('Client request cancelled.');
        const numericUserId = userId != null && /^\d+$/.test(String(userId)) ? Number(userId) : undefined;
        const result = await leadSearchApi.search({ filter: { leadStatus: 'CONVERTED', ...(numericUserId !== undefined ? { assignedUserId: numericUserId } : {}) }, page, size: 100 }, signal);
        const response = result.data;
        if (!response || !Array.isArray(response.content)) throw new Error('Converted prospect data is incomplete.');
        if (signal.aborted) throw new Error('Client request cancelled.');
        if (response.pageNumber !== undefined && response.pageNumber !== page) throw new Error('Client data is incomplete.');
        records.push(...response.content.filter(client => isUserConvertedProspect(client, employeeCode, userId)));
        return response.totalPages ?? 1;
      };
      const pages = await readPage(0);
      let nextPage = 1;
      await Promise.all(Array.from({ length: Math.min(3, Math.max(0, pages - 1)) }, async () => {
        while (nextPage < pages) await readPage(nextPage++);
      }));
      return records;
    }).then(records => { if (!disposed) setState({ scope, records, ready: true, error: null }); })
      .catch(error => { if (!disposed) setState(current => ({ ...current, error: error instanceof Error ? error.message : 'Created clients could not be loaded.' })); });
    return () => { disposed = true; };
  }, [enabled, scope, employeeCode, userId, revision, today]);
  const ready = state.scope === scope && state.ready;
  const data = useMemo(() => clientCreatedMetrics(state.scope === scope ? state.records : [], employeeCode, userId, new Date(), [
    ...meetingService.getPendingVerificationMeetings(), ...meetingService.getVerifiedMeetings(), ...meetingService.getConductedMeetingSource(),
  ]), [state.records, state.scope, scope, employeeCode, userId, today, meetingRevision]);
  return { metrics: data.metrics.map(metric => ({ ...metric, value: ready ? metric.value : '—' })),
    trend: { ...data.trend, points: data.trend.points.map(point => ({ ...point, count: ready ? point.count : null })) },
    error: state.scope === scope ? state.error : null };
}
