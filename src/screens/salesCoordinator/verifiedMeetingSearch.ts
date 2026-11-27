import type { ClientMeetingResponse,ClientMeetingVerificationResponse,ClientProfileResponse } from '../../types/crm';
import type { MeetingResponse } from '../../types/meeting';

type Page<T> = { content?: T[]; totalPages?: number };
type ClientKey = Pick<ClientProfileResponse, 'id' | 'clientCode' | 'clientName' | 'mobileNumber'>;
type Dependencies = {
  clients: (page: number, size: number, signal: AbortSignal) => Promise<Page<ClientKey>>;
  verifications: (page: number, size: number, signal: AbortSignal) => Promise<Page<ClientMeetingVerificationResponse>>;
  history: (clientCode: string, signal: AbortSignal) => Promise<ClientMeetingResponse[]>;
  record: (meeting: ClientMeetingResponse, verification: ClientMeetingVerificationResponse) => MeetingResponse;
  scope: () => string;
};
type SearchIndex = {
  clients: ClientKey[];
  verifications: Map<string, ClientMeetingVerificationResponse>;
  verificationsByClient: Map<string, ClientMeetingVerificationResponse[]>;
  verificationsByClientId: Map<string, ClientMeetingVerificationResponse[]>;
  hasUnlinkedVerifications: boolean;
};
const cancelled = () => Object.assign(new Error('Request cancelled.'), { name: 'AbortError' });
const check = (signal?: AbortSignal) => { if (signal?.aborted) throw cancelled(); };
const batches = async <T,>(jobs: (() => Promise<T>)[]) => {
  let next = 0, failed = false; const result = new Array<T>(jobs.length);
  await Promise.all(Array.from({ length: Math.min(2, jobs.length) }, async () => {
    while (!failed && next < jobs.length) { const index = next++; try { result[index] = await jobs[index](); } catch (error) { failed = true; throw error; } }
  }));
  return result;
};

export const matchesVerifiedMeetingSearch = (
  record: Pick<MeetingResponse, 'clientName' | 'mobileNumber'> & Partial<Pick<MeetingResponse, 'employeeName' | 'assignedEmployeeName' | 'employeeCode' | 'employeeRole' | 'assignedEmployeeRole' | 'meetingCode'>> & { backendMatchedKeyword?: string },
  query: string,
) => {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return true;
  // A server search result is authoritative for that exact keyword. Local
  // matching is still needed by full-snapshot exports and legacy callers.
  if (record.backendMatchedKeyword?.trim().toLowerCase() === normalizedQuery) return true;
  if ([record.employeeName, record.assignedEmployeeName, record.employeeCode, record.employeeRole, record.assignedEmployeeRole, record.meetingCode]
    .some(value => String(value ?? '').toLowerCase().includes(normalizedQuery))) return true;
  if (String(record.clientName ?? '').toLowerCase().includes(normalizedQuery)) return true;
  const mobileQuery = normalizedQuery.replace(/\D/g, '');
  return Boolean(/^[+\d\s().-]+$/.test(normalizedQuery) && mobileQuery && String(record.mobileNumber ?? '').replace(/\D/g, '').includes(mobileQuery));
};

// Build lightweight identity/verification indexes once per session. Detailed
// meeting records are hydrated by the pager only for the visible search page.
export const createVerifiedMeetingSearch = (deps: Dependencies) => {
  let owner = deps.scope(), controller = new AbortController();
  let index: Promise<SearchIndex> | undefined;
  const histories = new Map<string, Promise<ClientMeetingResponse[]>>();
  const clear = () => {
    controller.abort(); controller = new AbortController();
    index = undefined; histories.clear(); owner = deps.scope();
  };
  const prepare = () => {
    if (owner !== deps.scope()) clear();
    return { signal: controller.signal, scope: owner };
  };
  const guard = (signal: AbortSignal, scope: string) => {
    check(signal);
    if (scope !== deps.scope()) throw cancelled();
  };
  const pages = async <T,>(fetch: (page: number, size: number, signal: AbortSignal) => Promise<Page<T>>, signal: AbortSignal) => {
    check(signal); const first = await fetch(0, 500, signal); check(signal);
    const rest = await batches(Array.from({ length: Math.max(0, (first.totalPages ?? 1) - 1) }, (_, i) => async () => {
      check(signal); const result = await fetch(i + 1, 500, signal); check(signal); return result;
    }));
    return [first, ...rest].flatMap(page => page.content ?? []);
  };
  const loadIndex = (signal: AbortSignal, scope: string) => Promise.all([
    pages(deps.clients, signal),
    pages(deps.verifications, signal),
  ]).then(([clients, verificationEntries]) => {
    guard(signal, scope);
    const verifications = new Map<string, ClientMeetingVerificationResponse>();
    const verificationsByClient = new Map<string, ClientMeetingVerificationResponse[]>();
    const verificationsByClientId = new Map<string, ClientMeetingVerificationResponse[]>();
    const conflictingMeetingCodes = new Set<string>();
    let hasUnlinkedVerifications = false;
    for (const entry of verificationEntries) {
      const code = entry.meetingCode?.trim();
      if (!code || entry.verificationStatus && entry.verificationStatus !== 'VERIFIED' || entry.verifiedByPc === false) continue;
      if (conflictingMeetingCodes.has(code)) continue;
      const previous = verifications.get(code);
      if (previous && ((previous.clientCode && entry.clientCode && previous.clientCode.trim() !== entry.clientCode.trim())
        || (previous.clientId != null && entry.clientId != null && previous.clientId !== entry.clientId))) {
        verifications.delete(code); conflictingMeetingCodes.add(code); continue;
      }
      if (previous && (previous.clientCode?.trim() || previous.clientId != null)
        && !entry.clientCode?.trim() && entry.clientId == null) continue;
      verifications.set(code, entry);
      const clientCode = entry.clientCode?.trim();
      const clientId = entry.clientId == null ? undefined : String(entry.clientId);
      if (clientCode) {
        const linked = verificationsByClient.get(clientCode) ?? [];
        linked.push(entry); verificationsByClient.set(clientCode, linked);
      }
      if (clientId) {
        const linked = verificationsByClientId.get(clientId) ?? [];
        linked.push(entry); verificationsByClientId.set(clientId, linked);
      }
      if (!clientCode && !clientId) hasUnlinkedVerifications = true;
    }
    return {
      clients: clients.map(({ id, clientCode, clientName, mobileNumber }) => ({ id, clientCode, clientName, mobileNumber })),
      verifications, verificationsByClient, verificationsByClientId, hasUnlinkedVerifications,
    };
  });
  const search = async (query: string, signal?: AbortSignal): Promise<MeetingResponse[]> => {
    const session = prepare(); check(signal);
    if (!index) {
      const pending = loadIndex(session.signal, session.scope);
      index = pending;
      void pending.catch(() => { if (index === pending) { index = undefined; controller.abort(); controller = new AbortController(); } });
    }
    const data = await index; check(signal); guard(session.signal, session.scope);
    const clients = [...new Map(data.clients.filter(client => client.clientCode?.trim() && matchesVerifiedMeetingSearch(client, query))
      .map(client => [client.clientCode!.trim(), client])).values()];
    const results = await batches(clients.map(client => async () => {
      check(signal); guard(session.signal, session.scope);
      const clientCode = client.clientCode!.trim();
      const candidates = [
        ...(data.verificationsByClient.get(clientCode) ?? []),
        ...(client.id == null ? [] : data.verificationsByClientId.get(String(client.id)) ?? []),
      ];
      const clientVerifications = [...new Map(candidates.filter(entry =>
        Boolean(entry.meetingCode && data.verifications.get(entry.meetingCode.trim()) === entry)
        &&
        (!entry.clientCode || entry.clientCode.trim() === clientCode)
        && (entry.clientId == null || client.id == null || entry.clientId === client.id),
      ).map(entry => [entry.meetingCode, entry])).values()];
      if (clientVerifications.length) {
        return clientVerifications.map(entry => deps.record({
          meetingCode: entry.meetingCode,
          clientCode,
          clientId: entry.clientId ?? client.id,
          clientName: client.clientName,
          mobileNumber: client.mobileNumber,
        }, entry));
      }
      if (!data.hasUnlinkedVerifications) return [];
      let history = histories.get(clientCode);
      if (!history) {
        history = deps.history(clientCode, session.signal).then(records => records.filter(record => {
          const code = record.meetingCode?.trim();
          const verification = code ? data.verifications.get(code) : undefined;
          if (!code || !verification || record.verificationStatus && record.verificationStatus !== 'VERIFIED' || record.verifiedByPc === false) return false;
          if (verification.clientCode && verification.clientCode !== clientCode) return false;
          if (record.clientCode && record.clientCode !== clientCode) return false;
          if (record.clientId != null && client.id != null && record.clientId !== client.id) return false;
          if (verification.clientId != null && client.id != null && verification.clientId !== client.id) return false;
          return true;
        }));
        histories.set(clientCode, history);
        const pending = history;
        void pending.catch(() => { if (histories.get(clientCode) === pending) histories.delete(clientCode); });
      }
      const records = await history; check(signal); guard(session.signal, session.scope);
      return records.map(record => deps.record({
        ...record, clientCode,
        clientId: record.clientId ?? client.id,
        clientName: record.clientName ?? client.clientName,
        mobileNumber: record.mobileNumber ?? client.mobileNumber,
      }, data.verifications.get(record.meetingCode!.trim())!));
    }));
    check(signal); guard(session.signal, session.scope);
    const byCode = new Map(results.flat().map(record => [record.meetingCode, record]));
    return [...data.verifications.keys()].flatMap(code => byCode.has(code) ? [byCode.get(code)!] : []);
  };
  return { search, clear };
};
