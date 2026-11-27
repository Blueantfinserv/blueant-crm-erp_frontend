import type { ClientVerificationSearchRequest } from '../../api/clientMeeting';
import type { ClientMeetingVerificationPage, ClientMeetingVerificationResponse } from '../../types/crm';
import type { MeetingColumnFilter } from './coordinatorTypes';

const SEARCH_CONCURRENCY = 3;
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
    if (body.employeeName) return [body, criteria];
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
  keyword: string, filters: MeetingColumnFilter, signal?: AbortSignal,
): Promise<ClientMeetingVerificationResponse[]> => {
  const records = new Map<string, ClientMeetingVerificationResponse>();
  const bodies = clientVerificationCriteria(keyword, filters);
  const firstPages = await mapLimit(bodies, SEARCH_CONCURRENCY, async body => {
    throwIfAborted(signal);
    const result = await fetchPage(body, 0, 100, signal);
    throwIfAborted(signal);
    if (!Array.isArray(result.content)) throw new Error('Client verification search response is incomplete.');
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
        records.set(record.meetingCode, record);
      }
    }
  }
  return [...records.values()];
};
