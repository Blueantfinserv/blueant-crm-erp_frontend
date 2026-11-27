import type { LocalTime,MeetingResponse,MeetingSearchRequest,MeetingSummary,PageResponse } from '../../types/meeting';

export type VerifiedLeadQuery = { keyword?: string; salesPersonNames?: string[] };
type Dependencies = {
  search: (body: MeetingSearchRequest, page: number, size: number, signal?: AbortSignal) => Promise<PageResponse<MeetingSummary>>;
  detail: (code: string, signal?: AbortSignal) => Promise<MeetingResponse | undefined>;
  scope: () => string;
};
const abort = () => Object.assign(new Error('Request cancelled.'), { name: 'AbortError' });
const complete = (record: MeetingResponse) => Boolean(record.clientName && (record.employeeName || record.assignedEmployeeName))
  && ['mobileNumber', 'meetingDate', 'nextMeetingDate', 'meetingConducted', 'aloneWith', 'leadStatus', 'verifiedBy', 'meetingVerificationDate'].every(key => Object.prototype.hasOwnProperty.call(record, key) && record[key as keyof MeetingResponse] !== undefined)
  && (Object.prototype.hasOwnProperty.call(record, 'employeeCode') || Object.prototype.hasOwnProperty.call(record, 'employeeRole') || Object.prototype.hasOwnProperty.call(record, 'assignedEmployeeRole'));
type PlanDateFields = { nextPlanDate?: string; nextFollowupDate?: string };
type Detail = MeetingResponse & PlanDateFields & {
  verifiedAt?: string;
  verification?: Partial<Omit<MeetingResponse, 'meetingTiming'>> & PlanDateFields & { verifiedAt?: string; meetingTiming?: string | LocalTime };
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
  const aloneWith = verification?.aloneWith ?? detail.aloneWith ?? verification?.meetingWith ?? detail.meetingWith;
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
    ...(typeof meetingTiming === 'string' ? { meetingTiming } : {}),
    employeeName: detail.employeeName ?? detail.assignedEmployeeName,
    aloneWith: verification?.aloneWith ?? normalized.aloneWith ?? verification?.meetingWith ?? normalized.meetingWith,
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
  read: Dependencies['detail'],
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
  const details = new Map<string, MeetingResponse>();
  const clear = () => { generation++; details.clear(); cacheScope = deps.scope(); };
  const hydrateSummary = async (
    summary: MeetingResponse,
    signal: AbortSignal | undefined,
    check: () => void,
    knownByCode: ReadonlyMap<string | undefined, MeetingResponse>,
  ): Promise<MeetingResponse | null> => {
    check();
    const code = summary.meetingCode;
    if (!code) throw new Error('Lead meeting identity is missing.');
    const key = JSON.stringify(summary);
    let record = normalizeVerifiedLeadRecord(summary);
    if (!complete(record)) {
      const fetched = details.get(key), cached = knownByCode.get(code);
      if (fetched) record = fetched;
      else if (cached && complete(cached) && (!summary.updatedAt || summary.updatedAt === cached.updatedAt)) record = cached;
      else {
        const detail = await deps.detail(code, signal);
        if (!detail) throw new Error('Lead meeting details are unavailable.');
        record = normalizeVerifiedLeadRecord(detail);
      }
      check();
    }
    if (record.meetingCode && record.meetingCode !== code
      || record.leadId != null && summary.leadId != null && record.leadId !== summary.leadId
      || record.leadCode && summary.leadCode && record.leadCode !== summary.leadCode) {
      throw new Error('Lead meeting identity mismatch.');
    }
    if (record.verificationStatus && record.verificationStatus !== 'VERIFIED') return null;
    const merged = {
      ...record,
      ...Object.fromEntries(Object.entries(summary).filter(([, value]) => value !== undefined && value !== null)),
      employeeName: summary.assignedEmployeeName ?? record.employeeName ?? record.assignedEmployeeName,
      verificationStatus: 'VERIFIED' as const,
    };
    if (details.size >= 300) details.delete(details.keys().next().value!);
    details.set(key, merged);
    return merged;
  };
  const search = async (query: VerifiedLeadQuery, signal?: AbortSignal, known: readonly MeetingResponse[] = []): Promise<MeetingResponse[]> => {
    if (cacheScope !== deps.scope()) clear();
    const scope = deps.scope(), current = generation;
    const check = () => { if (signal?.aborted || current !== generation || scope !== deps.scope()) throw abort(); };
    check();
    const names = [...new Set((query.salesPersonNames ?? []).map(name => name.trim()).filter(Boolean))];
    const bodies: MeetingSearchRequest[] = (names.length ? names : [undefined]).map(name => ({
      verificationStatus: 'VERIFIED', ...(query.keyword?.trim() ? { keyword: query.keyword.trim() } : {}), ...(name ? { salesPersonName: name } : {}),
    }));
    const firstPages = await batch(bodies.map(body => async () => {
      check(); const page = await deps.search(body, 0, 100, signal); check();
      if (!Array.isArray(page.content)) throw new Error('Lead meeting search response is incomplete.');
      return page;
    }));
    const remaining = await batch(firstPages.flatMap((first, bodyIndex) => Array.from({ length: Math.max(0, (first.totalPages ?? 1) - 1) }, (_, index) => async () => {
      check(); const page = await deps.search(bodies[bodyIndex], index + 1, 100, signal); check();
      if (!Array.isArray(page.content)) throw new Error('Lead meeting search page is incomplete.');
      return { bodyIndex, pageNumber: index + 1, page };
    })));
    const pages = bodies.map((_, index) => [firstPages[index], ...remaining.filter(item => item.bodyIndex === index).sort((a, b) => a.pageNumber - b.pageNumber).map(item => item.page)]
      .flatMap(page => page.content ?? []));
    check();
    const summaries = [...new Map(pages.flat().filter(record => !('verificationStatus' in record) || !record.verificationStatus || record.verificationStatus === 'VERIFIED')
      .map(record => { if (!record.meetingCode) throw new Error('Lead meeting identity is missing.'); return [record.meetingCode, record] as const; })).values()];
    const requestedCodes = new Set(summaries.map(record => record.meetingCode));
    const knownByCode = new Map(known.filter(record => requestedCodes.has(record.meetingCode)).map(normalizeVerifiedLeadRecord).filter(record => !record.isClientMeeting && record.verificationStatus === 'VERIFIED').map(record => [record.meetingCode, record]));
    const records = await batch(summaries.map(summary => () => hydrateSummary(summary, signal, check, knownByCode)));
    check();
    const order = new Map(known.map((record, index) => [record.meetingCode, index]));
    return records.filter((record): record is NonNullable<typeof record> => record !== null)
      .sort((a, b) => (order.get(a.meetingCode) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.meetingCode) ?? Number.MAX_SAFE_INTEGER));
  };
  return { search, clear };
};
