import type { LeadResponse } from '../../../types/lead';
import type { MeetingResponse } from '../../../types/meeting';
import { isConductedMeeting } from './components/conductedMeetingList';
import { getClientConversionDate } from './components/clientConversionDate';
import { isHiddenCompletedLead, isRemovedLead } from '../tasks/taskMeetingSelectors';

type AnalyticsMeeting = MeetingResponse & { assignedEmployeeCode?: string };

export type TrendPoint = { month: string; label: string; count: number | null; startDate?: string; endDate?: string };
export type TrendSeries = { points: TrendPoint[]; growth: number | null };
export type MonthlyPoint = TrendPoint;
export type MonthlyTrend = TrendSeries;
export type MeetingTrends = {
  status: { total: number | null; twice: number | null; once: number | null; notMet: number | null; visitedNotMet?: number | null };
  clients: MonthlyTrend;
  meetings: MonthlyTrend;
};
export type MeetingStatusCategory = 'twice' | 'once' | 'notMet' | 'visitedNotMet';
type MeetingStatusInput = {
  leads: readonly LeadResponse[];
  meetings: readonly AnalyticsMeeting[];
  employeeCode?: string; userId?: string | number;
  leadsReady?: boolean; meetingsReady?: boolean;
};
type MeetingTrendsInput = MeetingStatusInput & {
  clients: readonly LeadResponse[];
  conversionHistory: readonly MeetingResponse[];
  clientsReady?: boolean;
};
type MeetingStatusData = {
  ready: boolean;
  leads: LeadResponse[];
  validMeetings: AnalyticsMeeting[];
  groups: Record<MeetingStatusCategory, LeadResponse[]>;
};
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const trendMonths = (now: Date) => Array.from({ length: 8 }, (_, index) => {
  const date = new Date(now.getFullYear(), now.getMonth() - 8 + index, 1);
  return { month: dateKey(date).slice(0, 7), label: `${date.toLocaleString('en-US', { month: 'short' })} '${String(date.getFullYear()).slice(-2)}` };
});
const calendarDate = (value?: string) => {
  const match = value?.trim().match(/^(\d{4})[-:](\d{2})[-:]\s*(\d{2})/);
  if (!match) return undefined;
  const [, yearValue, monthValue, dayValue] = match;
  const year = Number(yearValue), month = Number(monthValue), day = Number(dayValue);
  const date = new Date(year, month - 1, day);
  const key = dateKey(date);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? key
    : undefined;
};
const leadKey = (lead: LeadResponse) => lead.leadId != null ? `id:${lead.leadId}` : lead.leadCode ? `code:${lead.leadCode}` : lead.uniqueLeadId ? `unique:${lead.uniqueLeadId}` : undefined;
export const periodGrowth = (current: number, previous: number): number | null => previous === 0
  ? current === 0 ? 0 : null : (current - previous) / previous * 100;

export function getMonthlyTrendRange(now = new Date()) {
  return {
    fromDate: dateKey(new Date(now.getFullYear(), now.getMonth() - 8, 1)),
    toDate: dateKey(new Date(now.getFullYear(), now.getMonth(), 0)),
  };
}

export function buildMonthlyTrend(dates: readonly (string | undefined)[], ready: boolean, now = new Date()): MonthlyTrend {
  const months = trendMonths(now);
  const totals = months.map(month => dates.filter(date => calendarDate(date)?.startsWith(month.month)).length);
  return {
    points: months.slice(4).map((month, index) => ({ ...month, count: ready ? totals[index + 4] : null })),
    growth: ready
      ? periodGrowth(totals.slice(4).reduce((a, b) => a + b, 0), totals.slice(0, 4).reduce((a, b) => a + b, 0))
      : null,
  };
}

export function getWeeklyTrendRange(now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7) - 357);
  return { fromDate: dateKey(start), toDate: dateKey(now) };
}

const ordinal = (value: number) => {
  const suffix = value % 100 >= 11 && value % 100 <= 13
    ? 'th'
    : value % 10 === 1 ? 'st' : value % 10 === 2 ? 'nd' : value % 10 === 3 ? 'rd' : 'th';
  return `${value}${suffix}`;
};

const weekLabel = (start: Date) => {
  const representative = new Date(start);
  representative.setDate(representative.getDate() + 3);
  const weekOfMonth = Math.ceil(representative.getDate() / 7);
  return `${representative.toLocaleString('en-US', { month: 'short' })} ${ordinal(weekOfMonth)} week`;
};

export function formatWeeklyTrendLabel(startDate: string): string {
  const key = calendarDate(startDate);
  if (!key) return startDate;
  const [year, month, day] = key.split('-').map(Number);
  return weekLabel(new Date(year, month - 1, day, 12));
}

export function buildWeeklyTrend(dates: readonly (string | undefined)[], ready: boolean, now = new Date()): TrendSeries {
  const today = dateKey(now);
  const currentWeekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  currentWeekStart.setDate(currentWeekStart.getDate() - ((currentWeekStart.getDay() + 6) % 7));
  const weeks = Array.from({ length: 52 }, (_, index) => {
    const start = new Date(currentWeekStart);
    start.setDate(start.getDate() - (51 - index) * 7);
    return {
      start: dateKey(start),
      end: dateKey(new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6)),
      label: weekLabel(start),
    };
  });
  const normalizedDates = dates.map(calendarDate);
  const totals = weeks.map(week => normalizedDates.filter(date => (
    date !== undefined && date >= week.start && date <= week.end && date <= today
  )).length);
  return {
    points: weeks.map((week, index) => ({
      month: week.start,
      label: week.label,
      count: ready ? totals[index] : null,
    })),
    growth: ready
      ? periodGrowth(totals.slice(26).reduce((a, b) => a + b, 0), totals.slice(0, 26).reduce((a, b) => a + b, 0))
      : null,
  };
}

const getScope = (input: MeetingStatusInput) => {
  const code = input.employeeCode?.trim();
  const userId = input.userId == null || !/^\d+$/.test(String(input.userId)) ? undefined : Number(input.userId);
  return { code, userId };
};
const uniqueOwnedLeads = (records: readonly LeadResponse[], code?: string, userId?: number) => {
  const map = new Map<string, LeadResponse>();
  records
    .filter(lead => Boolean((code && lead.assignedEmployeeCode === code)
      || (userId !== undefined && lead.assignedUserId === userId)))
    .forEach(lead => { const key = leadKey(lead); if (key) map.set(key, lead); });
  return [...map.values()];
};

function getMeetingStatusData(input: MeetingStatusInput, now: Date): MeetingStatusData {
  const { code, userId } = getScope(input);
  const leads = uniqueOwnedLeads(input.leads, code, userId)
    .filter(lead => !isHiddenCompletedLead(lead.leadStatus) && !isRemovedLead(lead.leadStatus));
  const byId = new Map(leads.filter(lead => lead.leadId != null).map(lead => [lead.leadId, lead]));
  const byCode = new Map(leads.filter(lead => lead.leadCode).map(lead => [lead.leadCode, lead]));
  const today = dateKey(now), start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  start.setDate(start.getDate() - 29);
  const firstDate = dateKey(start);
  const uniqueMeetings = new Map<string, AnalyticsMeeting>();
  for (const meeting of input.meetings) {
    const key = meeting.meetingCode?.trim() || (meeting.id != null ? `id:${meeting.id}` : undefined);
    if (!key || !code || (meeting.employeeCode ?? meeting.assignedEmployeeCode) !== code) continue;
    uniqueMeetings.set(key, meeting);
  }
  const validMeetings = [...uniqueMeetings.values()].filter(meeting => {
    const status = meeting.meetingStatus?.toUpperCase();
    const verified = meeting.verificationStatus ? meeting.verificationStatus === 'VERIFIED' : Boolean(meeting.verifiedBy);
    const date = calendarDate(meeting.meetingDate);
    return verified && !['CANCELLED', 'NO_SHOW', 'RESCHEDULED', 'SCHEDULED', 'NOT_CONDUCTED'].includes(status ?? '')
      && isConductedMeeting(meeting) && Boolean(date) && date! <= today;
  });
  const counts = new Map(leads.map(lead => [leadKey(lead)!, 0]));
  for (const meeting of validMeetings) {
    const date = calendarDate(meeting.meetingDate)!;
    if (date < firstDate) continue;
    const idMatch = meeting.leadId != null ? byId.get(meeting.leadId) : undefined;
    const codeMatch = meeting.leadCode ? byCode.get(meeting.leadCode) : undefined;
    if (idMatch && codeMatch && leadKey(idMatch) !== leadKey(codeMatch)) continue;
    const lead = idMatch ?? codeMatch;
    if (lead) counts.set(leadKey(lead)!, counts.get(leadKey(lead)!)! + 1);
  }
  const visitedNotMet = new Set<string>();
  for (const meeting of uniqueMeetings.values()) {
    const date = calendarDate(meeting.meetingDate);
    const verified = meeting.verificationStatus ? meeting.verificationStatus === 'VERIFIED' : Boolean(meeting.verifiedBy);
    const status = meeting.meetingStatus?.trim().toUpperCase();
    const notConducted = meeting.meetingConducted?.trim().toUpperCase() === 'NOT_CONDUCTED' || status === 'NOT_CONDUCTED';
    if (!verified || !notConducted || !date || date < firstDate || date > today
      || ['CANCELLED', 'NO_SHOW', 'RESCHEDULED', 'SCHEDULED'].includes(status ?? '')) continue;
    const idMatch = meeting.leadId != null ? byId.get(meeting.leadId) : undefined;
    const codeMatch = meeting.leadCode ? byCode.get(meeting.leadCode) : undefined;
    if (idMatch && codeMatch && leadKey(idMatch) !== leadKey(codeMatch)) continue;
    const lead = idMatch ?? codeMatch;
    if (lead) visitedNotMet.add(leadKey(lead)!);
  }
  const groups: MeetingStatusData['groups'] = { twice: [], once: [], notMet: [], visitedNotMet: [] };
  leads.forEach(lead => {
    const count = counts.get(leadKey(lead)!);
    if (count === 0) (visitedNotMet.has(leadKey(lead)!) ? groups.visitedNotMet : groups.notMet).push(lead);
    else if (count === 1) groups.once.push(lead);
    else if (count !== undefined && count >= 2) groups.twice.push(lead);
  });
  return {
    ready: Boolean(code) && input.leadsReady !== false && input.meetingsReady !== false,
    leads,
    validMeetings,
    groups,
  };
}

export function buildMeetingStatusLeadGroups(input: MeetingStatusInput, now = new Date()): Record<MeetingStatusCategory, LeadResponse[]> | null {
  const data = getMeetingStatusData(input, now);
  return data.ready ? data.groups : null;
}

export function buildMeetingTrends(input: MeetingTrendsInput, now = new Date()): MeetingTrends {
  const { code, userId } = getScope(input);
  const { ready, leads, validMeetings, groups } = getMeetingStatusData(input, now);
  const clients = uniqueOwnedLeads(input.clients, code, userId).filter(lead => ['CONVERTED', 'CONVERTED_CLIENT', 'ALREADY_CLIENT'].includes(lead.leadStatus ?? ''));
  // Reuse the existing conversion-date contract; never substitute assignment dates.
  const clientDates = clients.map(lead => getClientConversionDate(lead, input.conversionHistory));
  return {
    status: { total: ready ? leads.length : null,
      twice: ready ? groups.twice.length : null,
      once: ready ? groups.once.length : null,
      visitedNotMet: ready ? groups.visitedNotMet.length : null,
      notMet: ready ? groups.notMet.length : null },
    clients: buildMonthlyTrend(clientDates, Boolean(code) && input.clientsReady !== false, now),
    meetings: buildMonthlyTrend(validMeetings.map(meeting => meeting.meetingDate), Boolean(code) && input.meetingsReady !== false, now),
  };
}
