import type { MeetingSummary } from '../../../types/meeting';

export function meetingVerificationDisplay(meeting: MeetingSummary) {
  // Meeting completion and PC approval are separate backend fields. The detail
  // response carries the current PC decision inside `verification`.
  const status = meeting.verification?.verificationStatus ?? meeting.verificationStatus;
  const reason = meeting.verification?.rejectionReason ?? meeting.rejectionReason;
  const labels = { REJECTED: 'Not Verified', VERIFIED: 'Verified', PENDING: 'Pending Verification', CLARIFICATION: 'Clarification Required' };
  return { status, label: status ? labels[status] : undefined, reason: status === 'REJECTED' ? reason?.trim() : undefined };
}

export function meetingConductedDisplay(meeting: MeetingSummary) {
  const explicit = meeting.meetingConducted?.trim().toUpperCase();
  if (explicit === 'CONDUCTED') return { conducted: true, label: 'Conducted' };
  if (explicit === 'NOT_CONDUCTED') return { conducted: false, label: 'Not Conducted' };

  const status = String(meeting.meetingStatus ?? '').trim().toUpperCase();
  if (status === 'COMPLETED') return { conducted: true, label: 'Conducted' };
  return { conducted: false, label: 'Not Conducted' };
}

export function isVerifiedAndConductedMeeting(meeting: MeetingSummary) {
  return meetingVerificationDisplay(meeting).status === 'VERIFIED'
    && meetingConductedDisplay(meeting).conducted;
}

export function getVerifiedConductedMeetingCount(meetings: readonly MeetingSummary[]) {
  return meetings.filter(isVerifiedAndConductedMeeting).length;
}

export function meetingStageLabelForCount(count: number) {
  if (!Number.isInteger(count) || count < 0) return undefined;
  if (count === 0) return 'Intro Meeting';
  const suffix = count % 100 >= 11 && count % 100 <= 13
    ? 'th'
    : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[count % 10] ?? 'th';
  return `${count}${suffix} Meeting`;
}
