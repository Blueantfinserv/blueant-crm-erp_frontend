import { teamCalendarDate } from './taskSelectors';

export type TeamMeetingPeriod = 'today' | 'thisWeek' | 'last4Weeks';
export const teamMeetingPeriods: { id: TeamMeetingPeriod; label: string }[] = [
  { id: 'today', label: 'Today' }, { id: 'thisWeek', label: 'This Week' }, { id: 'last4Weeks', label: 'Last 4 Weeks' },
];
export function teamMeetingRange(period: TeamMeetingPeriod, day = teamCalendarDate()) {
  const start = new Date(`${day}T00:00:00Z`);
  if (period === 'thisWeek') start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7);
  if (period === 'last4Weeks') start.setUTCDate(start.getUTCDate() - 27);
  return { fromDate: start.toISOString().slice(0, 10), toDate: day };
}
