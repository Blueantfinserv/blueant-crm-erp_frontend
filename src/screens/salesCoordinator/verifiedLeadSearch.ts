import type { LocalTime,MeetingResponse,MeetingSearchRequest,MeetingSummary,PageResponse } from '../../types/meeting';

export type VerifiedLeadQuery = { keyword?: string; salesPersonNames?: string[]; meetingDate?: string };
type DetailReader = (code: string, signal?: AbortSignal) => Promise<MeetingResponse | undefined>;
type Dependencies = {
  search: (body: MeetingSearchRequest, page: number, size: number, signal?: AbortSignal) => Promise<PageResponse<MeetingSummary>>;
  searchByDate?: (date: string, signal?: AbortSignal) => Promise<MeetingResponse[]>;
  verified?: (signal?: AbortSignal) => Promise<MeetingResponse[]>;
  scope: () => string;
};
const SEARCH_PAGE_SIZE = 100;
const abort = () => Object.assign(new Error('Request cancelled.'), { name: 'AbortError' });
type PlanDateFields = { nextPlanDate?: string; nextFollowupDate?: string };
type Detail = MeetingResponse & PlanDateFields & {
  verifiedAt?: string;
  verification?: Partial<Omit<MeetingResponse, 'meetingTiming'>> & PlanDateFields & { verifiedAt?: string; meetingTiming?: string | LocalTime };
};
const normalizeJoinedAnswer = (value?: string) => {
  const normalized = value?.trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (normalized === 'SELF' || normalized === 'ALONE') return 'SELF';
  if (['SOMEONE', 'SOMEONE_ELSE', 'WITH_SOMEONE'].includes(normalized ?? '')) return 'SOMEONE';
  return value;
};
const readPlanDate = (record: PlanDateFields & { nextMeetingDate?: string }) => {
  for (const key of ['nextMeetingDate', 'nextPlanDate', 'nextFollowupDate'] as const) {
    if (Object.prototype.hasOwnProperty.call(record, key) && record[key] !== undefined) return { found: true, value: record[key] };
  }
  return { found: false, value: undefined };
};
export const normalizeLeadMeetingFields = (value: MeetingResponse): MeetingResponse => {
  const detail = value as Detail, verification = detail.verification;
  const date = readPlanDate(detail);
  const verificationDate = verification ? readPlanDate(verification) : { found: false, value: undefined };
  const nextPlan = date.found ? date : verificationDate;
  const aloneWith = normalizeJoinedAnswer(
    verification?.aloneWith ?? verification?.meetingWith ?? detail.aloneWith ?? detail.meetingWith,
  );
  return {
    ...detail,
    ...(nextPlan.found ? { nextMeetingDate: nextPlan.value } : {}),
    ...(aloneWith !== undefined ? { aloneWith } : {}),
  };
};
export const normalizeVerifiedLeadRecord = (value: MeetingResponse): MeetingResponse => {
  const detail = value as Detail, verification = detail.verification;
  if (verification?.meetingCode && detail.meetingCode && verification.meetingCode !== detail.meetingCode
    || verification?.leadCode && detail.leadCode && verification.leadCode !== detail.leadCode
    || verification?.leadId != null && detail.leadId != null && verification.leadId !== detail.leadId) throw new Error('Lead verification identity mismatch.');
  const answers = Object.fromEntries(['aloneWith', 'personName', 'position', 'ageGroup', 'existingSip', 'profession', 'professionDetail', 'bestTimeForMeeting', 'meetingWith']
    .flatMap(key => verification && verification[key as keyof typeof verification] !== undefined ? [[key, verification[key as keyof typeof verification]]] : []));
  const timing = verification?.meetingTiming ?? detail.meetingTiming;
  const meetingTiming = typeof timing === 'object' && timing.hour != null
    ? [timing.hour, timing.minute ?? 0, timing.second ?? 0].map(part => String(part).padStart(2, '0')).join(':') : timing;
  const normalized = normalizeLeadMeetingFields(value);
  return { ...normalized, ...answers,
    leadStatus: detail.leadStatus ?? verification?.leadStatus,
    ...(typeof meetingTiming === 'string' ? { meetingTiming } : {}),
    employeeName: detail.employeeName ?? detail.assignedEmployeeFullName ?? detail.assignedEmployeeName,
    aloneWith: normalizeJoinedAnswer(
      verification?.aloneWith ?? verification?.meetingWith ?? normalized.aloneWith ?? normalized.meetingWith,
    ),
    verificationStatus: verification?.verificationStatus ?? detail.verificationStatus,
    verifiedBy: verification?.verifiedBy ?? detail.verifiedBy,
    meetingVerificationDate: verification?.verifiedAt ?? detail.verifiedAt ?? detail.meetingVerificationDate,
  };
};
const batch = async <T,>(jobs: (() => Promise<T>)[]) => {
  let next = 0, failed = false; const results = new Array<T>(jobs.length);
  await Promise.all(Array.from({ length: Math.min(3, jobs.length) }, async () => {
    while (!failed && next < jobs.length) { const index = next++; try { results[index] = await jobs[index](); } catch (error) { failed = true; throw error; } }
  }));
  return results;
};

// Read only the selected verified prospect when its Details popup is opened.
// This is independent of list hydration, history scanning and autofill.
export const loadVerifiedLeadDetails = async (
  selected: MeetingResponse,
  read: DetailReader,
  signal?: AbortSignal,
): Promise<MeetingResponse> => {
  if (signal?.aborted) throw abort();
  if (!selected.meetingCode || selected.isClientMeeting) throw new Error('Lead meeting identity is unavailable.');
  const detail = await read(selected.meetingCode, signal);
  if (signal?.aborted) throw abort();
  if (!detail) throw new Error('Lead meeting details are unavailable.');
  if (detail.meetingCode !== selected.meetingCode
    || selected.leadId != null && detail.leadId != null && selected.leadId !== detail.leadId
    || selected.leadCode && detail.leadCode && selected.leadCode !== detail.leadCode
    || detail.isClientMeeting) throw new Error('Lead meeting identity mismatch.');
  const normalized = normalizeVerifiedLeadRecord(detail);
  return { ...selected, ...Object.fromEntries(Object.entries(normalized).filter(([, value]) => value !== undefined)), isClientMeeting: false };
};

export const createVerifiedLeadSearch = (deps: Dependencies) => {
  let generation = 0, cacheScope = deps.scope();
  const clear = () => { generation++; cacheScope = deps.scope(); };
  const search = async (query: VerifiedLeadQuery, signal?: AbortSignal, known: readonly MeetingResponse[] = []): Promise<MeetingResponse[]> => {
    if (cacheScope !== deps.scope()) clear();
    const scope = deps.scope(), current = generation;
    const check = () => { if (signal?.aborted || current !== generation || scope !== deps.scope()) throw abort(); };
    check();
    const [fromDate = '', toDate = ''] = query.meetingDate?.startsWith('range:')
      ? query.meetingDate.slice(6).split(',')
      : query.meetingDate ? [query.meetingDate, query.meetingDate] : [];
    if (fromDate && fromDate === toDate && deps.searchByDate) {
      const rows = await deps.searchByDate(fromDate, signal);
      check();
      if (!Array.isArray(rows)) throw new Error('Lead meeting date search response is incomplete.');
      const statusOf = (record: MeetingResponse) => (record as Detail).verification?.verificationStatus ?? record.verificationStatus;
      let verifiedByCode = new Map<string, MeetingResponse>();
      if (rows.some(record => statusOf(record) == null)) {
        // /by-date may omit PC verification fields. Establish verification by
        // membership in the existing VERIFIED list, never by meeting completion.
        let verified: MeetingResponse[];
        if (deps.verified) {
          verified = await deps.verified(signal);
        } else {
          const body: MeetingSearchRequest = { verificationStatus: 'VERIFIED' };
          const first = await deps.search(body, 0, SEARCH_PAGE_SIZE, signal);
          check();
          if (!Array.isArray(first.content)) throw new Error('Verified lead list is incomplete.');
          const remaining = await batch(Array.from({ length: Math.max(0, (first.totalPages ?? 1) - 1) }, (_, index) => async () => {
            check();
            const page = await deps.search(body, index + 1, SEARCH_PAGE_SIZE, signal);
            check();
            if (!Array.isArray(page.content)) throw new Error('Verified lead list page is incomplete.');
            return page.content;
          }));
          verified = [...first.content, ...remaining.flat()];
        }
        check();
        if (!Array.isArray(verified)) throw new Error('Verified lead list is incomplete.');
        verifiedByCode = new Map(verified.filter(record => record.meetingCode && !record.isClientMeeting
          && (statusOf(record) == null || statusOf(record) === 'VERIFIED')).map(record => [record.meetingCode!, record]));
      }
      const records = rows.filter(record => {
        if (!record.meetingCode) throw new Error('Lead meeting identity is missing.');
        const status = statusOf(record);
        if (status != null) return status === 'VERIFIED';
        const verified = verifiedByCode.get(record.meetingCode);
        if (!verified) return false;
        if (record.leadId != null && verified.leadId != null && record.leadId !== verified.leadId
          || record.leadCode && verified.leadCode && record.leadCode !== verified.leadCode) {
          throw new Error('Lead verification identity mismatch.');
        }
        return true;
      }).map(record => ({ ...normalizeVerifiedLeadRecord(record), verificationStatus: 'VERIFIED' as const, isClientMeeting: false }));
      const order = new Map(known.map((record, index) => [record.meetingCode, index]));
      return [...new Map(records.map(record => [record.meetingCode, record])).values()]
        .sort((a, b) => (order.get(a.meetingCode) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.meetingCode) ?? Number.MAX_SAFE_INTEGER));
    }
    const names = [...new Set((query.salesPersonNames ?? []).map(name => name.trim()).filter(Boolean))];
    // Query once by first name; the caller applies the exact selected-name filter to candidates.
    const searchNames = names.length
      ? [...new Set(names.map(name => name.split(/\s+/)[0]).filter(Boolean))]
      : [undefined];
    const bodies: MeetingSearchRequest[] = searchNames.map(name => ({
      verificationStatus: 'VERIFIED', ...(query.keyword?.trim() ? { keyword: query.keyword.trim() } : {}), ...(name ? { salesPersonName: name } : {}),
    }));
    const firstPages = await batch(bodies.map(body => async () => {
      check();
      const result = await deps.search(body, 0, SEARCH_PAGE_SIZE, signal);
      check();
      if (!Array.isArray(result.content)) throw new Error('Lead meeting search response is incomplete.');
      return { body, page: result };
    }));
    const remaining = await batch(firstPages.flatMap((first, bodyIndex) => Array.from({ length: Math.max(0, (first.page.totalPages ?? 1) - 1) }, (_, index) => async () => {
      check(); const page = await deps.search(first.body, index + 1, SEARCH_PAGE_SIZE, signal); check();
      if (!Array.isArray(page.content)) throw new Error('Lead meeting search page is incomplete.');
      return { bodyIndex, pageNumber: index + 1, page };
    })));
    const pages = firstPages.map((first, index) => [first.page, ...remaining.filter(item => item.bodyIndex === index).sort((a, b) => a.pageNumber - b.pageNumber).map(item => item.page)]
      .flatMap(page => page.content ?? []));
    check();
    const summaries = [...new Map(pages.flat().filter(record => !('verificationStatus' in record) || !record.verificationStatus || record.verificationStatus === 'VERIFIED')
      .map(record => { if (!record.meetingCode) throw new Error('Lead meeting identity is missing.'); return [record.meetingCode, record] as const; })).values()];
    // List/search must never fetch individual details, even for sparse summaries.
    // Full meeting data belongs exclusively to loadVerifiedLeadDetails on click.
    const records = summaries.map(normalizeVerifiedLeadRecord)
      .filter(record => !record.verificationStatus || record.verificationStatus === 'VERIFIED')
      .map(record => ({ ...record, verificationStatus: 'VERIFIED' as const, isClientMeeting: false }));
    check();
    const order = new Map(known.map((record, index) => [record.meetingCode, index]));
    return records.filter((record): record is NonNullable<typeof record> => record !== null)
      .sort((a, b) => (order.get(a.meetingCode) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.meetingCode) ?? Number.MAX_SAFE_INTEGER));
  };
  return { search, clear };
};
