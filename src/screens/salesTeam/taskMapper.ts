import type { TeamConversion, TeamPendingTask } from '../../api/meeting';
import { mapLeadToSalesTask } from '../../modules/salesManager/tasks/taskMappers';
import { formatDate, formatTimestamp } from '../../modules/salesManager/tasks/taskDateUtils';
import { getTaskSchedule } from '../../modules/salesManager/tasks/taskMeetingSelectors';
import type { SalesTask } from '../../modules/salesManager/tasks/types/tasks';

export function mapTeamProspectToSalesTask(item: TeamPendingTask, index: number): SalesTask {
  const base = mapLeadToSalesTask({
    ...item,
    assignmentDate: item.assignmentDate ?? undefined,
    assignedAt: item.assignedAt ?? undefined,
    nextPlanDate: item.nextFollowupDate ?? undefined,
    remarks: item.lastRemarks ?? undefined,
  }, index);
  const meetingCode = item.meetingCode ?? item.activeMeetingCode ?? undefined;
  const meetingTitle = item.meetingTitle ?? item.activeMeetingTitle ?? undefined;
  const meetingNumber = item.meetingNumber ?? item.activeMeetingNumber ?? undefined;
  const meetingStatus = item.meetingStatus ?? item.activeMeetingStatus ?? undefined;
  return {
    ...base,
    ...(meetingCode ? { id: meetingCode, taskKind: 'MEETING', meetingCode, meetingTitle, meetingNumber, meetingStatus,
      taskLabel: meetingTitle || 'MEETING' } : {}),
    // Display the supplied update date; task bucket calculation has its own SM reference date.
    lastUpdated: formatTimestamp(item.lastUpdatedDate ?? item.lastMeetingDate ?? item.assignmentDate ?? item.assignedAt),
    lastUpdatedAt: item.lastUpdatedDate ?? item.lastMeetingDate ?? item.assignmentDate ?? item.assignedAt ?? undefined,
    nextFollowUpDate: formatDate(item.nextFollowupDate ?? undefined),
    schedule: getTaskSchedule(item.dueDate ?? item.nextFollowupDate ?? item.assignmentDate ?? item.assignedAt ?? undefined),
  };
}

export function mapTeamConversionToSalesTask(item: TeamConversion, index: number): SalesTask {
  return {
    ...mapTeamProspectToSalesTask(item, index),
    taskKind: item.clientCode ? 'CLIENT' : 'LEAD',
    clientCode: item.clientCode,
    clientMeetingCount: item.completedMeetingsCount,
    taskLabel: 'CLIENT',
    lastUpdated: formatTimestamp(item.convertedAt ?? item.clientCreatedDate),
    lastUpdatedAt: item.convertedAt ?? item.clientCreatedDate,
  };
}
