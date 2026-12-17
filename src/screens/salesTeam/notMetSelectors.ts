import type { TeamProspect } from '../../api/meeting';
import type { ConductedMeetingRecord } from '../../modules/salesManager/dashboard/components/conductedMeetingList';
import { isConductedMeeting } from '../../modules/salesManager/dashboard/components/conductedMeetingList';
import { isHiddenCompletedLead, isRemovedLead } from '../../modules/salesManager/tasks/taskMeetingSelectors';
import { previousTeamWeek, teamProspectKey } from './taskSelectors';

export function buildNotMetProspects(prospects: readonly TeamProspect[], meetings: readonly ConductedMeetingRecord[], day: string) {
  const end = previousTeamWeek(day).end;
  const start = (weeks: number) => {
    const date = new Date(`${end}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() - weeks * 7 + 1);
    return date.toISOString().slice(0, 10);
  };
  const from2 = start(2), from4 = start(4);
  const met2 = new Set<string>(), met4 = new Set<string>();
  for (const meeting of meetings) {
    const date = meeting.meetingDate?.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
    if (!date || date < from4 || date > end || !isConductedMeeting(meeting)) continue;
    const aliases = [meeting.leadId != null ? `id:${meeting.leadId}` : '', meeting.leadCode?.trim() ? `code:${meeting.leadCode.trim()}` : ''].filter(Boolean);
    for (const alias of aliases) {
      met4.add(alias);
      if (date >= from2) met2.add(alias);
    }
  }
  const result = { notMet2: [] as TeamProspect[], notMet4: [] as TeamProspect[] };
  const seen = new Set<string>();
  for (const prospect of prospects) {
    const key = teamProspectKey(prospect);
    if (!key || seen.has(key) || isHiddenCompletedLead(prospect.leadStatus) || isRemovedLead(prospect.leadStatus)) continue;
    seen.add(key);
    const aliases = [prospect.leadId != null ? `id:${prospect.leadId}` : '', prospect.leadCode?.trim() ? `code:${prospect.leadCode.trim()}` : ''].filter(Boolean);
    if (!aliases.some(alias => met2.has(alias))) result.notMet2.push(prospect);
    if (!aliases.some(alias => met4.has(alias))) result.notMet4.push(prospect);
  }
  return result;
}
