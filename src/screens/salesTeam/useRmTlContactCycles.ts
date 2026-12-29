import { useCallback, useEffect, useState } from 'react';
import { meetingApi, type RmTlDashboardSummaryFilter, type SalesHierarchyMember } from '../../api/meeting';
import { SecureStorageService } from '../../services/SecureStorageService';
import type { ContactCycle } from '../dashboard/clientContactCycles';
import { contactCycleLabels } from '../dashboard/clientContactCycles';
import { rmTeamMemberFilter } from './rmTeamTotals';
import { teamCalendarDate } from './taskSelectors';

type CycleSnapshot = { identity: string; cycles: ContactCycle[]; activePeriod: number; error: string | null };
type PendingRequest = { controller: AbortController; promise: Promise<ContactCycle> };
const cache = new Map<string, ContactCycle>();
const requests = new Map<string, PendingRequest>();

SecureStorageService.subscribeSessionChanges(() => {
  cache.clear();
  requests.forEach(request => request.controller.abort());
  requests.clear();
});

const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const emptyCycle = (index: number): ContactCycle => ({
  label: contactCycleLabels[index],
  total: null,
  unique: null,
  notMet: null,
  physicalUnique: null,
  phoneUnique: null,
});
const requiredCount = (value: number | undefined, label: string) => {
  if (!Number.isSafeInteger(value) || value! < 0) throw new Error(`${label} is unavailable in the dashboard response.`);
  return value!;
};
const hasPeriodCounts = (cycle: ContactCycle) =>
  cycle.unique !== null && cycle.notMet !== null && cycle.physicalUnique != null && cycle.phoneUnique != null;
const periodCountsUnavailable = 'Contact coverage counts are unavailable for the selected date range.';

function makeSnapshot(identity: string, activePeriod: number): CycleSnapshot {
  return {
    identity,
    activePeriod,
    error: null,
    cycles: contactCycleLabels.map((label, index) => ({
      ...(cache.get(`${identity}:${index}`) ?? emptyCycle(index)),
      label,
    })),
  };
}

function loadCycle(identity: string, periodIndex: number, filter: RmTlDashboardSummaryFilter, year: number, fromDate: string, toDate: string, currentPeriod: boolean) {
  const key = `${identity}:${periodIndex}`;
  const cached = cache.get(key);
  if (cached) return Promise.resolve(cached);
  const pending = requests.get(key);
  if (pending) return pending.promise;

  const controller = new AbortController();
  const request = (meetingModes?: string[]) => meetingApi.getRmTlDashboardSummary({
    ...filter,
    fromDate,
    toDate,
    ...(meetingModes ? { meetingModes } : {}),
  }, controller.signal);
  const promise = Promise.all([request(), request(['PHYSICAL']), request(['PHONE'])]).then(([all, physical, phone]) => {
    if (controller.signal.aborted) throw new Error('Client contact coverage request cancelled.');
    const metrics = all.data?.combinedTeamClientMetrics;
    const recency = metrics?.contactRecency;
    const physicalRecency = physical.data?.combinedTeamClientMetrics?.contactRecency;
    const phoneRecency = phone.data?.combinedTeamClientMetrics?.contactRecency;
    const trend = metrics?.clientMeetingMonthlyTrend;
    if (!Array.isArray(trend)) throw new Error('Client meeting trend is missing from the dashboard response.');
    const firstMonth = `${year}-${String(periodIndex * 2 + 1).padStart(2, '0')}`;
    const lastMonth = `${year}-${String(periodIndex * 2 + 2).padStart(2, '0')}`;
    const isRequestedRange = (value: typeof recency) => {
      if (!value?.fromDate && !value?.toDate) return currentPeriod;
      return !!value?.fromDate && !!value.toDate
        && value.fromDate >= fromDate && value.fromDate <= toDate
        && value.toDate >= fromDate && value.toDate <= toDate
        && value.fromDate <= value.toDate;
    };
    const total = trend.reduce((sum, point) => {
      if (!point.month || point.month < firstMonth || point.month > lastMonth) return sum;
      return sum + requiredCount(point.count, 'Total client meetings');
    }, 0);
    const cycle: ContactCycle = {
      label: contactCycleLabels[periodIndex],
      total,
      unique: isRequestedRange(recency) ? requiredCount(recency?.clientsMet, 'Unique clients met') : null,
      notMet: isRequestedRange(recency) ? requiredCount(recency?.clientsNotMet, 'Clients not met') : null,
      physicalUnique: isRequestedRange(physicalRecency) ? requiredCount(physicalRecency?.clientsMet, 'Unique physical meetings') : null,
      phoneUnique: isRequestedRange(phoneRecency) ? requiredCount(phoneRecency?.clientsMet, 'Unique phone calls') : null,
    };
    cache.set(key, cycle);
    return cycle;
  });
  requests.set(key, { controller, promise });
  const clearRequest = () => {
    if (requests.get(key)?.promise === promise) requests.delete(key);
  };
  void promise.then(clearRequest, clearRequest);
  return promise;
}

export function useRmTlContactCycles(
  userId: string | number,
  members: readonly SalesHierarchyMember[],
  selectedId: number | undefined,
  enabled: boolean,
  rosterLoading: boolean,
  rosterError: string | null,
) {
  const today = teamCalendarDate();
  const [yearText, monthText] = today.split('-');
  const year = Number(yearText);
  const currentPeriod = Math.floor((Number(monthText) - 1) / 2);
  const rosterKey = members.map(member => `${member.employeeId}:${member.employeeCode}:${member.roleCode}`).join('|');
  const identity = `${SecureStorageService.getSessionScope()}:${userId}:${rosterKey}:${selectedId ?? 'all'}:${today}`;
  const [state, setState] = useState<CycleSnapshot>(() => makeSnapshot(identity, currentPeriod));

  const loadPeriod = useCallback((periodIndex: number, force = false) => {
    if (!enabled || rosterLoading || rosterError || !Number.isInteger(periodIndex) || periodIndex < 0 || periodIndex >= contactCycleLabels.length) return;
    const rangeYear = Number(today.slice(0, 4));
    const from = new Date(rangeYear, periodIndex * 2, 1);
    const end = new Date(rangeYear, periodIndex * 2 + 2, 0);
    const fromDate = dateKey(from);
    const toDate = dateKey(end) > today ? today : dateKey(end);
    if (fromDate > today) return;
    const key = `${identity}:${periodIndex}`;
    const cached = force ? undefined : cache.get(key);
    setState(current => {
      const base = current.identity === identity ? current : makeSnapshot(identity, periodIndex);
      return { ...base, activePeriod: periodIndex, error: null };
    });
    if (cached) {
      setState(current => current.identity === identity
        ? {
            ...current,
            cycles: current.cycles.map((cycle, index) => index === periodIndex ? cached : cycle),
            error: hasPeriodCounts(cached) ? null : periodCountsUnavailable,
          }
        : current);
      return;
    }
    if (force) cache.delete(key);
    let filter: RmTlDashboardSummaryFilter;
    try {
      filter = rmTeamMemberFilter(members, selectedId);
    } catch (error) {
      setState(current => current.identity === identity
        ? { ...current, error: error instanceof Error ? error.message : 'Team contact coverage is unavailable.' }
        : current);
      return;
    }
    const currentPeriod = periodIndex === Math.floor((Number(today.slice(5, 7)) - 1) / 2);
    void loadCycle(identity, periodIndex, filter, rangeYear, fromDate, toDate, currentPeriod).then(cycle => {
      setState(current => current.identity === identity
        ? {
            ...current,
            cycles: current.cycles.map((item, index) => index === periodIndex ? cycle : item),
            error: hasPeriodCounts(cycle) ? null : periodCountsUnavailable,
          }
        : current);
    }).catch(error => {
      setState(current => current.identity === identity && current.activePeriod === periodIndex
        ? { ...current, error: error instanceof Error ? error.message : 'Client contact coverage could not load.' }
        : current);
    });
  }, [enabled, identity, members, rosterError, rosterLoading, selectedId, today, year]);

  useEffect(() => {
    if (rosterError) {
      setState(current => current.identity === identity ? { ...current, error: rosterError } : current);
      return;
    }
    if (!rosterLoading) loadPeriod(currentPeriod);
  }, [currentPeriod, identity, loadPeriod, rosterError, rosterLoading]);

  const current = state.identity === identity ? state : makeSnapshot(identity, currentPeriod);
  return {
    cycles: current.cycles,
    error: current.error,
    loadPeriod,
    retry: () => loadPeriod(current.activePeriod, true),
  };
}
