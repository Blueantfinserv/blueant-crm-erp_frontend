import type { LeadResponse } from '../../../types/lead';
import type { MeetingResponse } from '../../../types/meeting';
import { isConductedMeeting } from './components/conductedMeetingList';
import { getClientConversionDate } from './components/clientConversionDate';
import { isRemovedLead } from '../tasks/taskMeetingSelectors';

type AnalyticsMeeting = MeetingResponse & { assignedEmployeeCode?: string };

export type MonthlyPoint = { month: string; label: string; count: number | null };
export type MonthlyTrend = { points: MonthlyPoint[]; growth: number | null };
export type MeetingTrends = {
  status: { total: number | null; twice: number | null; once: number | null; notMet: number | null };
  clients: MonthlyTrend;
  meetings: MonthlyTrend;
};
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const calendarDate = (value?: string) => {
  const key = value?.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  if (!key) return undefined;
  const [year, month, day] = key.split('-').map(Number), date = new Date(year, month - 1, day);
  return dateKey(date) === key ? key : undefined;
};
const leadKey = (lead: LeadResponse) => lead.leadId != null ? `id:${lead.leadId}` : lead.leadCode ? `code:${lead.leadCode}` : lead.uniqueLeadId ? `unique:${lead.uniqueLeadId}` : undefined;
export const periodGrowth = (current: number, previous: number): number | null => previous === 0
  ? current === 0 ? 0 : null : (current - previous) / previous * 100;

export function buildMeetingTrends(input: {
  leads: readonly LeadResponse[]; clients: readonly LeadResponse[];
  meetings: readonly AnalyticsMeeting[]; conversionHistory: readonly MeetingResponse[];
  employeeCode?: string; userId?: string | number;
  leadsReady?: boolean; meetingsReady?: boolean; clientsReady?: boolean;
}, now = new Date()): MeetingTrends {
  const code = input.employeeCode?.trim();
  const userId = input.userId == null || !/^\d+$/.test(String(input.userId)) ? undefined : Number(input.userId);
  const ownsLead = (lead: LeadResponse) => Boolean((code && lead.assignedEmployeeCode === code)
    || (userId !== undefined && lead.assignedUserId === userId));
  const uniqueLeads = (records: readonly LeadResponse[]) => {
    const map = new Map<string, LeadResponse>();
    records.filter(ownsLead).forEach(lead => { const key = leadKey(lead); if (key) map.set(key, lead); });
    return [...map.values()];
  };
  const leads = uniqueLeads(input.leads).filter(lead => !isRemovedLead(lead.leadStatus));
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
    return verified && !['CANCELLED', 'NO_SHOW', 'RESCHEDULED', 'SCHEDULED', 'NOT_CONDUCTED'].includes(status ?? '')
      && isConductedMeeting(meeting) && Boolean(calendarDate(meeting.meetingDate)) && calendarDate(meeting.meetingDate)! <= today;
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
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 6 + index, 1);
    return { month: dateKey(date).slice(0, 7), label: `${date.toLocaleString('en-US', { month: 'short' })} '${String(date.getFullYear()).slice(-2)}` };
  });
  const trend = (dates: readonly (string | undefined)[], ready: boolean): MonthlyTrend => {
    const totals = months.map(month => dates.filter(date => calendarDate(date)?.startsWith(month.month)).length);
    return { points: months.slice(3).map((month, index) => ({ ...month, count: ready ? totals[index + 3] : null })),
      growth: ready ? periodGrowth(totals.slice(3).reduce((a, b) => a + b, 0), totals.slice(0, 3).reduce((a, b) => a + b, 0)) : null };
  };
  const ready = Boolean(code) && input.leadsReady !== false && input.meetingsReady !== false;
  const clients = uniqueLeads(input.clients).filter(lead => ['CONVERTED', 'CONVERTED_CLIENT', 'ALREADY_CLIENT'].includes(lead.leadStatus ?? ''));
  // Reuse the existing conversion-date contract; never substitute assignment dates.
  const clientDates = clients.map(lead => getClientConversionDate(lead, input.conversionHistory));
  return {
    status: { total: ready ? leads.length : null,
      twice: ready ? [...counts.values()].filter(count => count === 2).length : null,
      once: ready ? [...counts.values()].filter(count => count === 1).length : null,
      notMet: ready ? [...counts.values()].filter(count => count === 0).length : null },
    clients: trend(clientDates, Boolean(code) && input.clientsReady !== false),
    meetings: trend(validMeetings.map(meeting => meeting.meetingDate), Boolean(code) && input.meetingsReady !== false),
  };
}
