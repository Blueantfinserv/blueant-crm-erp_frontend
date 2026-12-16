import type { TeamConversion } from '../../api/meeting';
import type { ConductedMeetingRecord } from '../../modules/salesManager/dashboard/components/conductedMeetingList';
import { buildWeeklyTrend, type TrendSeries } from '../../modules/salesManager/dashboard/meetingTrends';
import type { TeamMeetingPeriod } from './meetingPeriods';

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
  const recentWeeks = meetingTrend.points.slice(-4);
  const weeklyCount = meetings === null ? null : meetingTrend.points.at(-1)?.count ?? null;
  const lastFourWeeksCount = meetings === null || recentWeeks.length < 4 || recentWeeks.some(point => point.count === null)
    ? null
    : recentWeeks.reduce((total, point) => total + (point.count ?? 0), 0);
  const todayCount = meetings === null
    ? null
    : meetings.filter(meeting => meeting.meetingDate?.slice(0, 10) === day).length;
  return {
    today: { value: todayCount, error: todayCount === null && error },
    thisWeek: { value: weeklyCount, error: weeklyCount === null && error },
    last4Weeks: { value: lastFourWeeksCount, error: lastFourWeeksCount === null && error },
  };
}
