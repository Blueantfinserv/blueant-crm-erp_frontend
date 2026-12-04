import type { ClientMeetingVerificationPage, ClientMeetingVerificationResponse } from '../../types/crm';
import type { MeetingResponse } from '../../types/meeting';
import type { MeetingColumnFilter } from './coordinatorTypes';
import { searchClientVerifications, type VerifiedEmployeeIdentity } from './clientVerificationSearch';
import type { ClientVerificationSearchRequest } from '../../api/clientMeeting';
import { filterMeetingRecords } from './coordinatorFilters';
import { matchesVerifiedMeetingSearch } from './verifiedMeetingSearch';

type Entry = ClientMeetingVerificationResponse & { assignedToMatches?: string[] };
const VERIFIED_ASSIGNED_PAGE_SIZE = 1000;
type Dependencies = {
  searchPage: (body: ClientVerificationSearchRequest, page: number, size: number, signal?: AbortSignal) => Promise<ClientMeetingVerificationPage>;
  verifiedPage: (page: number, size: number, signal?: AbortSignal) => Promise<ClientMeetingVerificationPage>;
  scope: () => string;
};
const nameKey = (name?: string) => String(name ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
const matchesEmployee = (entry: Entry, name: string, employees: readonly VerifiedEmployeeIdentity[]) => {
  const selected = nameKey(name), actual = nameKey(entry.assignedEmployeeName);
  return Boolean(entry.assignedToMatches?.some(match => nameKey(match) === selected))
    || Boolean(actual && (actual === selected || actual.startsWith(selected + ' ') || selected.startsWith(actual + ' ')))
    || Boolean(entry.assignedEmployeeCode && employees.some(employee => nameKey(employee.fullName) === selected
      && employee.employeeCode.trim().toUpperCase() === entry.assignedEmployeeCode!.trim().toUpperCase()));
};
const asFilterRecord = (entry: Entry): MeetingResponse => ({
  meetingCode: entry.meetingCode, clientId: entry.clientId, clientCode: entry.clientCode, clientName: entry.clientName,
  mobileNumber: entry.clientMobileNumber ?? entry.mobileNumber, employeeName: entry.assignedEmployeeName,
  employeeCode: entry.assignedEmployeeCode, employeeRole: entry.employeeRole,
  meetingTitle: 'Client Meeting', meetingDate: entry.meetingDate, meetingConducted: entry.meetingConducted,
  nextMeetingDate: Object.prototype.hasOwnProperty.call(entry, 'nextFollowupDate') ? entry.nextFollowupDate : entry.nextPlanDate,
  aloneWith: entry.aloneWith ?? entry.meetingWith, verifiedBy: entry.verifiedBy,
  isClientMeeting: true, assignedToMatches: entry.assignedToMatches,
});

// The Assigned To search endpoint can return empty or unrelated rows. Use the
// authorized Verified list as the source of truth for employee filtering.
export const createAssignedClientVerificationSearch = (deps: Dependencies) => {
  let owner = deps.scope(), generation = 0, snapshot: Entry[] | undefined;
  const clear = () => { owner = deps.scope(); generation++; snapshot = undefined; };
  const search = async (keyword: string, filters: MeetingColumnFilter, signal?: AbortSignal, employees: readonly VerifiedEmployeeIdentity[] = []): Promise<Entry[]> => {
    if (owner !== deps.scope()) clear();
    const scope = owner, version = generation;
    const check = () => {
      if (signal?.aborted || scope !== deps.scope() || version !== generation)
        throw Object.assign(new Error('Verified client search cancelled.'), { name: 'AbortError' });
    };
    check();
    const names = filters.employeeName?.split('|').map(name => name.trim()).filter(Boolean) ?? [];
    // A complete authorized snapshot already contains the fields needed by
    // column filters. Reuse it without issuing another equivalent list search.
    // Keywords still go to the backend for matches beyond displayed fields.
    const reuseSnapshot = Boolean(snapshot && !keyword.trim());
    const searched = names.length || reuseSnapshot ? [] : await searchClientVerifications(deps.searchPage, keyword, filters, signal, employees);
    check();
    const needsClientTypeFallback = !searched.length && Boolean(filters.meetingTitle?.split('|')
      .some(value => value.trim().toLowerCase() === 'client meeting'));
    if (!reuseSnapshot && !needsClientTypeFallback && (!names.length || names.every(name => searched.some(entry => matchesEmployee(entry, name, employees))))) return searched;
    if (!snapshot) {
      const first = await deps.verifiedPage(0, VERIFIED_ASSIGNED_PAGE_SIZE, signal); check();
      if (!Array.isArray(first.content)) throw new Error('Verified client list response is incomplete.');
      const returnedSize = (first as ClientMeetingVerificationPage & { pageSize?: number; size?: number }).pageSize
        ?? (first as ClientMeetingVerificationPage & { size?: number }).size ?? VERIFIED_ASSIGNED_PAGE_SIZE;
      const totalPages = Math.max(1, first.totalPages ?? Math.ceil((first.totalElements ?? first.content.length) / Math.max(1, returnedSize)));
      const pages = new Array<ClientMeetingVerificationPage>(totalPages); pages[0] = first;
      let next = 1, failed = false;
      await Promise.all(Array.from({ length: Math.min(3, totalPages - 1) }, async () => {
        while (!failed && next < totalPages) {
          const page = next++;
          try {
            check(); pages[page] = await deps.verifiedPage(page, VERIFIED_ASSIGNED_PAGE_SIZE, signal); check();
            if (!Array.isArray(pages[page].content)) throw new Error('Verified client list page is incomplete.');
          } catch (error) { failed = true; throw error; }
        }
      }));
      check();
      const entries = pages.flatMap(page => page.content ?? []);
      if (first.totalElements != null && entries.length < first.totalElements)
        throw new Error('Verified client list is incomplete. Please retry the filter.');
      snapshot = entries;
    }
    const matches = new Map<string, Entry>(), searchedCodes = new Set(searched.map(entry => entry.meetingCode));
    for (const entry of [...searched, ...snapshot]) {
      check();
      if (entry.verificationStatus && entry.verificationStatus !== 'VERIFIED') continue;
      const assignedToMatches = names.filter(name => matchesEmployee(entry, name, employees));
      if (names.length && !assignedToMatches.length) continue;
      if (!entry.meetingCode) throw new Error('Client meeting identity is missing.');
      const record = { ...entry, assignedToMatches };
      const projected = asFilterRecord(record);
      // Snapshot rows were not keyword-matched by the backend: apply the actual
      // keyword locally before the pager marks its accepted search candidates.
      if ((!searchedCodes.has(entry.meetingCode) && !matchesVerifiedMeetingSearch(projected, keyword)) || !filterMeetingRecords([projected], filters).length) continue;
      const previous = matches.get(entry.meetingCode);
      if (previous && (previous.clientCode && entry.clientCode && previous.clientCode !== entry.clientCode
        || previous.clientId != null && entry.clientId != null && previous.clientId !== entry.clientId)) throw new Error('Client verification identity mismatch.');
      matches.set(entry.meetingCode, record);
    }
    return [...matches.values()];
  };
  return { search, clear };
};
