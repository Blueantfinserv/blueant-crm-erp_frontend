import type { TeamConversion } from '../../api/meeting';
import type { ConductedMeetingRecord } from '../../modules/salesManager/dashboard/components/conductedMeetingList';
import { buildWeeklyTrend, type TrendSeries } from '../../modules/salesManager/dashboard/meetingTrends';
import type { TeamMeetingPeriod } from './meetingPeriods';
import { teamMeetingRange, teamMeetingIsVerified, teamMeetingVerificationStatus } from './meetingPeriods';

export type TeamWeeklyTrends = {
  clients: TrendSeries;
  meetings: TrendSeries;
};
export type TeamMeetingPeriodCounts = Record<TeamMeetingPeriod, { value: number | null; error: boolean }>;

const leadKey = (lead: TeamConversion) => lead.leadId != null
  ? `id:${lead.leadId}`
  : lead.leadCode ? `code:${lead.leadCode}`
    : lead.uniqueLeadId ? `unique:${lead.uniqueLeadId}` : undefined;

const isClientConversion = (status?: string) => [
  'CONVERTED',
  'CONVERTED_CLIENT',
  'CONVERTED_AS_CLIENT',
  'ALREADY_CLIENT',
].includes(status?.trim().toUpperCase().replace(/[\s-]+/g, '_') ?? '');

export function buildTeamWeeklyTrends(
  meetings: readonly ConductedMeetingRecord[] | null,
  clients: readonly TeamConversion[] | null,
  now = new Date(),
): TeamWeeklyTrends {
  const uniqueConversions = new Map<string, TeamConversion>();
  for (const client of clients ?? []) {
    if (!isClientConversion(client.leadStatus)) continue;
    const key = leadKey(client);
    if (key) uniqueConversions.set(key, client);
  }
  return {
    clients: buildWeeklyTrend(
      [...uniqueConversions.values()].map(client => client.clientCreatedDate),
      clients !== null,
      now,
    ),
    meetings: buildWeeklyTrend(
      (meetings ?? []).map(meeting => meeting.meetingDate),
      meetings !== null,
      now,
    ),
  };
}

export function buildTeamMeetingPeriodCounts(
  meetings: readonly ConductedMeetingRecord[] | null,
  meetingTrend: TrendSeries,
  day: string,
  error = false,
): TeamMeetingPeriodCounts {
  const countVerified = (period: TeamMeetingPeriod) => {
    if (meetings === null) return null;
    const range = teamMeetingRange(period, day);
    return meetings.filter(meeting => {
      const date = meeting.meetingDate?.slice(0, 10);
      return teamMeetingIsVerified(meeting) && date && date >= range.fromDate && date <= range.toDate;
    }).length;
  };
  const weeklyCount = countVerified('thisWeek');
  const lastFourWeeksCount = countVerified('last4Weeks');
  const todayCount = meetings === null ? null : meetings.filter(meeting => meeting.meetingDate?.slice(0, 10) === day && ['PENDING', 'VERIFIED'].includes(teamMeetingVerificationStatus(meeting))).length;
  const yesterdayCount = countVerified('yesterday');
  return {
    yesterday: { value: yesterdayCount, error: yesterdayCount === null && error },
    today: { value: todayCount, error: todayCount === null && error },
    thisWeek: { value: weeklyCount, error: weeklyCount === null && error },
    last4Weeks: { value: lastFourWeeksCount, error: lastFourWeeksCount === null && error },
  };
}
