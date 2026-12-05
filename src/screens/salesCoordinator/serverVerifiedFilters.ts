import type { MeetingSearchRequest } from '../../types/meeting';
import type { ClientVerificationSearchRequest } from '../../api/clientMeeting';
import type { MeetingColumnFilter } from './coordinatorTypes';

export type VerifiedSearchView = { search?: string; clientFilters?: MeetingColumnFilter };
export type VerifiedEmployee = { employeeCode: string; fullName: string };
export type VerifiedSearchPlan = { prospect: MeetingSearchRequest | null; client: ClientVerificationSearchRequest | null };
const choices = (value?: string) => [...new Set(value?.split('|').map(part => part.trim()).filter(Boolean) ?? [])];
const nameKey = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();
const roleAliases: Record<string, string> = { SALES_MANAGER: 'SM', RELATIONSHIP_MANAGER: 'RM', SALES_COORDINATOR: 'SC' };
const role = (value: string) => roleAliases[value] ?? value;

export async function buildVerifiedSearchPlan(view: VerifiedSearchView,
  directory: () => Promise<readonly VerifiedEmployee[]>): Promise<VerifiedSearchPlan> {
  const filters = view.clientFilters ?? {};
  const common: MeetingSearchRequest = { verificationStatuses: ['VERIFIED'], ...(view.search?.trim() ? { keyword: view.search.trim() } : {}) };
  const roles = choices(filters.employeeRole).map(value => role(value.toUpperCase().replace(/[\s-]+/g, '_').replace(/^ROLE_/, '')));
  if (roles.length) common.employeeRoles = roles;
  const joined = choices(filters.aloneWith).map(value => value.toUpperCase().replace(/[\s-]+/g, '_'))
    .map(value => ['SOMEONE_ELSE', 'WITH_SOMEONE'].includes(value) ? 'SOMEONE' : value === 'ALONE' ? 'SELF' : value);
  if (joined.length) common.aloneWith = [...new Set(joined)];
  const conducted = choices(filters.meetingConducted).map(value => value.toUpperCase().replace(/[\s-]+/g, '_'));
  if (conducted.length) common.meetingConducted = conducted;
  if (filters.meetingDate) {
    const [from, to] = filters.meetingDate.startsWith('range:') ? filters.meetingDate.slice(6).split(',') : [filters.meetingDate, filters.meetingDate];
    if (from && !/^\d{4}-\d{2}-\d{2}$/.test(from) || to && !/^\d{4}-\d{2}-\d{2}$/.test(to) || from && to && from > to)
      throw new Error('Choose a valid meeting date range.');
    if (from) common.fromDate = from;
    if (to) common.toDate = to;
  }
  if (filters.nextMeetingDate) common.nextPlanDate = filters.nextMeetingDate;
  for (const unsupported of ['clientName', 'leadStatus', 'verifiedBy'] as const) {
    if (filters[unsupported]) throw new Error(`The backend search does not support the ${unsupported} column filter.`);
  }
  const prospect: MeetingSearchRequest = { ...common };
  const client: ClientVerificationSearchRequest = { ...common };
  const names = choices(filters.employeeName);
  if (names.length) {
    const employees = await directory();
    const codes = names.map(name => employees.filter(employee => nameKey(employee.fullName) === nameKey(name)
      || nameKey(employee.employeeCode) === nameKey(name)).map(employee => employee.employeeCode.trim()));
    if (codes.every(matches => matches.length)) {
      prospect.employeeCodes = client.employeeCodes = [...new Set(codes.flat())];
    } else if (names.length === 1) {
      // The contracts use different singular name fields. Never substitute a
      // broad first-name query or filter the backend page in JavaScript.
      prospect.salesPersonName = names[0];
      client.employeeName = names[0];
    } else throw new Error('Select employees from the directory for multi-person filtering.');
  }
  const titles = choices(filters.meetingTitle);
  const prospectTitles = titles.filter(title => title.toLowerCase() !== 'client meeting');
  if (prospectTitles.length) prospect.meetingTitles = prospectTitles;
  return {
    prospect: titles.length && !prospectTitles.length ? null : prospect,
    client: titles.length && !titles.some(title => title.toLowerCase() === 'client meeting') ? null : client,
  };
}
