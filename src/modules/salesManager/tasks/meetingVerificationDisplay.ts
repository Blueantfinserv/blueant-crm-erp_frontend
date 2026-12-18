import type { MeetingSummary } from '../../../types/meeting';

export function meetingVerificationDisplay(meeting: MeetingSummary) {
  // Meeting completion and PC approval are separate backend fields. The detail
  // response carries the current PC decision inside `verification`.
  const status = meeting.verification?.verificationStatus ?? meeting.verificationStatus;
  const reason = meeting.verification?.rejectionReason ?? meeting.rejectionReason;
  const labels = { REJECTED: 'Not Verified', VERIFIED: 'Verified', PENDING: 'Pending Verification', CLARIFICATION: 'Clarification Required' };
  return { status, label: status ? labels[status] : undefined, reason: status === 'REJECTED' ? reason?.trim() : undefined };
}
