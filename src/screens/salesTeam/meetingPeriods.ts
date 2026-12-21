import { teamCalendarDate } from './taskSelectors';

export type TeamMeetingPeriod = 'yesterday' | 'today' | 'thisWeek' | 'last4Weeks';
export const teamMeetingPeriods: { id: TeamMeetingPeriod; label: string }[] = [
  { id: 'yesterday', label: 'Yesterday' }, { id: 'today', label: 'Today' }, { id: 'thisWeek', label: 'This Week' }, { id: 'last4Weeks', label: 'Last 4 Weeks' },
];
export function teamMeetingRange(period: TeamMeetingPeriod, day = teamCalendarDate()) {
  const start = new Date(`${day}T00:00:00Z`);
  if (period === 'yesterday') { start.setUTCDate(start.getUTCDate() - 1); return { fromDate: start.toISOString().slice(0, 10), toDate: start.toISOString().slice(0, 10) }; }
  if (period === 'thisWeek') start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7);
  if (period === 'last4Weeks') start.setUTCDate(start.getUTCDate() - 27);
  return { fromDate: start.toISOString().slice(0, 10), toDate: day };
}

export const teamMeetingVerificationStatuses = (period: TeamMeetingPeriod) => period === 'today' ? ['PENDING', 'VERIFIED'] : ['VERIFIED'];
type VerificationRecord = { verificationStatus?: string; verifiedBy?: string; verification?: { verificationStatus?: string; verifiedBy?: string } | null };
export function teamMeetingVerificationStatus(meeting: VerificationRecord) {
  const status = meeting.verificationStatus ?? meeting.verification?.verificationStatus;
  return status ?? (meeting.verifiedBy || meeting.verification?.verifiedBy ? 'VERIFIED' : 'PENDING');
}
export const teamMeetingIsVerified = (meeting: VerificationRecord) => teamMeetingVerificationStatus(meeting) === 'VERIFIED';
