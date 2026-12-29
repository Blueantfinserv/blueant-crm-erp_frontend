import { useEffect, useState } from 'react';
import { meetingApi, type SalesHierarchyMember } from '../../api/meeting';
import type { RmTlClientAnalytics } from '../../api/rmTlDashboardTypes';
import { SecureStorageService } from '../../services/SecureStorageService';
import { rmTeamMemberFilter } from './rmTeamTotals';
import { teamCalendarDate } from './taskSelectors';
import { calendarYearTrend } from './annualTrend';
import { clientCreationTargets } from '../dashboard/clientCreationTargets';

const validCount = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

export function selectRmTlClientCreated(data: RmTlClientAnalytics | undefined, today: string) {
  const year = Number(today.slice(0, 4));
  const metrics = [
    { label: 'This Week', value: data?.convertedLeads?.thisWeek },
    { label: 'This Month', value: data?.convertedLeads?.thisMonth },
    { label: 'Last Month', value: data?.convertedLeads?.lastMonth },
  ];
  const monthRows = data?.clientTrendMonthly;
  const seen = new Set<string>();
  let incomplete = !Array.isArray(monthRows);
  const rows = (monthRows ?? []).flatMap(row => {
    const month = row.month;
    if (!month || !new RegExp(`^${year}-(0[1-9]|1[0-2])$`).test(month) || seen.has(month)) {
      incomplete = true;
      return [];
    }
    seen.add(month);
    const future = month > today.slice(0, 7);
    if (!future && (row.isFuture === true || !validCount(row.distinctConvertedLeads))) incomplete = true;
    return [{ month, count: future || row.isFuture === true || !validCount(row.distinctConvertedLeads) ? null : row.distinctConvertedLeads }];
  });
  if (seen.size !== 12) incomplete = true;
  return {
    metrics: metrics.map(metric => ({ label: metric.label, value: validCount(metric.value) ? metric.value : '\u2014' })),
    countError: data && metrics.some(metric => !validCount(metric.value)) ? 'Client Created period counts are incomplete in the analytics response.' : null,
    trend: calendarYearTrend(rows, year),
    trendError: data && incomplete ? 'Client Created monthly trend is incomplete in the analytics response.' : undefined,
  };
}

export function useRmTlClientCreated(userId: string | number, members: readonly SalesHierarchyMember[], selectedId: number | undefined, rosterLoading: boolean, rosterError: string | null) {
  const today = teamCalendarDate();
  const rosterKey = members.map(member => `${member.employeeId}:${member.roleCode}`).join('|');
  const identity = `${SecureStorageService.getSessionScope()}:${userId}:${rosterKey}:${selectedId ?? 'all'}:${today}`;
  const [refresh, setRefresh] = useState(0);
  const [state, setState] = useState<{ identity: string; data?: RmTlClientAnalytics; error: string | null }>({ identity, error: null });
  useEffect(() => {
    if (rosterLoading || rosterError) return;
    const controller = new AbortController();
    setState({ identity, error: null });
    void (async () => {
      try {
        const response = await meetingApi.getRmTlClientAnalytics({ ...rmTeamMemberFilter(members, selectedId), year: Number(today.slice(0, 4)), anchorDate: today }, controller.signal);
        if (controller.signal.aborted) return;
        if (!response.data || (response.data.scope?.calendarYear !== undefined && response.data.scope.calendarYear !== Number(today.slice(0, 4)))
          || (response.data.scope?.anchorDate !== undefined && response.data.scope.anchorDate !== today)) throw new Error('Client Created analytics returned a different reporting period. Please retry.');
        setState({ identity, data: response.data, error: null });
      } catch (error) {
        const status = error instanceof Error && 'code' in error ? String(error.code) : '';
        const message = error instanceof Error ? error.message : 'Client Created analytics could not be loaded. Please retry.';
        if (!controller.signal.aborted) setState({ identity, error: /^5\d\d$/.test(status)
          ? `RM-TL analytics API failed (HTTP ${status}). ${message}` : message });
      }
    })();
    return () => controller.abort();
  }, [identity, refresh, rosterLoading, rosterError]);
  const current = !rosterLoading && !rosterError && state.identity === identity ? state : undefined;
  const error = rosterError ?? current?.error ?? null;
  const memberCount = rosterLoading || rosterError ? null
    : selectedId === undefined ? members.length : members.some(member => member.employeeId === selectedId) ? 1 : null;
  const targets = clientCreationTargets(Number(today.slice(8, 10)), memberCount);
  const selected = selectRmTlClientCreated(current?.data, today);
  return { ...selected, metrics: selected.metrics.map((metric, index) => ({
    ...metric, target: [targets.thisWeek, targets.thisMonth, targets.lastMonth][index],
  })), analytics: current?.data, error, retry: () => setRefresh(value => value + 1) };
}
