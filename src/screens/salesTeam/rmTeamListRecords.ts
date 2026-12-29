import type { RmTlClientDrilldownItemResponse } from '../../api/rmTlDashboardTypes';
import { mapClientBaseToSalesTask } from '../../modules/salesManager/tasks/taskMappers';
import { formatDate, formatTimestamp } from '../../modules/salesManager/tasks/taskDateUtils';
import { getTaskSchedule } from '../../modules/salesManager/tasks/taskMeetingSelectors';
import type { SalesTask } from '../../modules/salesManager/tasks/types/tasks';

export type RmTeamListRecord = { task: SalesTask; assignedTo: string };

export function mapRmTeamClient(client: RmTlClientDrilldownItemResponse, index: number): RmTeamListRecord {
  if (!client.clientCode && client.clientId == null) throw new Error('Client identity is missing from the directory response.');
  return {
    task: {
      ...mapClientBaseToSalesTask(client, index), clientId: client.clientId,
      clientMeetingCount: undefined,
      taskLabel: client.clientStatus ? `CLIENT · ${client.clientStatus}` : 'CLIENT',
      remarks: 'Remarks unavailable',
      lastUpdated: formatTimestamp(client.lastConductedMeetingDate ?? client.assignmentDate),
      lastUpdatedAt: client.lastConductedMeetingDate ?? client.assignmentDate,
      nextPlanDate: client.nextFollowupDate,
      nextFollowUpDate: formatDate(client.nextFollowupDate),
      schedule: getTaskSchedule(client.nextFollowupDate),
    },
    assignedTo: [client.currentRmName, client.currentScName].filter(Boolean).join(' / '),
  };
}
