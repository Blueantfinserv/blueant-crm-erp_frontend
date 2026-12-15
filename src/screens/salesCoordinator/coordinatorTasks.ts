import type { LeadResponse } from '../../types/lead';
import type { MeetingResponse } from '../../types/meeting';
import { EXCLUDED_TASK_LEAD_STATUSES } from './coordinatorConstants';

type Lead = LeadResponse & { assignedAt?: string };
const keys = (record: { leadId?: number; leadCode?: string }) => [
  record.leadId !== undefined ? `id:${record.leadId}` : '',
  record.leadCode ? `code:${record.leadCode}` : '',
].filter(Boolean);
const phoneKey = (phone?: string) => phone ? `phone:${phone.replace(/\D/g, '')}` : '';
const excluded = (status?: string) => EXCLUDED_TASK_LEAD_STATUSES.has(String(status ?? '').toUpperCase());

export function coordinatorTaskStatus(meeting: MeetingResponse, today: string): 'TODAY' | 'PENDING' | 'OTHER' {
  const taskDate = String(meeting.nextMeetingDate ?? meeting.meetingDate ?? '').slice(0, 10);
  if (taskDate === today) return 'TODAY';
  if (meeting.meetingTitle === 'Lead') return !taskDate || taskDate < today ? 'PENDING' : 'OTHER';
  return taskDate && taskDate < today ? 'PENDING' : 'OTHER';
}

// Build indexes once instead of scanning and sorting every meeting for each lead.
export function buildCoordinatorTasks(assignedLeads: readonly Lead[], meetings: readonly MeetingResponse[],
  pending: readonly MeetingResponse[], verified: readonly MeetingResponse[]) {
  const assigned = new Map<string, { lead: Lead; index: number }>();
  assignedLeads.forEach((lead, index) => keys(lead).forEach(key => {
    if (!assigned.has(key)) assigned.set(key, { lead, index });
  }));
  const taskMeetings = meetings.filter(meeting => {
    if (String(meeting.meetingStatus ?? '').toUpperCase() === 'COMPLETED') return false;
    const matches = keys(meeting).flatMap(key => assigned.has(key) ? [assigned.get(key)!] : []);
    const first = matches.reduce<typeof matches[number] | undefined>((a, b) => !a || b.index < a.index ? b : a, undefined);
    return !excluded(meeting.leadStatus) && !excluded(first?.lead.leadStatus);
  });
  const meetingKeys = new Set(taskMeetings.flatMap(keys));
  type Latest = { meeting: MeetingResponse; stamp: string; index: number };
  const latest = new Map<string, Latest>();
  const newer = (a: Latest | undefined, b: Latest) => !a || b.stamp.localeCompare(a.stamp) > 0
    || (b.stamp.localeCompare(a.stamp) === 0 && b.index < a.index) ? b : a;
  [...meetings, ...pending, ...verified].forEach((meeting, index) => {
    if (!meeting.nextMeetingDate) return;
    const value = { meeting, index, stamp: String(meeting.workflowUpdatedAt ?? meeting.updatedAt ?? meeting.lastModifiedDate ?? meeting.meetingDate ?? '') };
    [...keys(meeting), phoneKey(meeting.mobileNumber)].filter(Boolean).forEach(key => latest.set(key, newer(latest.get(key), value)));
  });
  const taskLeads: MeetingResponse[] = assignedLeads
    .filter(lead => !excluded(lead.leadStatus) && keys(lead).every(key => !meetingKeys.has(key)))
    .map(lead => {
      let plan: Latest | undefined;
      [...keys(lead), phoneKey(lead.mobileNumber)].filter(Boolean).forEach(key => {
        const candidate = latest.get(key);
        if (candidate) plan = newer(plan, candidate);
      });
      return { leadId: lead.leadId, leadCode: lead.leadCode, clientName: lead.clientName, mobileNumber: lead.mobileNumber,
        employeeName: lead.assignedEmployeeName, employeeCode: lead.assignedEmployeeCode, meetingTitle: 'Lead',
        meetingDate: String(plan?.meeting.nextMeetingDate ?? lead.assignedAt ?? '').slice(0, 10),
        meetingStatus: 'SCHEDULED', leadStatus: lead.leadStatus as MeetingResponse['leadStatus'] };
    });
  return [...taskLeads, ...taskMeetings];
}
