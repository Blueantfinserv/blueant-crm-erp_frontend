import { useEffect, useMemo, useState } from 'react';
import { clientMeetingApi } from '../../api/clientMeeting';
import { clientHistoryService } from '../../services/ClientHistoryService';
import type { ClientMeetingVerificationResponse } from '../../types/crm';
import { BusinessGeneratedCache as MeetingRecordsCache } from './businessGeneratedCache';
import { businessDateKey } from './businessGenerated';
import { getOtherMeetings } from './otherMeetings';
import type { DashboardListItem } from '../../modules/salesManager/dashboard/types/dashboard';

const cache = new MeetingRecordsCache();
const cacheFetchedAt = new Map<string, number>();
const refreshIntervalMs = 60_000;
const clearCache = () => {
  cache.clear();
  cacheFetchedAt.clear();
};
clientHistoryService.subscribeAccountChange(clearCache);
clientHistoryService.subscribeClientChange(clearCache);

export function useOtherMeetings(enabled: boolean, employeeCode = '', fullName = '') {
  let account: number | null = null;
  let accountError: string | null = null;
  try { account = clientHistoryService.captureScope(); }
  catch (error) { accountError = error instanceof Error ? error.message : 'Account context is unavailable.'; }
  const scope = `${account}:${employeeCode}:${fullName.trim().toLowerCase()}`;
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState(() => ({ scope, records: cache.peek(scope) ?? [], ready: cache.peek(scope) !== undefined, error: null as string | null }));
  useEffect(() => {
    if (!enabled) return;
    const unsubscribe = clientHistoryService.subscribeClientChange(() => setRevision(value => value + 1));
    const refresh = setInterval(() => setRevision(value => value + 1), refreshIntervalMs);
    return () => { unsubscribe(); clearInterval(refresh); };
  }, [enabled]);
  useEffect(() => {
    if (!enabled) return;
    if (account === null) {
      setState({ scope, records: [], ready: false, error: accountError ?? 'Account context is unavailable.' });
      return;
    }
    if (!employeeCode.trim() || !fullName.trim()) {
      setState({ scope, records: [], ready: false, error: 'Logged-in employee information is unavailable.' });
      return;
    }
    let disposed = false;
    const today = businessDateKey(new Date());
    const previous = cache.peek(scope);
    if (cache.fresh(scope, today) && Date.now() - (cacheFetchedAt.get(scope) ?? 0) < refreshIntervalMs) {
      setState({ scope, records: previous!, ready: true, error: null });
      return;
    }
    if (cache.fresh(scope, today)) cache.invalidate(scope);
    setState({ scope, records: previous ?? [], ready: previous !== undefined, error: null });
    void cache.load(scope, today, async signal => {
      const records: ClientMeetingVerificationResponse[] = [];
      let pages = 1;
      // Only ordinary authorized responses are read. A restricted endpoint stays an error.
      // One page at a time keeps these secondary counts from crowding the main dashboard.
      for (let page = 0; page < pages; page++) {
        const response = await clientMeetingApi.searchVerifications({}, page, 100, signal);
        if (!Array.isArray(response.content)) throw new Error('Other meeting data is incomplete.');
        records.push(...response.content);
        pages = Math.max(1, response.totalPages ?? Math.ceil((response.totalElements ?? response.content.length) / 100));
      }
      return getOtherMeetings(records, employeeCode, fullName);
    }).then(records => {
      cacheFetchedAt.set(scope, Date.now());
      if (!disposed) setState({ scope, records, ready: true, error: null });
    })
      .catch(error => { if (!disposed) setState(current => ({ ...current, error: `Other meetings: ${error instanceof Error ? error.message : 'Could not load data.'}` })); });
    return () => { disposed = true; };
  }, [enabled, account, accountError, employeeCode, fullName, scope, revision]);
  const items = useMemo<DashboardListItem[]>(() => state.scope === scope ? state.records.map(record => {
    const date = record.newMeetingDate ?? record.meetingDate;
    return { id: record.meetingCode!, primaryText: record.clientName ?? record.clientCode ?? 'Unnamed client',
      secondaryText: `${record.assignedEmployeeName ?? record.assignedEmployeeCode ?? 'RM/SC'} · ${record.meetingCode}`,
      remarks: record.verificationRemarks ?? record.remarks, mobileNumber: record.clientMobileNumber ?? record.mobileNumber,
      dateLabel: date ? new Date(`${date.slice(0, 10)}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Date unavailable',
      dateValue: date, period: 'thisMonth' };
  }) : [], [state.records, state.scope, scope]);
  return { items, count: state.scope === scope && state.ready ? state.records.length : null,
    ready: state.scope === scope && state.ready, error: state.scope === scope ? state.error : null };
}
