import type { ClientVerificationSearchRequest } from '../../api/clientMeeting';
import type { ClientMeetingVerificationPage, ClientMeetingVerificationResponse } from '../../types/crm';
import type { MeetingColumnFilter } from './coordinatorTypes';

const SEARCH_CONCURRENCY = 3;
export type VerifiedEmployeeIdentity = { fullName: string; employeeCode: string };
type AssignedClientVerification = ClientMeetingVerificationResponse & { assignedToMatches?: string[] };
const employeeNameKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();
const CLIENT_ROLE_VALUES: Readonly<Record<string, string>> = {
  RM: 'RM',
  RELATIONSHIP_MANAGER: 'RM',
  SC: 'SC',
  SALES_COORDINATOR: 'SC',
  SM: 'SM',
  SALES_MANAGER: 'SM',
  OTHER: 'OTHER',
};
const throwIfAborted = (signal?: AbortSignal) => {
  if (signal?.aborted) throw Object.assign(new Error('Request cancelled.'), { name: 'AbortError' });
};
const mapLimit = async <T, R>(values: T[], limit: number, task: (value: T) => Promise<R>): Promise<R[]> => {
  const results = new Array<R>(values.length);
  let next = 0, failed = false;
  await Promise.all(Array.from({ length: Math.min(limit, values.length) }, async () => {
    while (!failed && next < values.length) {
      const index = next++;
      try { results[index] = await task(values[index]); }
      catch (error) { failed = true; throw error; }
    }
  }));
  return results;
};

// Separate sources still require matching snapshots for the existing concatenated
// view. Never crawl the client directory or unrelated client histories for search.
export const clientVerificationCriteria = (keyword: string, filters: MeetingColumnFilter = {}): ClientVerificationSearchRequest[] => {
  let bodies: ClientVerificationSearchRequest[] = [{ verificationStatus: 'VERIFIED', ...(keyword.trim() ? { keyword: keyword.trim() } : {}) }];
  for (const [key, field] of [['clientName', 'clientName'], ['employeeName', 'employeeName'], ['employeeRole', 'employeeRole']] as const) {
    const choices = filters[key]?.split('|').filter(Boolean);
    if (!choices?.length) continue;
    bodies = bodies.flatMap(body => choices.map(value => ({ ...body, [field]: key === 'employeeRole' ? (CLIENT_ROLE_VALUES[value.trim().toUpperCase().replace(/[\s-]+/g, '_').replace(/^ROLE_/, '')] ?? value) : value })));
  }
  if (filters.meetingDate?.startsWith('range:')) {
    const [fromDate, toDate] = filters.meetingDate.slice(6).split(',');
    bodies = bodies.map(body => ({ ...body, ...(fromDate ? { fromDate } : {}), ...(toDate ? { toDate } : {}) }));
  }
  // The table already classifies Monika/Divya/DV0101 as SC even on historical
  // records whose stored role is RM/SM (see coordinatorUtils.employeeRole).
  // Include those same exceptions in SC candidate searches. The existing local
  // role predicate remains authoritative; never fetch the whole client catalog.
  const candidates = bodies.flatMap(body => {
    if (body.employeeRole !== 'SC') return [body];
    const { employeeRole: _role, ...criteria } = body;
    if (body.employeeName || body.employeeCode) return [body, criteria];
    return [body,
      { ...criteria, employeeName: 'Monika Soni' },
      { ...criteria, employeeName: 'Divya Gupta' },
      { ...criteria, employeeCode: 'DV0101' },
    ];
  });
  return [...new Map(candidates.map(body => [JSON.stringify(body), body])).values()];
};

export const searchClientVerifications = async (
  fetchPage: (body: ClientVerificationSearchRequest, page: number, size: number, signal?: AbortSignal) => Promise<ClientMeetingVerificationPage>,
  keyword: string, filters: MeetingColumnFilter, signal?: AbortSignal, employees: readonly VerifiedEmployeeIdentity[] = [],
): Promise<AssignedClientVerification[]> => {
  const records = new Map<string, AssignedClientVerification>();
  const bodies = clientVerificationCriteria(keyword, filters);
  const firstPages = await mapLimit(bodies, SEARCH_CONCURRENCY, async body => {
    throwIfAborted(signal);
    let result = await fetchPage(body, 0, 100, signal);
    throwIfAborted(signal);
    if (!Array.isArray(result.content)) throw new Error('Client verification search response is incomplete.');
    // Runtime employeeName search can match first/last name independently, while
    // Assigned To stores a full display name. Only broaden an empty name query;
    // the existing selected-employee predicate still checks the returned rows.
    const firstName = body.employeeName?.trim().split(/\s+/)[0];
    if (filters.employeeName && !result.content.length && !result.totalElements && firstName && firstName !== body.employeeName) {
      body = { ...body, employeeName: firstName };
      result = await fetchPage(body, 0, 100, signal);
      throwIfAborted(signal);
      if (!Array.isArray(result.content)) throw new Error('Client verification search response is incomplete.');
    }
    return {
      body,
      totalPages: Math.max(1, result.totalPages ?? Math.ceil((result.totalElements ?? result.content.length) / 100)),
      pages: [result],
    };
  });
  const remainingPages = firstPages.flatMap((first, bodyIndex) =>
    Array.from({ length: first.totalPages - 1 }, (_, index) => ({ body: first.body, bodyIndex, page: index + 1 })),
  );
  const results = await mapLimit(remainingPages, SEARCH_CONCURRENCY, async request => {
    throwIfAborted(signal);
    const result = await fetchPage(request.body, request.page, 100, signal);
    throwIfAborted(signal);
    if (!Array.isArray(result.content)) throw new Error('Client verification search response is incomplete.');
    return { ...request, result };
  });
  for (const result of results) firstPages[result.bodyIndex].pages[result.page] = result.result;
  for (const first of firstPages) {
    for (const result of first.pages) {
      for (const record of result.content ?? []) {
        if (!record.meetingCode || record.verificationStatus && record.verificationStatus !== 'VERIFIED') continue;
        const previous = records.get(record.meetingCode);
        if (previous && (previous.clientCode && record.clientCode && previous.clientCode !== record.clientCode
          || previous.clientId != null && record.clientId != null && previous.clientId !== record.clientId)) throw new Error('Client verification identity mismatch.');
        if (first.body.employeeCode && record.assignedEmployeeCode
          && first.body.employeeCode.trim().toUpperCase() !== record.assignedEmployeeCode.trim().toUpperCase()) continue;
        const selectedNames = filters.employeeName?.split('|').filter(Boolean) ?? [];
        const assignedToMatches = selectedNames.filter(name => {
          const employee = employees.find(candidate => employeeNameKey(candidate.fullName) === employeeNameKey(name));
          const nameQueryMatches = first.body.employeeName
            && employeeNameKey(first.body.employeeName) === employeeNameKey(name);
          const codeQueryMatches = first.body.employeeCode && employee
            && first.body.employeeCode.trim().toUpperCase() === employee.employeeCode.trim().toUpperCase();
          if (!nameQueryMatches && !codeQueryMatches) return false;
          if (record.assignedEmployeeName) {
            const actual = employeeNameKey(record.assignedEmployeeName);
            const nameMatches = actual === employeeNameKey(name)
              || actual.startsWith(`${employeeNameKey(name)} `) || employeeNameKey(name).startsWith(`${actual} `);
            const codeMatches = Boolean(employee && record.assignedEmployeeCode
              && employee.employeeCode.trim().toUpperCase() === record.assignedEmployeeCode.trim().toUpperCase());
            return nameMatches || codeMatches;
          }
          if (record.assignedEmployeeCode) return Boolean(employee
            && employee.employeeCode.trim().toUpperCase() === record.assignedEmployeeCode.trim().toUpperCase());
          return true;
        });
        records.set(record.meetingCode, assignedToMatches.length || previous?.assignedToMatches?.length ? { ...record,
          assignedToMatches: [...new Set([...(previous?.assignedToMatches ?? []), ...assignedToMatches])],
        } : record);
      }
    }
  }
  return [...records.values()];
};
