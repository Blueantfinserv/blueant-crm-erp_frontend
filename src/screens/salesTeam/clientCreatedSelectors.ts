import type { TeamConversion } from '../../api/meeting';
import type { LeadResponse } from '../../types/lead';
import type { MeetingSummary } from '../../types/meeting';
import { teamMeetingRange, type TeamMeetingPeriod } from './meetingPeriods';
import { teamProspectKey } from './taskSelectors';

export const teamClientStatuses = ['CONVERTED', 'ALREADY_CLIENT'] as const;
export function buildTeamCreatedClients(leads: readonly LeadResponse[], meetings: readonly MeetingSummary[]): TeamConversion[] {
  const result: TeamConversion[] = [], seen = new Set<string>();
  const latestByLeadId = new Map<number, MeetingSummary>();
  const latestByLeadCode = new Map<string, MeetingSummary>();
  const latestByLeadCodeWithoutId = new Map<string, MeetingSummary>();
  const setLatest = <K extends number | string>(map: Map<K, MeetingSummary>, key: K, meeting: MeetingSummary) => {
    const previous = map.get(key);
    if (!previous || String(meeting.meetingDate) > String(previous.meetingDate)) map.set(key, meeting);
  };
  for (const meeting of meetings) {
    if (meeting.meetingStatus !== 'COMPLETED' || meeting.meetingConducted !== 'CONDUCTED'
      || !/^\d{4}-\d{2}-\d{2}/.test(meeting.meetingDate ?? '')) continue;
    if (meeting.leadId !== undefined) setLatest(latestByLeadId, meeting.leadId, meeting);
    if (meeting.leadCode) {
      setLatest(latestByLeadCode, meeting.leadCode, meeting);
      if (meeting.leadId === undefined) setLatest(latestByLeadCodeWithoutId, meeting.leadCode, meeting);
    }
  }
  for (const lead of leads) {
    if (!teamClientStatuses.some(status => status === lead.leadStatus)) continue;
    const key = teamProspectKey(lead);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const byId = lead.leadId !== undefined ? latestByLeadId.get(lead.leadId) : undefined;
    const byCode = lead.leadCode
      ? (lead.leadId !== undefined ? latestByLeadCodeWithoutId : latestByLeadCode).get(lead.leadCode)
      : undefined;
    const latest = byId && byCode
      ? String(byId.meetingDate) > String(byCode.meetingDate) ? byId : byCode
      : byId ?? byCode;
    if (!latest) continue;
    // Explicitly user-approved legacy approximation. This is a meeting date, NOT an
    // immutable conversion event; never populate convertedAt with an inferred value.
    const date = latest.meetingDate!.slice(0, 10);
    result.push({
      ...lead, assignedSalesPersonId: lead.assignedUserId,
      clientCreatedDate: date, clientCreatedDateSource: 'LATEST_CONDUCTED_MEETING',
      lastUpdatedDate: date, lastMeetingDate: date,
      lastRemarks: lead.remarks || latest.meetingRemarks,
    });
  }
  return result;
}

export function filterTeamCreatedClients(records: readonly TeamConversion[], period: TeamMeetingPeriod, day: string, sm = '', keyword = '', customRange?: { fromDate: string; toDate: string }) {
  const range = customRange ?? teamMeetingRange(period, day), query = keyword.trim().toLowerCase();
  return records.filter(record => {
    const date = (record.convertedAt ?? record.clientCreatedDate)?.slice(0, 10);
    return Boolean(date && date >= range.fromDate && date <= range.toDate)
      && (!sm || String(record.assignedSalesPersonId) === sm)
      && (!query || [record.clientName, record.mobileNumber, record.leadCode, record.uniqueLeadId].some(value => value?.toLowerCase().includes(query)));
  });
}
