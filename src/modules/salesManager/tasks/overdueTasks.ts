import type { LeadResponse } from '../../../types/lead';
import type { MeetingResponse } from '../../../types/meeting';

const calendarDate = (value?: string) => value?.match(/^\d{4}-\d{2}-\d{2}/)?.[0];

// This is the raw source of the task card's Last Updated label, not its next follow-up.
export const taskLastUpdatedDate = (lead?: LeadResponse, lastMeetingDate?: string) => (
  lastMeetingDate ?? lead?.assignmentDate ?? lead?.assignedDate ?? lead?.assignedAt
);

export function previousVerifiedMeetingDate(meeting: MeetingResponse, history: readonly MeetingResponse[], now = new Date()): string | undefined {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return history.filter(candidate => (
    candidate.meetingCode !== meeting.meetingCode
    && Boolean(calendarDate(candidate.meetingDate))
    && calendarDate(candidate.meetingDate)! <= today
    && (
      (meeting.leadId !== undefined && candidate.leadId === meeting.leadId)
      || (Boolean(meeting.leadCode) && candidate.leadCode === meeting.leadCode)
      || Boolean(meeting.mobileNumber && candidate.mobileNumber
        && meeting.mobileNumber.replace(/\D/g, '') === candidate.mobileNumber.replace(/\D/g, ''))
    )
    && (candidate.verificationStatus === 'VERIFIED' || Boolean(candidate.verifiedBy))
    && (meeting.meetingNumber === undefined || candidate.meetingNumber === undefined || candidate.meetingNumber < meeting.meetingNumber)
  )).sort((a, b) => String(b.meetingDate ?? '').localeCompare(String(a.meetingDate ?? '')))[0]?.meetingDate;
}

export function isOverdueTaskDate(lastUpdatedAt: string | undefined, now = new Date()): boolean {
  const date = calendarDate(lastUpdatedAt);
  if (!date) return false;
  const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  cutoff.setDate(cutoff.getDate() - 15);
  const cutoffDate = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(cutoff.getDate()).padStart(2, '0')}`;
  return date < cutoffDate;
}

