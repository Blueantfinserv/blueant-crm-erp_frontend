import { useMemo } from 'react';
import { useClientDashboardData } from './useClientDashboardData';
import { countUniqueConductedClients, filterConductedMeetingsForEmployee, mergeConductedMeetings, matchesConductedMeetingDateRange, type ConductedMeetingRecord } from '../../modules/salesManager/dashboard/components/conductedMeetingList';
import type { DashboardListPeriod } from '../../modules/salesManager/dashboard/types/dashboard';
import { getClientsByConductedMeetingCount } from '../../modules/salesManager/dashboard/components/conductedMeetingList';
import { getClientMeetingStatus } from './clientMeetingStatus';
import { buildClientContactCycles } from './clientContactCycles';

export function useClientConductedMetrics(enabled: boolean, employeeCode?: string, userId?: string | number) {
  const source = useClientDashboardData(enabled, employeeCode);
  const records = source.meetings;
  const clients = (source.performanceClients ?? source.clients);
  const ready = source.meetingsReady;
  const error = source.meetingError;
  const contactCycles = useMemo(() => buildClientContactCycles(clients, records, employeeCode, ready && (source.performanceClientsReady ?? source.clientsReady) && !error && !(source.performanceClientError ?? source.clientError)), [clients, records, employeeCode, ready, (source.performanceClientsReady ?? source.clientsReady), error, (source.performanceClientError ?? source.clientError)]);
  const metrics = useMemo(() => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const week = new Date(today); week.setDate(today.getDate() - (today.getDay() + 6) % 7);
    const key = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const meetings = filterConductedMeetingsForEmployee(mergeConductedMeetings(records), employeeCode);
    return [
      { label: 'Today', period: 'today', from: today, to: today },
      { label: 'This Week', period: 'thisWeek', from: week, to: today },
      { label: 'This Month', period: 'thisMonth', from: new Date(today.getFullYear(), today.getMonth(), 1), to: today },
    ].map(range => ({ label: range.label, period: range.period as DashboardListPeriod, target: '00',
      value: ready ? meetings.filter(meeting => matchesConductedMeetingDateRange(meeting.meetingDate, key(range.from), key(range.to))).length : '—' }));
  }, [records, employeeCode, ready, error]);
  const meetingCounts = useMemo(() => {
    const scoped = filterConductedMeetingsForEmployee(records, employeeCode);
    return Array.from({ length: 10 }, (_, index) => ready
      ? getClientsByConductedMeetingCount(scoped, index + 1).length : null);
  }, [records, employeeCode, ready, error]);
  const status = useMemo(() => ready && (source.performanceClientsReady ?? source.clientsReady)
    ? getClientMeetingStatus(clients, records, employeeCode)
    : { total: null, twice: null, once: null, notMet: null }, [clients, records, employeeCode, ready, error, (source.performanceClientsReady ?? source.clientsReady), (source.performanceClientError ?? source.clientError)]);
  const meetingTrend = useMemo(() => {
    const now = new Date();
    const meetings = filterConductedMeetingsForEmployee(mergeConductedMeetings(records), employeeCode);
    const points = [1, 0].map(offset => {
      const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      return { month, label: `${date.toLocaleString('en-US', { month: 'short' })} '${String(date.getFullYear()).slice(-2)}`,
        count: ready ? countUniqueConductedClients(meetings, `${month}-01`, month === today.slice(0, 7)
          ? today : `${month}-${new Date(now.getFullYear(), now.getMonth() - offset + 1, 0).getDate()}`) : null };
    });
    return { points, growth: null };
  }, [records, employeeCode, ready, error]);
  const totalMeetingCount = useMemo(() => ready
    ? filterConductedMeetingsForEmployee(mergeConductedMeetings(records), employeeCode).length
    : null, [records, employeeCode, ready]);
  return { metrics, error, contactCycles, cycleError: (source.performanceClientError ?? source.clientError) ?? error, statusError: (source.performanceClientError ?? source.clientError) ?? error, meetingCounts, totalMeetingCount, status, meetingTrend };
}
