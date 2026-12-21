import { useMemo } from 'react';
import { DashboardListScreen } from '../../modules/salesManager/dashboard/components/DashboardListScreen';
import { toConductedMeetingListItem } from '../../modules/salesManager/dashboard/components/conductedMeetingList';
import { mapClientBaseToSalesTask, mapLeadToSalesTask } from '../../modules/salesManager/tasks/taskMappers';
import type { ClientWorkFollowResponse } from '../../types/crm';
import type { SalesTask } from '../../modules/salesManager/tasks/types/tasks';
import type { DashboardListCard, DashboardListSelection } from '../../modules/salesManager/dashboard/types/dashboard';
import { getClientContactCycleDetails } from './clientContactCycles';
import { useClientDashboardData } from './useClientDashboardData';

function detailsTaskFor(client: ClientWorkFollowResponse, index: number) {
  const code = client.clientCode ?? '';
  if (code.startsWith('lead:') || code.startsWith('lead-code:')) return mapLeadToSalesTask({
    leadId: code.startsWith('lead:') ? Number(code.slice(5)) : undefined,
    leadCode: code.startsWith('lead-code:') ? code.slice(10) : undefined,
    clientName: client.clientName, mobileNumber: client.mobileNumber,
    assignedEmployeeCode: client.assignedSalesPersonCode,
  }, index);
  return mapClientBaseToSalesTask(client, index);
}

export function ClientContactCycleListScreen({ selection, employeeCode, onBack, onOpenDetails }: {
  selection: NonNullable<DashboardListSelection['contactCycle']>;
  employeeCode?: string;
  onBack: () => void;
  onOpenDetails?: (task: SalesTask) => void;
}) {
  const source = useClientDashboardData(true, employeeCode);
  const ready = (source.performanceClientsReady ?? source.clientsReady) && source.meetingsReady;
  const error = (source.performanceClientError ?? source.clientError) ?? source.meetingError;
  const group = useMemo(() => getClientContactCycleDetails((source.performanceClients ?? source.clients), source.meetings, employeeCode, selection.periodIndex, new Date(), selection.year),
    [(source.performanceClients ?? source.clients), source.meetings, employeeCode, selection.periodIndex, selection.year]);
  const items = useMemo(() => {
    if (!ready) return [];
    if (selection.metric === 'total') return group.meetings.map((meeting, index) => {
      const item = toConductedMeetingListItem(meeting, 'lastMonth', meeting.meetingDate?.slice(0, 10) ?? 'Date unavailable');
      const client = (source.performanceClients ?? source.clients).find(client => (meeting.clientCode && client.clientCode === meeting.clientCode)
        || (meeting.clientId != null && client.clientId === meeting.clientId));
      return { ...item, id: `${item.id}:${index}`, secondaryText: [meeting.clientCode, meeting.meetingTitle].filter(Boolean).join(' | '),
        detailsTask: client ? detailsTaskFor(client, index) : undefined };
    });
    const clients = selection.metric === 'unique' ? group.metClients : group.notMetClients;
    const latestDates = new Map<string, string>();
    group.meetings.forEach(meeting => {
      const date = meeting.meetingDate?.slice(0, 10);
      const key = meeting.clientCode?.trim() || `id:${meeting.clientId}`;
      if (date && date > (latestDates.get(key) ?? '')) latestDates.set(key, date);
    });
    const formatter = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    return clients.map((client, index) => {
      const date = latestDates.get(client.clientCode?.trim() || `id:${client.clientId}`);
      return {
      id: client.clientCode || `id:${client.clientId}`,
      primaryText: client.clientName || client.clientCode || 'Unnamed client',
      secondaryText: [client.clientCode, client.location].filter(Boolean).join(' | '),
      mobileNumber: client.mobileNumber || client.alternateMobileNumber,
      dateLabel: selection.metric === 'unique'
        ? date ? formatter.format(new Date(`${date}T12:00:00`)) : 'Date unavailable'
        : 'Not met in this period',
      dateValue: selection.metric === 'unique' ? date : undefined,
      period: 'lastMonth' as const,
      detailsTask: detailsTaskFor(client, index),
    };
    });
  }, [ready, group, selection.metric, (source.performanceClients ?? source.clients)]);
  const title = selection.metric === 'total' ? 'Total Meeting' : selection.metric === 'unique' ? 'Unique Meeting' : 'Not Met';
  const card: DashboardListCard = {
    id: 'client-contact-cycle-list', title: `${title} | ${group.label} ${selection.year}`,
    icon: 'account-multiple-outline', accentColor: selection.metric === 'notMet' ? '#EF3340' : '#008CB8',
    cardBackgroundColor: '#F7F9FC', metricLabel: selection.metric === 'total' ? 'Meetings' : 'Clients', items,
  };
  return <DashboardListScreen list={card} onBack={onBack} onOpenDetails={onOpenDetails}
    externalState={{ loading: !ready && !error, error }} />;
}
