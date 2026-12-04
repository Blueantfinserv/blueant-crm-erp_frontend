import type { MeetingColumnFilter } from './coordinatorTypes';
import { clientVerificationAnswers } from './clientVerificationAnswers';
import type { VerifiedLeadQuery } from './verifiedLeadSearch';
import type { MeetingResponse } from '../../types/meeting';
import type { ClientMeetingVerificationPage,ClientMeetingVerificationResponse,ClientProfileResponse } from '../../types/crm';

export const VERIFIED_PAGE_SIZE = 100;
const FILTER_CATALOG_PAGE_SIZE = 500;
type ClientPage = ClientMeetingVerificationPage;
type LeadPage = { content?: MeetingResponse[]; totalPages?: number; totalElements?: number };
export type VerifiedPage = { records: MeetingResponse[]; total: number };
type Owner = { scope: string; generation: number };
type SharedFlight<T> = {
  controller: AbortController;
  promise: Promise<T>;
  consumers: Set<symbol>;
};
type Dependencies = {
  fetchLeads: (signal?: AbortSignal) => Promise<MeetingResponse[]>;
  fetchLeadPage?: (page: number, size: number, signal?: AbortSignal) => Promise<LeadPage>;
  fetchClients: (page: number, size: number, signal?: AbortSignal) => Promise<ClientPage>;
  hydrate: (entries: ClientMeetingVerificationResponse[], signal?: AbortSignal, profileRequests?: Map<string, Promise<ClientProfileResponse | null>>) => Promise<MeetingResponse[]>;
  canRenderPreview?: (entry: ClientMeetingVerificationResponse) => boolean;
  scope: () => string;
  searchClients?: (query: string, filters: MeetingColumnFilter, signal?: AbortSignal) => Promise<MeetingResponse[]>;
  searchRecords?: (query: string, signal?: AbortSignal) => Promise<MeetingResponse[]>;
  hydrateSearchPage?: (records: readonly MeetingResponse[], signal?: AbortSignal) => Promise<MeetingResponse[]>;
  onClear?: () => void;
  searchLeads?: (query: VerifiedLeadQuery, signal?: AbortSignal, known?: readonly MeetingResponse[]) => Promise<MeetingResponse[]>;
};
const cancelled = () => Object.assign(new Error('Request cancelled.'), { name: 'AbortError' });
const check = (signal: AbortSignal | undefined, scope: string, current: () => string) => {
  if (signal?.aborted) throw cancelled();
  if (scope !== current()) throw new Error('Authentication session changed.');
};

// Lead history is unpaged, so retain it only in the session-scoped pager cache.
export const createVerifiedMeetingPager = (deps: Dependencies) => {
  let scope = deps.scope(), generation = 0;
  let leads: MeetingResponse[] | undefined;
  let leadFlight: SharedFlight<MeetingResponse[]> | undefined;
  const leadPages = new Map<number, LeadPage>();
  const leadPageFlights = new Map<number, SharedFlight<LeadPage>>();
  const rawPages = new Map<number, ClientPage>();
  const rawFlights = new Map<number, SharedFlight<ClientPage>>();
  let filterCatalog: MeetingResponse[] | undefined;
  let filterCatalogFlight: SharedFlight<MeetingResponse[]> | undefined;
  const pages = new Map<number, VerifiedPage>();
  const queryResults = new Map<string, MeetingResponse[]>();
  const assignmentFlights = new Map<string, SharedFlight<MeetingResponse[]>>();
  const assignmentCandidates = new Map<string, MeetingResponse[]>();
  const queryPages = new Map<string, VerifiedPage>();
  const catalogs = new Map<'all' | 'clients', MeetingResponse[]>();
  const catalogFlights = new Map<'all' | 'clients', SharedFlight<MeetingResponse[]>>();
  const clientSearchResults = new Map<string, MeetingResponse[]>();

  const clear = () => {
    deps.onClear?.(); generation++;
    leadFlight?.controller.abort(); leadFlight = undefined;
    for (const flight of leadPageFlights.values()) flight.controller.abort();
    leadPageFlights.clear(); leadPages.clear();
    for (const flight of rawFlights.values()) flight.controller.abort();
    rawFlights.clear();
    filterCatalogFlight?.controller.abort(); filterCatalogFlight = undefined;
    for (const flight of catalogFlights.values()) flight.controller.abort();
    catalogFlights.clear();
    for (const flight of assignmentFlights.values()) flight.controller.abort();
    assignmentFlights.clear();
    assignmentCandidates.clear();
    clientSearchResults.clear();
    leads = undefined; rawPages.clear(); filterCatalog = undefined; pages.clear();
    queryResults.clear(); queryPages.clear(); catalogs.clear();
  };
  const prepare = () => {
    if (scope !== deps.scope()) { clear(); scope = deps.scope(); }
    return { scope, generation };
  };
  const guard = (signal: AbortSignal | undefined, owner: Owner) => {
    check(signal, owner.scope, deps.scope);
    if (owner.generation !== generation) throw cancelled();
  };
  const joinFlight = <T,>(flight: SharedFlight<T>, signal: AbortSignal | undefined, owner: Owner) => {
    const consumer = Symbol();
    flight.consumers.add(consumer);
    return new Promise<T>((resolve, reject) => {
      const cleanup = () => { signal?.removeEventListener('abort', cancel); flight.consumers.delete(consumer); };
      const cancel = () => {
        cleanup();
        if (!flight.consumers.size) flight.controller.abort();
        reject(cancelled());
      };
      signal?.addEventListener('abort', cancel, { once: true });
      flight.promise.then(result => {
        cleanup();
        try { guard(signal, owner); resolve(result); } catch (error) { reject(error); }
      }, error => { cleanup(); reject(error); });
    });
  };
  const raw = (page: number, signal: AbortSignal | undefined, owner: Owner): Promise<ClientPage> => {
    guard(signal, owner);
    const cached = rawPages.get(page);
    if (cached) return Promise.resolve(cached);
    let flight = rawFlights.get(page);
    if (!flight || flight.controller.signal.aborted) {
      const controller = new AbortController();
      const next: SharedFlight<ClientPage> = { controller, consumers: new Set(), promise: Promise.resolve({}) };
      next.promise = deps.fetchClients(page, VERIFIED_PAGE_SIZE, controller.signal).then(result => {
        guard(controller.signal, owner);
        rawPages.set(page, result);
        if (rawPages.size > 12) {
          const oldest = [...rawPages.keys()].find(key => key !== 0 && key !== page);
          if (oldest !== undefined) rawPages.delete(oldest);
        }
        return result;
      }).finally(() => { if (rawFlights.get(page) === next) rawFlights.delete(page); });
      flight = next; rawFlights.set(page, flight);
    }
    return joinFlight(flight, signal, owner);
  };
  const leadRows = (signal: AbortSignal | undefined, owner: Owner): Promise<MeetingResponse[]> => {
    guard(signal, owner);
    if (leads) return Promise.resolve(leads);
    if (!leadFlight || leadFlight.controller.signal.aborted) {
      const controller = new AbortController();
      const next: SharedFlight<MeetingResponse[]> = { controller, consumers: new Set(), promise: Promise.resolve([]) };
      next.promise = deps.fetchLeads(controller.signal).then(result => {
        guard(controller.signal, owner); leads = result; return result;
      }).finally(() => { if (leadFlight === next) leadFlight = undefined; });
      leadFlight = next;
    }
    return joinFlight(leadFlight, signal, owner);
  };
  const leadPage = (page: number, signal: AbortSignal | undefined, owner: Owner): Promise<LeadPage> => {
    guard(signal, owner);
    const cached = leadPages.get(page);
    if (cached) return Promise.resolve(cached);
    let flight = leadPageFlights.get(page);
    if (!flight || flight.controller.signal.aborted) {
      if (!deps.fetchLeadPage) throw new Error('Paged verified lead search is unavailable.');
      const controller = new AbortController();
      const next: SharedFlight<LeadPage> = { controller, consumers: new Set(), promise: Promise.resolve({}) };
      next.promise = deps.fetchLeadPage(page, VERIFIED_PAGE_SIZE, controller.signal).then(result => {
        guard(controller.signal, owner); leadPages.set(page, result);
        if (leadPages.size > 12) {
          const oldest = [...leadPages.keys()].find(key => key !== 0 && key !== page);
          if (oldest !== undefined) leadPages.delete(oldest);
        }
        return result;
      }).finally(() => { if (leadPageFlights.get(page) === next) leadPageFlights.delete(page); });
      flight = next; leadPageFlights.set(page, flight);
    }
    return joinFlight(flight, signal, owner);
  };
  const unique = (records: MeetingResponse[]) => [...new Map(records.map((record, index) =>
    [`${record.isClientMeeting ? 'client' : 'lead'}:${record.meetingCode ?? record.id ?? `row-${index}`}`, record])).values()];
  const verifiedClientFilterRecord = (entry: ClientMeetingVerificationResponse): MeetingResponse | null => {
    if (entry.verificationStatus && entry.verificationStatus !== 'VERIFIED') return null;
    const meetingCode = entry.meetingCode?.trim();
    if (!meetingCode) return null;
    return {
      id: entry.clientId,
      ...clientVerificationAnswers(entry),
      meetingCode,
      meetingNumber: entry.meetingNumber,
      meetingTitle: 'Client Meeting',
      meetingDate: entry.meetingDate,
      nextMeetingDate: Object.prototype.hasOwnProperty.call(entry, 'nextFollowupDate') ? entry.nextFollowupDate : entry.nextPlanDate,
      nextFollowupDate: entry.nextFollowupDate,
      clientId: entry.clientId,
      clientCode: entry.clientCode,
      clientName: entry.clientName,
      mobileNumber: entry.clientMobileNumber ?? entry.mobileNumber,
      employeeCode: entry.assignedEmployeeCode,
      employeeName: entry.assignedEmployeeName,
      assignedEmployeeName: entry.assignedEmployeeName,
      employeeRole: entry.employeeRole,
      assignedEmployeeRole: entry.employeeRole,
      meetingConducted: entry.meetingConducted,
      aloneWith: entry.aloneWith ?? entry.meetingWith,
      verifiedBy: entry.verifiedBy,
      meetingVerificationDate: entry.verifiedAt,
      verificationStatus: 'VERIFIED',
      isClientMeeting: true,
    };
  };
  const getFilterCatalog = (signal: AbortSignal | undefined, owner: Owner): Promise<MeetingResponse[]> => {
    guard(signal, owner);
    if (filterCatalog) return Promise.resolve(filterCatalog);
    if (!filterCatalogFlight || filterCatalogFlight.controller.signal.aborted) {
      const controller = new AbortController();
      const next: SharedFlight<MeetingResponse[]> = { controller, consumers: new Set(), promise: Promise.resolve([]) };
      next.promise = (async () => {
        const [allLeads, first] = await Promise.all([
          leadRows(controller.signal, owner),
          deps.fetchClients(0, FILTER_CATALOG_PAGE_SIZE, controller.signal),
        ]);
        guard(controller.signal, owner);
        const totalPages = Math.max(1, first.totalPages
          ?? (first.totalElements == null ? 1 : Math.ceil(first.totalElements / FILTER_CATALOG_PAGE_SIZE)));
        const clientPages = new Array<ClientPage>(totalPages);
        clientPages[0] = first;
        let nextPage = 1, failed = false;
        await Promise.all(Array.from({ length: Math.min(3, totalPages - 1) }, async () => {
          while (!failed && nextPage < totalPages) {
            const page = nextPage++;
            try {
              clientPages[page] = await deps.fetchClients(page, FILTER_CATALOG_PAGE_SIZE, controller.signal);
              guard(controller.signal, owner);
            } catch (error) {
              failed = true;
              throw error;
            }
          }
        }));
        guard(controller.signal, owner);
        const leadsOnly = allLeads.filter(record => !record.verificationStatus || record.verificationStatus === 'VERIFIED');
        const clients = clientPages.flatMap(response => response.content ?? [])
          .map(verifiedClientFilterRecord)
          .filter((record): record is MeetingResponse => record !== null);
        return unique([...leadsOnly, ...clients]);
      })().then(records => {
        guard(controller.signal, owner);
        filterCatalog = records;
        return records;
      }).finally(() => { if (filterCatalogFlight === next) filterCatalogFlight = undefined; });
      filterCatalogFlight = next;
    }
    return joinFlight(filterCatalogFlight, signal, owner);
  };
  const fetchCatalog = async (signal: AbortSignal, owner: Owner, clientsOnly: boolean) => {
    const [allLeads, first] = await Promise.all([
      clientsOnly ? Promise.resolve([] as MeetingResponse[]) : leadRows(signal, owner),
      raw(0, signal, owner),
    ]);
    guard(signal, owner);
    const totalPages = Math.max(1, first.totalPages ?? (first.totalElements == null ? 1 : Math.ceil(first.totalElements / VERIFIED_PAGE_SIZE)));
    const clientPages = new Array<ClientPage>(totalPages);
    clientPages[0] = first;
    let nextPage = 1;
    await Promise.all(Array.from({ length: Math.min(3, totalPages - 1) }, async () => {
      while (nextPage < totalPages) {
        const page = nextPage++;
        clientPages[page] = await raw(page, signal, owner);
      }
    }));
    const clients: MeetingResponse[] = [];
    const profileRequests = new Map<string, Promise<ClientProfileResponse | null>>();
    for (const response of clientPages) {
      const entries = response.content ?? [];
      for (let offset = 0; offset < entries.length; offset += 20) {
        guard(signal, owner);
        clients.push(...await deps.hydrate(entries.slice(offset, offset + 20), signal, profileRequests));
      }
    }
    guard(signal, owner);
    return unique([...allLeads, ...clients]);
  };
  const getCatalog = async (signal?: AbortSignal, clientsOnly = false): Promise<MeetingResponse[]> => {
    const owner = prepare(); guard(signal, owner);
    const key = clientsOnly ? 'clients' : 'all';
    const cached = catalogs.get(key) ?? (clientsOnly ? catalogs.get('all')?.filter(record => record.isClientMeeting) : undefined);
    if (cached) return cached;
    let flight = catalogFlights.get(key);
    if (!flight || flight.controller.signal.aborted) {
      const controller = new AbortController();
      const next: SharedFlight<MeetingResponse[]> = { controller, consumers: new Set(), promise: Promise.resolve([]) };
      next.promise = fetchCatalog(controller.signal, owner, clientsOnly).then(records => {
        guard(controller.signal, owner); catalogs.set(key, records); return records;
      }).finally(() => { if (catalogFlights.get(key) === next) catalogFlights.delete(key); });
      flight = next; catalogFlights.set(key, flight);
    }
    return joinFlight(flight, signal, owner);
  };
  const loadAll = (signal?: AbortSignal, clientsOnly = false) => getCatalog(signal, clientsOnly);
  const rememberQuery = (key: string, records: MeetingResponse[]) => {
    if (!queryResults.has(key) && queryResults.size >= 12) {
      const oldest = queryResults.keys().next().value as string | undefined;
      if (oldest !== undefined) {
        queryResults.delete(oldest);
        for (const pageKey of queryPages.keys()) if (pageKey.startsWith(`${oldest}\u0000`)) queryPages.delete(pageKey);
      }
    }
    queryResults.set(key, records);
  };
  const rememberClientSearch = (key: string, records: MeetingResponse[]) => {
    if (!clientSearchResults.has(key) && clientSearchResults.size >= 12) {
      const oldest = clientSearchResults.keys().next().value as string | undefined;
      if (oldest !== undefined) clientSearchResults.delete(oldest);
    }
    clientSearchResults.set(key, records);
  };
  const clientSearchKey = (filter: { search?: string; clientFilters?: MeetingColumnFilter }) => {
    const filters = filter.clientFilters ?? {};
    return JSON.stringify({
      keyword: filter.search?.trim() ?? '',
      clientName: filters.clientName ?? '',
      employeeName: filters.employeeName ?? '',
      employeeRole: filters.employeeRole ?? '',
      meetingDate: filters.meetingDate?.startsWith('range:') ? filters.meetingDate : '',
    });
  };
  // Assigned To stores display names. Search both meeting sources for the
  // selected names, then collect their union before slicing the existing pages.
  const assignedMatches = (filter: {
    key: string; search?: string; clientFilters?: MeetingColumnFilter;
    matches: (records: MeetingResponse[]) => MeetingResponse[];
  }, signal: AbortSignal | undefined, owner: Owner) => {
    guard(signal, owner);
    const names = [...new Set(filter.clientFilters!.employeeName!.split('|').map(name => name.trim()).filter(Boolean))];
    const keyword = filter.search?.trim() ?? '';
    const meetingDate = filter.clientFilters?.meetingDate;
    // Keep the complete selected-employee candidates. Changing Joined With,
    // Conducted, type, role or next-plan filters only needs a local pass.
    const candidateKey = JSON.stringify([keyword, [...names].sort(), meetingDate ?? '']);
    const select = (records: MeetingResponse[]) => {
      guard(signal, owner);
      const matching = unique(filter.matches(records));
      rememberQuery(filter.key, matching);
      return matching;
    };
    const cached = assignmentCandidates.get(candidateKey)
      ?? (meetingDate ? assignmentCandidates.get(JSON.stringify([keyword, [...names].sort(), ''])) : undefined);
    if (cached) return Promise.resolve(select(cached));
    let flight = assignmentFlights.get(candidateKey);
    if (!flight || flight.controller.signal.aborted) {
      const controller = new AbortController();
      const next: SharedFlight<MeetingResponse[]> = { controller, consumers: new Set(), promise: Promise.resolve([]) };
      const filters: MeetingColumnFilter = { employeeName: names.join('|'), ...(meetingDate ? { meetingDate } : {}) };
      next.promise = Promise.resolve().then(async () => {
        guard(controller.signal, owner);
        if (!deps.searchLeads || !deps.searchClients) throw new Error('Assigned employee search is unavailable.');
        const [leadMatches, clientMatches] = await Promise.all([
          deps.searchLeads({ salesPersonNames: names, ...(keyword ? { keyword } : {}), ...(meetingDate ? { meetingDate } : {}) }, controller.signal, leads),
          deps.searchClients(keyword, filters, controller.signal),
        ]);
        guard(controller.signal, owner);
        const records = unique([
          ...leadMatches.map(record => ({ ...record, isClientMeeting: false, backendMatchedKeyword: keyword })),
          ...clientMatches.map(record => ({ ...record, isClientMeeting: true, backendMatchedKeyword: keyword })),
        ]);
        if (assignmentCandidates.size >= 12) assignmentCandidates.delete(assignmentCandidates.keys().next().value!);
        assignmentCandidates.set(candidateKey, records);
        return records;
      }).catch(error => { controller.abort(); throw error; })
        .finally(() => { if (assignmentFlights.get(candidateKey) === next) assignmentFlights.delete(candidateKey); });
      flight = next; assignmentFlights.set(candidateKey, flight);
    }
    return joinFlight(flight, signal, owner).then(select);
  };
  const getPagedPage = async (page: number, signal: AbortSignal | undefined, owner: Owner,
    onRecords: (result: VerifiedPage) => void): Promise<VerifiedPage> => {
    const firstLeadRequest = leadPage(0, signal, owner);
    const firstClientRequest = raw(0, signal, owner);
    // Observe both immediately, even when one rejects before the other settles.
    // Keep the original promises so their errors still propagate to the caller.
    void firstLeadRequest.catch(() => undefined);
    void firstClientRequest.catch(() => undefined);
    const firstLead = await firstLeadRequest;
    guard(signal, owner);
    const totalLeadPages = Math.max(1, firstLead.totalPages
      ?? (firstLead.totalElements == null ? 1 : Math.ceil(firstLead.totalElements / VERIFIED_PAGE_SIZE)));
    const estimatedLeadTotal = firstLead.totalElements
      ?? (totalLeadPages === 1 ? firstLead.content?.length ?? 0 : totalLeadPages * VERIFIED_PAGE_SIZE);
    const exactLeadTotal = firstLead.totalElements != null
      ? Promise.resolve(firstLead.totalElements)
      : totalLeadPages === 1
        ? Promise.resolve(firstLead.content?.length ?? 0)
        : leadPage(totalLeadPages - 1, signal, owner).then(last =>
          (totalLeadPages - 1) * VERIFIED_PAGE_SIZE + (last.content?.length ?? 0));
    void exactLeadTotal.catch(() => undefined);

    const verifiedLeadEntries = (entries: MeetingResponse[] = []) =>
      entries.filter(record => !record.verificationStatus || record.verificationStatus === 'VERIFIED');
    const initialLeadRecords = verifiedLeadEntries(firstLead.content).slice(0, VERIFIED_PAGE_SIZE);
    if (page === 0 && initialLeadRecords.length) {
      onRecords({ records: initialLeadRecords, total: estimatedLeadTotal });
    }
    const firstClient = await firstClientRequest;
    guard(signal, owner);
    const totalClientPages = Math.max(1, firstClient.totalPages
      ?? (firstClient.totalElements == null ? 1 : Math.ceil(firstClient.totalElements / VERIFIED_PAGE_SIZE)));
    const exactClientTotal = firstClient.totalElements != null
      ? Promise.resolve(firstClient.totalElements)
      : totalClientPages === 1
        ? Promise.resolve(firstClient.content?.length ?? 0)
        : raw(totalClientPages - 1, signal, owner).then(last =>
          (totalClientPages - 1) * VERIFIED_PAGE_SIZE + (last.content?.length ?? 0));
    void exactLeadTotal.catch(() => undefined);
    void exactClientTotal.catch(() => undefined);

    const leadTotal = await exactLeadTotal;
    const authoritativeTotal = leadTotal + await exactClientTotal;
    guard(signal, owner);
    const start = page * VERIFIED_PAGE_SIZE;
    const leadCount = Math.max(0, Math.min(VERIFIED_PAGE_SIZE, leadTotal - start));
    const records: MeetingResponse[] = [];
    let leadCursor = start, leadRemaining = leadCount;
    while (leadRemaining > 0) {
      guard(signal, owner);
      const index = Math.floor(leadCursor / VERIFIED_PAGE_SIZE);
      const offset = leadCursor % VERIFIED_PAGE_SIZE;
      const response = index === 0 ? firstLead : await leadPage(index, signal, owner);
      const entries = (response.content ?? []).slice(offset, offset + leadRemaining);
      if (!entries.length) break;
      records.push(...verifiedLeadEntries(entries));
      leadCursor += entries.length;
      leadRemaining -= entries.length;
    }

    let remaining = VERIFIED_PAGE_SIZE - records.length;
    let clientCursor = Math.max(0, start - leadTotal);
    const profileRequests = new Map<string, Promise<ClientProfileResponse | null>>();
    while (remaining > 0 && clientCursor < totalClientPages * VERIFIED_PAGE_SIZE) {
      guard(signal, owner);
      const index = Math.floor(clientCursor / VERIFIED_PAGE_SIZE);
      const offset = clientCursor % VERIFIED_PAGE_SIZE;
      const response = index === 0 ? firstClient : await raw(index, signal, owner);
      const requested = Math.min(remaining, VERIFIED_PAGE_SIZE - offset);
      const entries = (response.content ?? []).slice(offset, offset + requested);
      if (!entries.length) break;
      const ready = new Array<MeetingResponse[] | undefined>(entries.length);
      let next = 0, published = 0, failed = false;
      await Promise.all(Array.from({ length: Math.min(3, entries.length) }, async () => {
        while (!failed && next < entries.length) {
          const entryIndex = next++;
          try {
            guard(signal, owner);
            ready[entryIndex] = await deps.hydrate([entries[entryIndex]], signal, profileRequests);
            guard(signal, owner);
            if (failed) return;
            const previous = published;
            while (published < ready.length && ready[published] !== undefined) {
              records.push(...ready[published]!);
              published++;
            }
            if (published !== previous) onRecords({ records: [...records], total: authoritativeTotal });
          } catch (error) { failed = true; throw error; }
        }
      }));
      clientCursor += entries.length;
      remaining -= entries.length;
      if (entries.length < requested) break;
    }

    const [exactLeads, exactClients] = await Promise.all([exactLeadTotal, exactClientTotal]);
    guard(signal, owner);
    const result = { records: records.slice(0, VERIFIED_PAGE_SIZE), total: exactLeads + exactClients };
    if (result.records.length || result.total === 0) onRecords(result);
    pages.set(page, result);
    if (pages.size > 10) pages.delete(pages.keys().next().value!);
    return result;
  };
  const getPage = async (page: number, signal?: AbortSignal, onRecords: (result: VerifiedPage) => void = () => undefined,
    filter?: {
      clientFilters?: MeetingColumnFilter;
      key: string;
      search?: string;
      leadQuery?: VerifiedLeadQuery;
      requiresFullRecords?: boolean;
      hydrateSearchPage?: boolean;
      matches: (records: MeetingResponse[]) => MeetingResponse[];
    }): Promise<VerifiedPage> => {
    const owner = prepare(); guard(signal, owner);
    if (filter) {
      const queryPageKey = `${filter.key}\u0000${page}`;
      const cachedPage = queryPages.get(queryPageKey);
      if (cachedPage) return cachedPage;
      let matching = queryResults.get(filter.key);
      if (!matching && filter.clientFilters?.employeeName?.split('|').some(name => name.trim())) {
        matching = await assignedMatches(filter, signal, owner);
      }
      if (!matching) {
        const hasAssignmentFilter = Boolean(filter.clientFilters?.employeeName?.trim() || filter.clientFilters?.employeeRole?.trim());
        const serverLeadSearch = filter.leadQuery && deps.searchLeads;
        const indexedSearch = Boolean(filter.search?.trim() && !filter.requiresFullRecords && deps.searchRecords);
        const getClientCandidates = async () => {
          if (!deps.searchClients) return indexedSearch ? deps.searchRecords!(filter.search!, signal) : getCatalog(signal, true);
          const key = clientSearchKey(filter);
          let records = clientSearchResults.get(key);
          if (!records) {
            records = await deps.searchClients(filter.search ?? '', filter.clientFilters ?? {}, signal);
            guard(signal, owner);
            rememberClientSearch(key, records);
          }
          return records.map(row => ({ ...row, backendMatchedKeyword: filter.search }));
        };
        const candidates = hasAssignmentFilter
          ? await getFilterCatalog(signal, owner)
          : deps.searchClients || serverLeadSearch || indexedSearch
          ? (await Promise.all([
            serverLeadSearch ? deps.searchLeads!(filter.leadQuery!, signal, leads).then(rows => rows.map(row => ({ ...row, backendMatchedKeyword: filter.leadQuery!.keyword }))) : leadRows(signal, owner),
            getClientCandidates(),
          ])).flat()
          : await getCatalog(signal);
        matching = unique(filter.matches(candidates)); guard(signal, owner);
        rememberQuery(filter.key, matching);
      }
      let records = matching.slice(page * VERIFIED_PAGE_SIZE, (page + 1) * VERIFIED_PAGE_SIZE);
      if (filter.hydrateSearchPage && deps.hydrateSearchPage && records.length) {
        records = await deps.hydrateSearchPage(records, signal);
        guard(signal, owner);
      }
      const result = { records, total: matching.length };
      queryPages.set(queryPageKey, result);
      return result;
    }
    const cached = pages.get(page);
    if (cached) return cached;
    if (deps.fetchLeadPage) return getPagedPage(page, signal, owner, onRecords);

    let resolvedLeads: MeetingResponse[] | undefined;
    const leadsPromise = leadRows(signal, owner).then(records => { resolvedLeads = records; return records; });
    void leadsPromise.catch(() => undefined);
    const first = await raw(0, signal, owner);
    guard(signal, owner);
    const totalClientPages = Math.max(1, first.totalPages ?? (first.totalElements == null ? 1 : Math.ceil(first.totalElements / VERIFIED_PAGE_SIZE)));
    const estimatedClientTotal = first.totalElements ?? (totalClientPages === 1 ? first.content?.length ?? 0 : totalClientPages * VERIFIED_PAGE_SIZE);
    const exactClientTotal = first.totalElements != null
      ? Promise.resolve(first.totalElements)
      : totalClientPages === 1
        ? Promise.resolve(first.content?.length ?? 0)
        : raw(totalClientPages - 1, signal, owner).then(last => (totalClientPages - 1) * VERIFIED_PAGE_SIZE + (last.content?.length ?? 0));
    void exactClientTotal.catch(() => undefined);
    const previewEntries: ClientMeetingVerificationResponse[] = [];
    if (page === 0) {
      for (const entry of (first.content ?? []).slice(0, 20)) {
        if (!deps.canRenderPreview?.(entry)) break;
        previewEntries.push(entry);
      }
    }
    const previewRecords = new Map<string, MeetingResponse>();
    let previewPromise: Promise<void> | undefined;
    if (resolvedLeads === undefined && previewEntries.length) {
      previewPromise = deps.hydrate(previewEntries, signal, new Map()).then(records => {
        guard(signal, owner);
        for (const record of records) if (record.meetingCode) previewRecords.set(record.meetingCode, record);
        if (resolvedLeads === undefined && records.length) onRecords({ records, total: records.length });
      });
    }
    const allLeads = await leadsPromise;
    guard(signal, owner);
    await previewPromise;
    let total = allLeads.length + estimatedClientTotal;
    const start = page * VERIFIED_PAGE_SIZE;
    const records = allLeads.slice(start, start + VERIFIED_PAGE_SIZE);
    if (records.length) onRecords({ records: [...records], total });
    const clientStart = Math.max(0, start - allLeads.length);
    let remaining = VERIFIED_PAGE_SIZE - records.length, cursor = clientStart;
    const profileRequests = new Map<string, Promise<ClientProfileResponse | null>>();
    while (remaining > 0 && cursor < totalClientPages * VERIFIED_PAGE_SIZE) {
      guard(signal, owner);
      const index = Math.floor(cursor / VERIFIED_PAGE_SIZE), offset = cursor % VERIFIED_PAGE_SIZE;
      const response = await raw(index, signal, owner);
      const requested = Math.min(remaining, VERIFIED_PAGE_SIZE - offset);
      const entries = (response.content ?? []).slice(offset, offset + requested);
      if (!entries.length) break;
      const ready = new Array<MeetingResponse[] | undefined>(entries.length);
      let next = 0, published = 0, failed = false;
      await Promise.all(Array.from({ length: Math.min(3, entries.length) }, async () => {
        while (!failed && next < entries.length) {
          const entryIndex = next++;
          try {
            guard(signal, owner);
            const preview = previewRecords.get(entries[entryIndex].meetingCode ?? '');
            ready[entryIndex] = preview ? [preview] : await deps.hydrate([entries[entryIndex]], signal, profileRequests);
            guard(signal, owner);
            if (failed) return;
            const previous = published;
            while (published < ready.length && ready[published] !== undefined) {
              for (const record of ready[published]!) {
                const existing = record.meetingCode ? records.findIndex(row => row.meetingCode === record.meetingCode) : -1;
                if (existing >= 0) records[existing] = record; else records.push(record);
              }
              published++;
            }
            if (published !== previous) onRecords({ records: [...records], total });
          } catch (error) { failed = true; throw error; }
        }
      }));
      cursor += entries.length; remaining -= entries.length;
      if (entries.length < requested) break;
    }
    const clientTotal = await exactClientTotal;
    guard(signal, owner);
    total = allLeads.length + clientTotal;
    const result = { records: records.slice(0, VERIFIED_PAGE_SIZE), total };
    if (result.records.length || total === 0) onRecords(result);
    pages.set(page, result);
    if (pages.size > 10) pages.delete(pages.keys().next().value!);
    return result;
  };
  return {
    getPage,
    loadAll,
    getCatalog,
    getFilterCatalog: (signal?: AbortSignal) => getFilterCatalog(signal, prepare()),
    clear,
  };
};
