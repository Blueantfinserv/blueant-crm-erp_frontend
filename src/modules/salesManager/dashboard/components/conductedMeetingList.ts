import type { DashboardListItem } from '../types/dashboard';
import type { ClientMeetingResponse, ClientWorkFollowResponse } from '../../../../types/crm';
import type { LeadResponse } from '../../../../types/lead';
import type { MeetingResponse } from '../../../../types/meeting';
import { meetingTitleOrder } from '../../tasks/taskMappers';

/** Match the API's calendar date without converting it through UTC. */
export function matchesConductedMeetingDateRange(value: string | undefined, from: string, to: string): boolean {
  const date = value?.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  return Boolean(date && /^\d{4}-\d{2}-\d{2}$/.test(from)
    && /^\d{4}-\d{2}-\d{2}$/.test(to) && from <= to && date >= from && date <= to);
}

export type ConductedMeetingRecord = {
  verifiedAt?: string;
  meetingVerificationDate?: string;
  verifiedByPc?: boolean;
  createdAt?: string;
  updatedAt?: string;
  lastModifiedDate?: string;
  workflowUpdatedAt?: string;
  verification?: { verificationStatus?: string; verifiedAt?: string; verifiedBy?: string } | null;
  assignedEmployeeId?: number;
  id?: number;
  meetingCode?: string;
  meetingNumber?: number;
  meetingStatus?: string;
  verificationStatus?: string;
  verifiedBy?: string;
  meetingConducted?: string;
  meetingDate?: string;
  employeeCode?: string;
  assignedEmployeeCode?: string;
  aloneWith?: string;
  personName?: string;
  position?: string;
  clientCode?: string;
  clientId?: number;
  leadCode?: string;
  leadId?: number;
  clientName?: string;
  mobileNumber?: string;
  remarks?: string;
  meetingRemarks?: string;
  discussion?: string;
  meetingTitle?: string;
  meetingType?: string;
  meetingMode?: string;
};

export type ClientMeetingHistoryEntry = {
  client: ClientWorkFollowResponse;
  history: ClientMeetingResponse[];
};

export const upsertClientMeetingHistory = (
  entries: readonly ClientMeetingHistoryEntry[],
  client: ClientWorkFollowResponse,
  history: ClientMeetingResponse[],
) => {
  const existing = entries.findIndex(entry => entry.client.clientCode === client.clientCode);
  return existing < 0
    ? [...entries, { client, history }]
    : entries.map((entry, index) => index === existing ? { client, history } : entry);
};

const isPresent = (value: unknown) => value !== undefined && value !== null && value !== '';

export const isConductedMeeting = (meeting: ConductedMeetingRecord) => {
  const conducted = meeting.meetingConducted?.trim().toUpperCase().replace(/[\s-]+/g, '_');
  const status = meeting.meetingStatus?.trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (conducted === 'NOT_CONDUCTED' || status === 'NOT_CONDUCTED') return false;
  return conducted === 'CONDUCTED' || status === 'COMPLETED';
};

export const getConductedMeetingPeriod = (value: string | undefined, now = new Date()): DashboardListItem['period'] | null => {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const [, year, month, day] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (date.getTime() === today.getTime()) return 'today';
  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  if (date >= weekStart && date <= today) return 'thisWeek';
  const lastMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const lastMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0);
  if (date >= lastMonthStart && date <= lastMonthEnd) return 'lastMonth';
  return null;
};

export const filterConductedMeetingsForEmployee = (
  meetings: readonly ConductedMeetingRecord[],
  employeeCode?: string,
) => employeeCode
  ? meetings.filter(meeting => (meeting.employeeCode ?? meeting.assignedEmployeeCode) === employeeCode)
  : [...meetings];

const identity = (meeting: ConductedMeetingRecord, index: number) => {
  if (meeting.meetingCode?.trim()) return `meeting:${meeting.meetingCode.trim()}`;
  if (meeting.id !== undefined) return `id:${meeting.id}`;
  const person = meeting.clientCode?.trim() || meeting.leadCode?.trim()
    || (meeting.leadId !== undefined ? `lead:${meeting.leadId}` : '')
    || meeting.mobileNumber?.replace(/\D/g, '')
    || meeting.clientName?.trim().toLowerCase();
  return person ? `${person}:${meeting.meetingDate ?? ''}:${meeting.meetingNumber ?? ''}` : `row:${index}`;
};

export const mergeConductedMeetings = (...groups: readonly ConductedMeetingRecord[][]) => {
  const records = new Map<string, ConductedMeetingRecord>();
  let index = 0;
  groups.flat().forEach((meeting) => {
    const key = identity(meeting, index++);
    const merged: ConductedMeetingRecord = { ...(records.get(key) ?? {}) };
    Object.entries(meeting).forEach(([field, value]) => {
      if (isPresent(value)) Object.assign(merged, { [field]: value });
    });
    records.set(key, merged);
  });
  return [...records.values()].filter(isConductedMeeting);
};

export const countUniqueConductedClients = (meetings: readonly ConductedMeetingRecord[], from: string, to: string) => {
  const codesById = new Map<number, string>();
  for (const meeting of meetings) {
    if (meeting.clientId != null && meeting.clientCode?.trim()) codesById.set(meeting.clientId, meeting.clientCode.trim());
  }
  const clients = new Set<string>();
  for (const meeting of meetings) {
    if (!matchesConductedMeetingDateRange(meeting.meetingDate, from, to)) continue;
    const code = meeting.clientCode?.trim() || (meeting.clientId != null ? codesById.get(meeting.clientId) : undefined);
    const identity = code ? `code:${code}` : meeting.clientId != null ? `id:${meeting.clientId}` : undefined;
    if (identity) clients.add(identity);
  }
  return clients.size;
};

const leadIdentity = (meeting: ConductedMeetingRecord) => (
  meeting.leadId !== undefined ? `lead:${meeting.leadId}`
    : meeting.leadCode?.trim() ? `lead-code:${meeting.leadCode.trim()}`
      : meeting.clientCode?.trim() ? `client:${meeting.clientCode.trim()}`
        : meeting.mobileNumber?.replace(/\D/g, '') ? `phone:${meeting.mobileNumber.replace(/\D/g, '')}`
          : null
);

export const getLeadsByCompletedMeetingCounts = (
  verifiedMeetings: readonly ConductedMeetingRecord[],
  maxMeetingCount = 10,
) => {
  const meetingsByLead = new Map<string, ConductedMeetingRecord[]>();
  const verified = verifiedMeetings.filter((meeting) => (
    meeting.verificationStatus === 'VERIFIED' || Boolean(meeting.verifiedBy)
  ));
  mergeConductedMeetings(verified).forEach((meeting) => {
    const key = leadIdentity(meeting);
    if (!key) return;
    const meetings = meetingsByLead.get(key) ?? [];
    meetings.push(meeting);
    meetingsByLead.set(key, meetings);
  });

  const counts = Array.from({ length: Math.max(0, Math.floor(maxMeetingCount)) }, () => [] as ConductedMeetingRecord[]);
  for (const meetings of meetingsByLead.values()) {
    const latest = meetings.reduce((current, meeting) => (
      String(meeting.meetingDate ?? '') > String(current.meetingDate ?? '') ? meeting : current
    ));
    for (let index = 0; index < Math.min(counts.length, meetings.length); index++) {
      counts[index].push(latest);
    }
  }
  return counts;
};

export const getLeadsByCompletedMeetingCount = (
  verifiedMeetings: readonly ConductedMeetingRecord[],
  completedMeetingCount: number,
) => {
  const threshold = Math.ceil(completedMeetingCount);
  if (!Number.isFinite(threshold) || threshold < 1) return [];
  return getLeadsByCompletedMeetingCounts(verifiedMeetings, threshold)[threshold - 1] ?? [];
};

export const getCompletedMeetingCounts = (
  verifiedMeetings: readonly ConductedMeetingRecord[],
  maxMeetingCount = 10,
) => getLeadsByCompletedMeetingCounts(verifiedMeetings, maxMeetingCount).map(meetings => meetings.length);

export const getLeadsByExactCompletedMeetingCounts = (meetings: readonly ConductedMeetingRecord[], maxMeetingCount = 10) => {
  const cumulative = getLeadsByCompletedMeetingCounts(meetings, maxMeetingCount + 1);
  return cumulative.slice(0, maxMeetingCount).map((rows, index) => {
    const next = new Set(cumulative[index + 1].map(leadIdentity));
    return rows.filter(row => !next.has(leadIdentity(row)));
  });
};

export const getClientsByConductedMeetingCount = (records: readonly ConductedMeetingRecord[], count: number) => {
  const groups = new Map<string, ConductedMeetingRecord[]>();
  mergeConductedMeetings([...records]).forEach(meeting => {
    const key = meeting.clientCode?.trim() || leadIdentity(meeting);
    if (!key) return;
    const group = groups.get(key) ?? [];
    group.push(meeting);
    groups.set(key, group);
  });
  return [...groups.values()].filter(group => count > 0 && group.length >= count).map(group =>
    group.reduce((latest, meeting) => String(meeting.meetingDate ?? '') > String(latest.meetingDate ?? '') ? meeting : latest));
};

export const getLeadsByNextScheduledMeetingNumber = (
  actionableMeetings: readonly MeetingResponse[],
  leads: readonly LeadResponse[],
  completedMeetingCount: number,
) => {
  const seenLeads = new Set<string>();
  return actionableMeetings.filter((meeting) => {
    if (meetingTitleOrder(meeting.meetingTitle ?? '') !== completedMeetingCount + 1) return false;
    const matchingLead = leads.find((lead) => (
      (meeting.leadId !== undefined && lead.leadId === meeting.leadId)
      || (Boolean(meeting.leadCode) && lead.leadCode === meeting.leadCode)
    ));
    const leadId = matchingLead?.leadId ?? meeting.leadId;
    const leadCode = matchingLead?.leadCode?.trim() || meeting.leadCode?.trim();
    const mobileNumber = matchingLead?.mobileNumber?.replace(/\D/g, '')
      || meeting.mobileNumber?.replace(/\D/g, '');
    const identity = leadId !== undefined ? `lead:${leadId}`
      : leadCode ? `lead-code:${leadCode}`
        : mobileNumber ? `phone:${mobileNumber}` : null;
    if (!identity || seenLeads.has(identity)) return false;
    seenLeads.add(identity);
    return true;
  });
};

export const getCompletedMeetingCountsFromScheduledMeetings = (
  actionableMeetings: readonly MeetingResponse[],
  leads: readonly LeadResponse[],
  maxMeetingCount = 10,
) => Array.from({ length: maxMeetingCount }, (_, index) => (
  getLeadsByNextScheduledMeetingNumber(actionableMeetings, leads, index + 1).length
));

export const toConductedMeetingListItem = (
  meeting: ConductedMeetingRecord,
  period: DashboardListItem['period'],
  dateLabel: string,
  fallbackClientName?: string,
): DashboardListItem => ({
  id: meeting.meetingCode ?? String(meeting.id ?? identity(meeting, 0)),
  primaryText: meeting.clientName ?? fallbackClientName ?? 'Unnamed client',
  secondaryText: [meeting.meetingTitle ?? meeting.meetingType, meeting.meetingMode].filter(Boolean).join(' · ') || 'Meeting',
  dateLabel,
  period,
  dateValue: meeting.meetingDate,
  remarks: meeting.remarks ?? meeting.meetingRemarks ?? meeting.discussion ?? 'No remarks available.',
});
