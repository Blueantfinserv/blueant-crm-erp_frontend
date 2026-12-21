import { useMemo } from 'react';
import { DashboardListScreen } from '../../modules/salesManager/dashboard/components/DashboardListScreen';
import { filterConductedMeetingsForEmployee, getClientsByConductedMeetingCount, mergeConductedMeetings, toConductedMeetingListItem } from '../../modules/salesManager/dashboard/components/conductedMeetingList';
import type { DashboardListCard, DashboardListPeriod } from '../../modules/salesManager/dashboard/types/dashboard';
import { useClientDashboardData } from './useClientDashboardData';
import { mapClientBaseToSalesTask, mapLeadToSalesTask } from '../../modules/salesManager/tasks/taskMappers';
import type { SalesTask } from '../../modules/salesManager/tasks/types/tasks';
import { getConductedMeetingTime } from './conductedMeetingTime';

export function ClientConductedMeetingListScreen({ list, employeeCode, initialPeriod, meetingNumber, onBack, onOpenDetails }: {
  list: DashboardListCard;
  employeeCode?: string;
  initialPeriod?: DashboardListPeriod;
  meetingNumber?: number;
  onBack: () => void;
  onOpenDetails?: (task: SalesTask) => void;
}) {
  // Reuse the dashboard's employee-scoped, paginated verification list. Opening
  // this screen must not fan out into individual client/meeting history reads.
  const source = useClientDashboardData(true, employeeCode);
  const items = useMemo(() => {
    const records = filterConductedMeetingsForEmployee(mergeConductedMeetings(source.meetings), employeeCode);
    const frequency = list.id === 'meeting-number-list';
    const matching = frequency ? getClientsByConductedMeetingCount(records, meetingNumber ?? 0) : records;
    const formatter = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    return matching.flatMap(meeting => {
      const date = meeting.meetingDate?.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
      if (!frequency && !date) return [];
      const item = toConductedMeetingListItem(meeting, 'thisMonth', frequency
        ? `At least ${meetingNumber} meetings conducted`
        : `${formatter.format(new Date(`${date}T12:00:00`))} · ${getConductedMeetingTime(meeting) ?? '--:--'}`);
      return [{ ...item, mobileNumber: meeting.mobileNumber,
        detailsTask: meeting.leadId != null || meeting.leadCode ? mapLeadToSalesTask({
          leadId: meeting.leadId, leadCode: meeting.leadCode, clientName: meeting.clientName,
          mobileNumber: meeting.mobileNumber, assignedEmployeeCode: employeeCode,
        }, 0) : meeting.clientCode ? mapClientBaseToSalesTask(source.clients.find(client => client.clientCode === meeting.clientCode) ?? { clientCode: meeting.clientCode, clientName: meeting.clientName, mobileNumber: meeting.mobileNumber }, 0) : undefined,
        ...(frequency ? { id: meeting.clientCode ?? item.id, secondaryText: `At least ${meetingNumber} meetings conducted` } : {}),
      }];
    });
  }, [source.meetings, source.clients, employeeCode, list.id, meetingNumber]);
  return <DashboardListScreen list={{ ...list, items }} includeClientMeetings initialPeriod={initialPeriod}
    meetingNumber={meetingNumber} onBack={onBack} onOpenDetails={onOpenDetails}
    externalState={{ loading: !source.meetingsReady && !source.meetingError, error: source.meetingError }} />;
}
