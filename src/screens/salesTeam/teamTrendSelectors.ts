import type { TeamConversion } from '../../api/meeting';
import type { ConductedMeetingRecord } from '../../modules/salesManager/dashboard/components/conductedMeetingList';
import { buildWeeklyTrend, type TrendSeries } from '../../modules/salesManager/dashboard/meetingTrends';

export type TeamWeeklyTrends = {
  clients: TrendSeries;
  meetings: TrendSeries;
};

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
