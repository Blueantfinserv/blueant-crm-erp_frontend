import type { ConductedMeetingRecord } from '../../modules/salesManager/dashboard/components/conductedMeetingList';

function hourMinute(value?: string): string | null {
  const parts = value?.match(/^\d{4}-\d{2}-\d{2}[T ](\d{2}):(\d{2})/);
  if (!value || !parts || Number(parts[1]) > 23 || Number(parts[2]) > 59) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  // Offset-bearing timestamps represent instants; local backend timestamps are
  // already wall-clock times. Always display India time, independent of device TZ.
  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)) return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(date);
  return value.slice(11, 16);
}

export function getConductedMeetingTime(meeting: ConductedMeetingRecord): string | null {
  const status = meeting.verification?.verificationStatus ?? meeting.verificationStatus;
  const verified = status ? status === 'VERIFIED' : Boolean(meeting.verifiedByPc || meeting.verifiedBy || meeting.verification?.verifiedBy);
  const timestamps = verified
    ? [meeting.verification?.verifiedAt, meeting.verifiedAt, meeting.meetingVerificationDate]
    : [meeting.workflowUpdatedAt, meeting.updatedAt, meeting.lastModifiedDate,
      // A lead can be created when scheduled, before its workflow is submitted.
      meeting.leadId == null && !meeting.leadCode ? meeting.createdAt : undefined];
  for (const timestamp of timestamps) {
    const time = hourMinute(timestamp);
    if (time !== null) return time;
  }
  return null;
}
