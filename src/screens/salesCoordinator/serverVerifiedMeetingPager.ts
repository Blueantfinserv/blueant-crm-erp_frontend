import type { MeetingResponse, MeetingSearchRequest, PageResponse } from '../../types/meeting';
import type { ClientVerificationSearchRequest } from '../../api/clientMeeting';
import type { ClientMeetingVerificationPage, ClientMeetingVerificationResponse } from '../../types/crm';
import { buildVerifiedSearchPlan, type VerifiedEmployee, type VerifiedSearchView } from './serverVerifiedFilters';

const SIZE = 100;
const SORT = ['id,desc'] as const;
type Page<T> = PageResponse<T>;
type VerifiedPage = { records: MeetingResponse[]; total: number; totalPages: number };
type Dependencies = {
  prospects: (body: MeetingSearchRequest, page: number, size: number, signal?: AbortSignal, sort?: readonly string[]) => Promise<Page<MeetingResponse>>;
  clients: (body: ClientVerificationSearchRequest, page: number, size: number, signal?: AbortSignal, sort?: readonly string[]) => Promise<ClientMeetingVerificationPage>;
  mapProspect: (record: MeetingResponse) => MeetingResponse;
  mapClients: (records: ClientMeetingVerificationResponse[], signal?: AbortSignal) => Promise<MeetingResponse[]>;
  directory: () => Promise<readonly VerifiedEmployee[]>;
  scope: () => string;
  onClear?: () => void;
};
const cancelled = () => Object.assign(new Error('Verified search cancelled.'), { name: 'AbortError' });

// Keep the existing prospect-then-client presentation, but page each source
// using its own backend totals and page size. No full catalog or local filter.
export function createServerVerifiedMeetingPager(deps: Dependencies) {
  let scope = deps.scope(), generation = 0;
  const raw = new Map<string, Page<MeetingResponse> | ClientMeetingVerificationPage>();
  const clear = () => { generation++; raw.clear(); scope = deps.scope(); deps.onClear?.(); };
  const getPage = async (page: number, signal?: AbortSignal, publish?: (result: VerifiedPage) => void,
    view: VerifiedSearchView = {}): Promise<VerifiedPage> => {
    if (scope !== deps.scope()) clear();
    const owner = scope, version = generation;
    const check = () => { if (signal?.aborted || owner !== deps.scope() || version !== generation) throw cancelled(); };
    check();
    const plan = await buildVerifiedSearchPlan(view, deps.directory);
    check();
    const read = async (source: 'prospect' | 'client', index: number) => {
      const body = plan[source];
      if (!body) return { content: [], pageNumber: index, pageSize: SIZE, totalElements: 0, totalPages: 0 };
      const key = JSON.stringify([source, body, index, SIZE, SORT]);
      const cached = raw.get(key);
      if (cached) { raw.delete(key); raw.set(key, cached); return cached; }
      const result = source === 'prospect'
        ? await deps.prospects(body as MeetingSearchRequest, index, SIZE, signal, SORT)
        : await deps.clients(body as ClientVerificationSearchRequest, index, SIZE, signal, SORT);
      check();
      if (!Array.isArray(result.content) || !Number.isInteger(result.totalElements) || result.totalElements! < 0
        || !Number.isInteger(result.totalPages) || result.totalPages! < 0
        || !Number.isInteger(result.pageNumber) || result.pageNumber !== index
        || !Number.isInteger(result.pageSize) || result.pageSize! < 1)
        throw new Error('Search pagination is incomplete. Please retry.');
      if (raw.size >= 48) raw.delete(raw.keys().next().value!);
      raw.set(key, result);
      return result;
    };
    const [prospect, client] = await Promise.all([read('prospect', 0), read('client', 0)]);
    check();
    const total = prospect.totalElements! + client.totalElements!;
    const records: MeetingResponse[] = [];
    const collect = async (source: 'prospect' | 'client', first: typeof prospect, offset: number, count: number) => {
      const size = first.pageSize!;
      while (count > 0) {
        check();
        const index = Math.floor(offset / size);
        const result = index === 0 ? first : await read(source, index);
        if (result.totalElements !== first.totalElements || result.totalPages !== first.totalPages || result.pageSize !== size)
          throw new Error('Search results changed during paging. Please retry.');
        const entries = result.content!.slice(offset % size, offset % size + count);
        if (!entries.length) throw new Error('Search page is incomplete. Please retry.');
        const mapped = source === 'prospect' ? (entries as MeetingResponse[]).map(deps.mapProspect)
          : await deps.mapClients(entries as ClientMeetingVerificationResponse[], signal);
        check();
        if (mapped.length !== entries.length) throw new Error('Search returned inconsistent verified records. Please refresh.');
        records.push(...mapped);
        offset += entries.length; count -= entries.length;
      }
    };
    const offset = page * SIZE;
    const prospectCount = Math.max(0, Math.min(SIZE, prospect.totalElements! - offset));
    await collect('prospect', prospect, offset, prospectCount);
    const clientOffset = Math.max(0, offset - prospect.totalElements!);
    await collect('client', client, clientOffset, Math.max(0, Math.min(SIZE - records.length, client.totalElements! - clientOffset)));
    check();
    const result = { records, total, totalPages: Math.ceil(total / SIZE) };
    publish?.(result);
    return result;
  };
  const exportMatches = async (view: VerifiedSearchView, signal: AbortSignal, progress: (message: string) => void) => {
    if (scope !== deps.scope()) clear();
    const owner = scope, version = generation;
    const check = () => { if (signal.aborted || owner !== deps.scope() || version !== generation) throw cancelled(); };
    check();
    progress('Loading all matching verified meetings...');
    const first = await getPage(0, signal, undefined, view);
    check();
    const records = [...first.records];
    for (let page = 1; page < first.totalPages; page++) {
      check();
      const next = await getPage(page, signal, undefined, view);
      check();
      if (next.total !== first.total) throw new Error('Search results changed during export. Please retry.');
      records.push(...next.records); progress(`Loading matching verified meetings: ${records.length} of ${first.total}`);
    }
    check();
    if (records.length !== first.total) throw new Error('Search export is incomplete. Please retry.');
    return records;
  };
  return { getPage, clear, exportMatches };
}
