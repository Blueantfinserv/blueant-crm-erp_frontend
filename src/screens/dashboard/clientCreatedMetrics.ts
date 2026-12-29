import type { LeadResponse } from '../../types/lead';
import type { MeetingResponse } from '../../types/meeting';
import { getClientConversionDate } from '../../modules/salesManager/dashboard/components/clientConversionDate';
import type { DashboardListPeriod } from '../../modules/salesManager/dashboard/types/dashboard';
import { clientCreationTargets } from './clientCreationTargets';

export function isUserConvertedProspect(lead: LeadResponse, employeeCode?: string, userId?: string | number) {
  if (lead.leadStatus !== 'CONVERTED') return false;
  if (lead.assignedEmployeeCode?.trim()) return Boolean(employeeCode && lead.assignedEmployeeCode.trim() === employeeCode.trim());
  return lead.assignedUserId != null && userId != null && String(lead.assignedUserId) === String(userId);
}

export function clientCreatedMetrics(leads: readonly LeadResponse[], employeeCode?: string, userId?: string | number, now = new Date(), meetings: readonly MeetingResponse[] = []) {
  const key = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const week = new Date(today); week.setDate(today.getDate() - (today.getDay() + 6) % 7);
  const unique = new Map<string, LeadResponse>();
  for (const lead of leads) {
    const id = lead.leadId != null ? `id:${lead.leadId}` : lead.leadCode?.trim() || lead.uniqueLeadId?.trim();
    if (id) unique.set(id, lead);
  }
  const dates = [...unique.values()].filter(lead => isUserConvertedProspect(lead, employeeCode, userId))
    .map(lead => getClientConversionDate(lead, meetings)?.match(/^\d{4}-\d{2}-\d{2}/)?.[0])
    .filter((date): date is string => Boolean(date && date <= key(today)));
  const count = (from: Date, to: Date) => dates.filter(date => date >= key(from) && date <= key(to)).length;
  const targets = clientCreationTargets(today.getDate());
  const metrics = [
    { label: 'This Week', period: 'thisWeek', from: week, to: today },
    { label: 'This Month', period: 'thisMonth', from: new Date(today.getFullYear(), today.getMonth(), 1), to: today },
    { label: 'Last Month', period: 'lastMonth', from: new Date(today.getFullYear(), today.getMonth() - 1, 1), to: new Date(today.getFullYear(), today.getMonth(), 0) },
  ].map(range => ({ label: range.label, period: range.period as DashboardListPeriod, value: count(range.from, range.to), target: targets[range.period as keyof typeof targets] }));
  const trend = { growth: null, points: [1, 0].map(offset => {
    const date = new Date(today.getFullYear(), today.getMonth() - offset, 1);
    return { month: key(date).slice(0, 7), label: `${date.toLocaleString('en-US', { month: 'short' })} '${String(date.getFullYear()).slice(-2)}`,
      count: count(date, offset ? new Date(today.getFullYear(), today.getMonth(), 0) : today) };
  }) };
  return { metrics, trend };
}
