import type { LeadResponse } from '../../../../types/lead';
import type { MeetingResponse } from '../../../../types/meeting';

// Match stable lead identity; assignment and PC verification dates are not conversion dates.
export function getClientConversionDate(lead: LeadResponse, meetings: readonly MeetingResponse[]): string | undefined {
  const conversion = meetings.filter(meeting => (
    lead.leadId !== undefined && meeting.leadId !== undefined
      ? lead.leadId === meeting.leadId
      : Boolean(lead.leadCode && lead.leadCode === meeting.leadCode)
  ) && ['CONVERTED_CLIENT', 'ALREADY_CLIENT'].includes(meeting.leadStatus ?? ''))
    .map(meeting => meeting.workflowUpdatedAt ?? meeting.meetingDate)
    .filter((value): value is string => Boolean(value))
    .sort((left, right) => right.localeCompare(left))[0];
  return conversion ?? lead.audit?.updatedAt;
}
