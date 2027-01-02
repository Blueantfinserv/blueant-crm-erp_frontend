import { clientMeetingApi } from '../../api/clientMeeting';
import { meetingApi } from '../../api/meeting';
import { leadApi } from '../../api/lead';
import { leadSearchApi } from '../../api/leadSearch';
import { isPcOnlyAssignedLead, normalizePcAssignedLead } from '../assignedLeadWorkspace';
import { clientVerificationAnswers } from './clientVerificationAnswers';
import type { ClientProfileResponse,ClientMeetingResponse,ClientMeetingVerificationResponse } from '../../types/crm';
import type { MeetingResponse } from '../../types/meeting';
import type { VerificationPage } from './coordinatorTypes';
import { clientMeetingTime,digitsOnly,employeeRole } from './coordinatorUtils';

export type LoadingProgress = (progress: number) => void;

const loadBatch = async <T,>(requests: (() => Promise<T>)[], onProgress: (progress: number) => void) => {
  let next = 0, completed = 0;
  let failed = false;
  const results: T[] = new Array(requests.length);
  if (!requests.length) { onProgress(1); return results; }
  await Promise.all(Array.from({ length: Math.min(3, requests.length) }, async () => {
    while (!failed && next < requests.length) {
      const index = next++;
      try { results[index] = await requests[index](); }
      catch (error) { failed = true; throw error; }
      onProgress(++completed / requests.length);
    }
  }));
  return results;
};

export const assignedSalesPersonForMobile = async (mobileNumber: string) => {
  const response = await leadSearchApi.search({ keyword: mobileNumber, page: 0, size: 25 });
  const matchedLead = response.data?.content?.find((lead) => digitsOnly(lead.mobileNumber) === digitsOnly(mobileNumber));
  if (!matchedLead) return null;
  if (matchedLead.assignedEmployeeName?.trim()) return matchedLead.assignedEmployeeName.trim();
  const uniqueLeadId = matchedLead.uniqueLeadId?.trim();
  if (!uniqueLeadId) return null;
  return (await leadApi.getLeadDetails(uniqueLeadId)).data?.assignedEmployeeName?.trim() || null;
};

export const clientMeetingAsCoordinatorRecord = (meeting: Awaited<ReturnType<typeof clientMeetingApi.getMeeting>> & Pick<MeetingResponse, 'meetingTiming' | 'verificationMeetingDate'>, profile?: ClientProfileResponse | null): MeetingResponse => ({
  clientId: (meeting as ClientMeetingResponse & { clientId?: number }).clientId,
  nextFollowupDate: (meeting as ClientMeetingResponse & { nextFollowupDate?: string }).nextFollowupDate,
  clientCode: meeting.clientCode ?? profile?.clientCode,
  meetingCode: meeting.meetingCode,
  panNumber: meeting.panNumber?.trim() || profile?.panNumber,
  meetingRemarks: meeting.meetingRemarks,
  verificationRemarks: meeting.verificationRemarks,
  meetingTiming: meeting.meetingTiming,
  verificationMeetingDate: meeting.verificationMeetingDate,
  verifiedBy: meeting.verifiedBy,
  meetingVerificationDate: meeting.verifiedAt,
  currentCity: meeting.currentCity,
  residentialAddress: meeting.residentialAddress,
  meetingNumber: meeting.meetingNumber,
  meetingTitle: 'Client Meeting',
  meetingStatus: meeting.meetingStatus as MeetingResponse['meetingStatus'],
  meetingConducted: meeting.meetingConducted,
  leadStatus: meeting.leadStatus,
  meetingDate: meeting.meetingDate,
  meetingTime: typeof meeting.meetingTime === 'object' ? meeting.meetingTime : clientMeetingTime(meeting.meetingTime),
  meetingLocation: (meeting as ClientMeetingResponse & { meetingLocation?: string }).meetingLocation,
  nextMeetingDate: Object.prototype.hasOwnProperty.call(meeting, 'nextFollowupDate') ? meeting.nextFollowupDate : meeting.nextPlanDate,
  clientName: meeting.clientName ?? profile?.clientName,
  mobileNumber: meeting.mobileNumber ?? profile?.mobileNumber,
  alternateMobileNumber: profile?.alternateMobileNumber,
  email: profile?.email,
  speciality: profile?.speciality,
  location: profile?.location,
  clinicAddress: profile?.clinicAddress,
  employeeCode: meeting.assignedEmployeeCode,
  employeeName: meeting.assignedEmployeeName,
  // Expanded verification lists carry the role; retain the legacy fallback only
  // for older detail responses which omit it.
  employeeRole: (meeting as ClientMeetingResponse & { employeeRole?: string }).employeeRole
    ?? (employeeRole(undefined, meeting.assignedEmployeeCode, meeting.assignedEmployeeName) === 'SC' ? 'SALES_COORDINATOR' : 'RELATIONSHIP_MANAGER'),
  meetingMode: meeting.meetingMode as MeetingResponse['meetingMode'],
  aloneWith: meeting.aloneWith ?? meeting.meetingWith,
  personName: meeting.personName,
  position: meeting.position,
  businessGenerated: meeting.businessGenerated,
  businessItems: meeting.businessItems,
  blueantAppUsed: meeting.blueantAppUsed,
  investmentType: meeting.investmentType,
  businessTypes: meeting.businessTypes,
  investmentAmount: meeting.investmentAmount,
  remarks: meeting.remarks,
  latitude: meeting.latitude,
  longitude: meeting.longitude,
  locationAccuracy: meeting.locationAccuracy,
  verificationStatus: meeting.verificationStatus,
  isClientMeeting: true,
});

type VerificationEntry = ClientMeetingVerificationResponse & Partial<ClientMeetingResponse> & {
  newMeetingDate?: string; nextFollowupDate?: string; updatedAt?: string;
};
// Normalize list aliases before deciding whether a detail request is necessary.
export const normalizeClientVerification = (entry: ClientMeetingVerificationResponse): VerificationEntry => ({
  ...entry,
  ...clientVerificationAnswers(entry),
  ...('clientMobileNumber' in entry ? { mobileNumber: entry.clientMobileNumber } : {}),
  ...('clientMeetingStatus' in entry ? { meetingStatus: entry.clientMeetingStatus as ClientMeetingResponse['meetingStatus'] } : {}),
  ...('nextFollowupDate' in entry ? { nextPlanDate: entry.nextFollowupDate } : {}),
  ...('meetingWith' in entry ? { aloneWith: entry.aloneWith ?? entry.meetingWith } : {}),
  ...('meetingTimeOfDay' in entry ? { meetingTime: entry.meetingTimeOfDay as ClientMeetingResponse['meetingTime'] } : {}),
} as VerificationEntry);
const revisions = new Map<string, string>();
const throwIfAborted = (signal?: AbortSignal) => { if (signal?.aborted) throw Object.assign(new Error('Request cancelled.'), { name: 'AbortError' }); };
// Only skip details when the actual response contains all table/filter fields. Null is a valid empty field.
type RenderableClientMeetingEntry = Pick<ClientMeetingVerificationResponse, 'clientCode' | 'clientName' | 'assignedEmployeeCode' | 'meetingDate' | 'nextPlanDate' | 'meetingConducted' | 'aloneWith' | 'meetingMode'>;
export const canRenderClientMeeting = (entry: RenderableClientMeetingEntry) => Boolean(entry.clientCode?.trim() && entry.clientName?.trim() && entry.assignedEmployeeCode?.trim()) && [
  'clientCode', 'clientName', 'assignedEmployeeCode', 'assignedEmployeeName', 'meetingDate',
  'nextPlanDate', 'meetingConducted', 'aloneWith', 'meetingMode',
].every(key => Object.prototype.hasOwnProperty.call(entry, key));

export const loadClientMeetings = async (
  fetchPage: (page?: number) => Promise<VerificationPage>,
  { pendingOnly = false, markVerified = false, fullProfiles = true, signal, profileRequests }: { pendingOnly?: boolean; markVerified?: boolean; fullProfiles?: boolean; signal?: AbortSignal; profileRequests?: Map<string, Promise<ClientProfileResponse | null>> } = {},
  onProgress: LoadingProgress = () => undefined,
): Promise<MeetingResponse[]> => {
  throwIfAborted(signal);
  const firstPage = await fetchPage();
  throwIfAborted(signal);
  const totalPages = Math.max(1, firstPage.totalPages ?? 1);
  onProgress(1 / totalPages / 3);
  const remaining = await loadBatch(Array.from({ length: totalPages - 1 }, (_, index) => async () => {
    throwIfAborted(signal);
    return fetchPage(index + 1);
  }), completed => onProgress((1 + completed * (totalPages - 1)) / totalPages / 3));
  throwIfAborted(signal);
  const entries = new Map<string, VerificationEntry>();
  for (const entry of [firstPage, ...remaining].flatMap(page => page.content ?? [])) {
    const code = entry.meetingCode?.trim();
    if (code && (!pendingOnly || !entry.verificationStatus || entry.verificationStatus === 'PENDING')) entries.set(code, normalizeClientVerification(entry));
  }
  const codes = [...entries.keys()];
  const records = await loadBatch(codes.map(code => async () => {
    throwIfAborted(signal);
    const entry = entries.get(code)!;
    const revision = JSON.stringify(entry);
    if (revisions.size >= 2000) revisions.clear();
    revisions.set(code, revision);
    if (canRenderClientMeeting(entry)) return entry as ClientMeetingResponse;
    return clientMeetingApi.getMeeting(code, signal, revision);
  }), completed => onProgress((1 + completed) / 3));
  const profilesByCode = profileRequests ?? new Map<string, Promise<ClientProfileResponse | null>>();
  const profiles = await loadBatch(records.map(meeting => async () => {
    throwIfAborted(signal);
    // Dashboard uses name/mobile for search; other profile information is hydrated on demand.
    if (!meeting.clientCode || !fullProfiles) return null;
    let request = profilesByCode.get(meeting.clientCode);
    if (!request) {
      request = clientMeetingApi.getProfile(meeting.clientCode, signal, 'pc-profile').catch(error => { throwIfAborted(signal); return null; });
      profilesByCode.set(meeting.clientCode, request);
    }
    return request;
  }), completed => onProgress((2 + completed) / 3));
  throwIfAborted(signal);
  return records.map((meeting, index) => {
    const entry = entries.get(codes[index])!;
    const record = clientMeetingAsCoordinatorRecord({
      ...meeting,
      // Enriched list fields are authoritative; sparse PC responses retain the sales meeting note.
      ...Object.fromEntries(Object.entries(entry).filter(([, value]) => value !== undefined && value !== null)),
      businessGenerated: entry.businessGenerated ?? meeting.businessGenerated,
      businessItems: entry.businessItems ?? meeting.businessItems,
      businessTypes: entry.businessTypes ?? meeting.businessTypes,
      investmentType: entry.investmentType ?? meeting.investmentType,
      investmentAmount: entry.investmentAmount ?? meeting.investmentAmount,
      verifiedBy: entry.verifiedBy || meeting.verifiedBy,
      verifiedAt: entry.verifiedAt || meeting.verifiedAt,
      meetingDate: meeting.meetingDate ?? entry.newMeetingDate,
      // Explicit null clears a follow-up; only an absent property may fall back.
      ...(Object.prototype.hasOwnProperty.call(entry, 'nextFollowupDate')
        ? { nextFollowupDate: entry.nextFollowupDate }
        : Object.prototype.hasOwnProperty.call(meeting, 'nextFollowupDate')
          ? { nextFollowupDate: (meeting as VerificationEntry).nextFollowupDate }
          : {}),
      nextPlanDate: Object.prototype.hasOwnProperty.call(entry, 'nextFollowupDate') ? entry.nextFollowupDate : meeting.nextPlanDate,
      remarks: canRenderClientMeeting(entry) && markVerified ? entry.meetingRemarks : meeting.remarks,
      meetingRemarks: meeting.meetingRemarks ?? (canRenderClientMeeting(entry) && markVerified ? undefined : meeting.remarks),
      verificationRemarks: entry.verificationRemarks ?? (markVerified ? entry.remarks : undefined) ?? meeting.verificationRemarks,
      verificationStatus: markVerified ? 'VERIFIED' : meeting.verificationStatus,
    } as ClientMeetingResponse, profiles[index]);
    return markVerified ? { ...record, verificationStatus: 'VERIFIED' as const } : record;
  });
};

const hasOwn = (entry: ClientMeetingVerificationResponse, key: keyof ClientMeetingVerificationResponse) => Object.prototype.hasOwnProperty.call(entry, key);
const clientVerificationSearchSummary = (entry: ClientMeetingVerificationResponse): MeetingResponse => ({
  ...clientMeetingAsCoordinatorRecord(normalizeClientVerification(entry) as ClientMeetingResponse),
  ...clientVerificationAnswers(entry),
  id: entry.clientId,
  meetingCode: entry.meetingCode,
  meetingNumber: entry.meetingNumber,
  meetingTitle: 'Client Meeting',
  meetingDate: clientVerificationAnswers(entry).verificationMeetingDate || entry.meetingDate,
  nextMeetingDate: hasOwn(entry, 'nextFollowupDate') ? entry.nextFollowupDate : entry.nextPlanDate,
  nextFollowupDate: entry.nextFollowupDate,
  clientId: entry.clientId,
  clientCode: entry.clientCode,
  clientName: entry.clientName,
  mobileNumber: hasOwn(entry, 'clientMobileNumber') ? entry.clientMobileNumber : entry.mobileNumber,
  employeeCode: entry.assignedEmployeeCode,
  employeeName: entry.assignedEmployeeName,
  assignedEmployeeName: entry.assignedEmployeeName,
  employeeRole: entry.employeeRole,
  assignedEmployeeRole: entry.employeeRole,
  assignedToMatches: (entry as ClientMeetingVerificationResponse & Pick<MeetingResponse, 'assignedToMatches'>).assignedToMatches,
  meetingMode: entry.meetingMode as MeetingResponse['meetingMode'],
  remarks: (entry as VerificationEntry).meetingRemarks,
  meetingConducted: entry.meetingConducted,
  aloneWith: entry.aloneWith ?? entry.meetingWith,
  verifiedBy: entry.verifiedBy,
  meetingVerificationDate: entry.verifiedAt,
  verificationStatus: 'VERIFIED',
  isClientMeeting: true,
});

export const loadVerifiedClientSearchRecords = async (entries: ClientMeetingVerificationResponse[], signal?: AbortSignal): Promise<MeetingResponse[]> => {
  throwIfAborted(signal);
  const verified = entries.filter(entry => !entry.verificationStatus || entry.verificationStatus === 'VERIFIED');
  // Sparse list records remain sparse. Details/profile reads belong to the
  // selected meeting popup, never normal paging, refresh or filtering.
  return verified.map(entry => {
    if (!entry.meetingCode?.trim()) throw new Error('Client meeting identity is missing.');
    const record = clientVerificationSearchSummary(entry);
    return { ...record, verificationStatus: 'VERIFIED' };
  });
};

export const loadPendingClientMeetings = async (onProgress: LoadingProgress = () => undefined, signal?: AbortSignal, onRecords: (records: MeetingResponse[]) => void = () => undefined) => {
  const records = new Map<string, MeetingResponse>(), seen = new Map<string, string>();
  const profileRequests = new Map<string, Promise<ClientProfileResponse | null>>();
  let totalPages = 1;
  for (let page = 0; page < totalPages; page++) {
    throwIfAborted(signal);
    const response = await clientMeetingApi.getPendingVerification(page, 50, signal);
    throwIfAborted(signal);
    if (page === 0) totalPages = Math.max(1, response.totalPages ?? 1);
    const entries = (response.content ?? []).filter(entry => {
      const code = entry.meetingCode?.trim(); if (!code) return false;
      const revision = JSON.stringify(entry);
      if (seen.get(code) === revision) return false;
      seen.set(code, revision);
      if (entry.verificationStatus && entry.verificationStatus !== 'PENDING') { records.delete(code); return false; }
      return true;
    });
    for (let offset = 0; offset < entries.length; offset += 10) {
      const chunk = await loadClientMeetings(async () => ({ ...response, totalPages: 1, content: entries.slice(offset, offset + 10) }),
        { pendingOnly: true, fullProfiles: false, signal, profileRequests }, () => undefined);
      throwIfAborted(signal);
      chunk.forEach(record => { if (record.meetingCode) records.set(record.meetingCode, record); });
      onRecords([...records.values()]);
      onProgress((page + Math.min(entries.length, offset + 10) / entries.length) / totalPages);
    }
    onRecords([...records.values()]); onProgress((page + 1) / totalPages);
  }
  throwIfAborted(signal); return [...records.values()];
};
export const loadVerifiedClientMeetings = async (onProgress: LoadingProgress = () => undefined, signal?: AbortSignal, onRecords: (records: MeetingResponse[]) => void = () => undefined) => {
  const records = new Map<string, MeetingResponse>();
  let totalPages = 1;
  for (let page = 0; page < totalPages; page++) {
    throwIfAborted(signal);
    const response = await clientMeetingApi.getVerifiedVerification(page, 100, signal);
    if (page === 0) totalPages = Math.max(1, response.totalPages ?? 1);
    const entries = response.content ?? [];
    // Publish list rows without fetching individual meeting details.
    for (let offset = 0; offset < entries.length; offset += 20) {
      const chunk = await loadVerifiedClientSearchRecords(entries.slice(offset, offset + 20), signal);
      throwIfAborted(signal);
      chunk.forEach(record => { if (record.meetingCode) records.set(record.meetingCode, record); });
      onRecords([...records.values()]);
      onProgress((page + Math.min(entries.length, offset + 20) / entries.length) / totalPages);
    }
    onProgress((page + 1) / totalPages);
  }
  throwIfAborted(signal);
  return [...records.values()];
};

export const hydrateCoordinatorClientMeeting = async (meeting: MeetingResponse, signal?: AbortSignal, reads: Pick<typeof clientMeetingApi, 'getMeeting' | 'getProfile'> = clientMeetingApi, purpose: 'popup' | 'export' | 'verified-popup' = 'popup'): Promise<MeetingResponse> => {
  if (!meeting.isClientMeeting || !meeting.meetingCode) return meeting;
  throwIfAborted(signal);
  // Fully hydrated records can be reused by popup/export without reading them again.
  // Presence (including null) differs from a field absent from the list contract.
  const available = (keys: string[]) => keys.every(key => Object.prototype.hasOwnProperty.call(meeting, key) && (meeting as unknown as Record<string, unknown>)[key] !== undefined);
  if (purpose === 'export' && meeting.panNumber?.trim() && available(['clientCode', 'clientName', 'employeeName',
    'meetingDate', 'nextMeetingDate', 'meetingRemarks', 'verificationRemarks', 'residentialAddress', 'currentCity',
    'meetingMode', 'businessGenerated', 'businessItems'])) return meeting;
  if (purpose !== 'verified-popup' && available(['clientCode', 'clientName', 'mobileNumber', 'email', 'alternateMobileNumber', 'speciality',
    'clinicAddress', 'location', 'panNumber', 'residentialAddress', 'currentCity', 'meetingMode',
    'meetingRemarks', 'verificationRemarks', 'businessGenerated', 'businessItems', 'blueantAppUsed', 'latitude', 'longitude'])) return meeting;
  const detail = await reads.getMeeting(meeting.meetingCode, signal, purpose === 'verified-popup' ? undefined : revisions.get(meeting.meetingCode) ?? 'pc-details');
  if (detail.meetingCode && detail.meetingCode !== meeting.meetingCode) throw new Error('Meeting identity mismatch.');
  if (meeting.clientCode && detail.clientCode && meeting.clientCode !== detail.clientCode) throw new Error('Client identity mismatch.');
  if (meeting.clientId != null && detail.clientId != null && meeting.clientId !== detail.clientId) throw new Error('Client identity mismatch.');
  const code = detail.clientCode ?? meeting.clientCode;
  const profile = code ? await reads.getProfile(code, signal, 'pc-profile').catch(error => { throwIfAborted(signal); return null; }) : null;
  throwIfAborted(signal);
  if (profile?.clientCode && profile.clientCode !== code) throw new Error('Client identity mismatch.');
  const hydrated = clientMeetingAsCoordinatorRecord(detail, profile);
  const selectedDetails = purpose === 'verified-popup' ? Object.fromEntries([
    'clientName', 'mobileNumber', 'employeeName', 'employeeCode', 'meetingMode', 'meetingDate', 'meetingTime',
    'meetingLocation', 'meetingStatus', 'meetingConducted', 'currentCity', 'residentialAddress', 'latitude', 'longitude', 'locationAccuracy',
  ].flatMap(key => (hydrated as Record<string, unknown>)[key] !== undefined ? [[key, (hydrated as Record<string, unknown>)[key]]] : [])) : {};
  // Preserve PC answers and ordering from the verification list over the original sales meeting.
  return { ...Object.fromEntries(Object.entries(hydrated).filter(([, value]) => value !== undefined)), ...Object.fromEntries(Object.entries(meeting).filter(([, value]) => value !== undefined)),
    ...selectedDetails,
    ...(meeting.verificationStatus === 'VERIFIED' && meeting.verificationMeetingDate
      ? { meetingDate: meeting.verificationMeetingDate } : {}),
    ...(purpose === 'verified-popup' && Object.prototype.hasOwnProperty.call(detail, 'nextPlanDate') ? { nextMeetingDate: detail.nextPlanDate } : {}),
    email: profile?.email ?? meeting.email, speciality: profile?.speciality ?? meeting.speciality,
    clinicAddress: profile?.clinicAddress ?? meeting.clinicAddress, location: profile?.location ?? meeting.location,
    alternateMobileNumber: profile?.alternateMobileNumber ?? meeting.alternateMobileNumber,
    panNumber: meeting.panNumber || detail.panNumber || profile?.panNumber,
    meetingRemarks: purpose === 'verified-popup' ? detail.meetingRemarks ?? detail.remarks ?? meeting.meetingRemarks : meeting.meetingRemarks ?? detail.meetingRemarks ?? detail.remarks,
  } as MeetingResponse;
};

// PC answers are joined only for this client's meeting codes, never by phone/name alone.
export const loadClientVerificationAutofill = async (meeting: MeetingResponse, signal?: AbortSignal): Promise<MeetingResponse[]> => {
  if (!meeting.clientCode) throw new Error('Client identity is unavailable for verification history.');
  const history = await clientMeetingApi.getByClientCode(meeting.clientCode, signal, 'pc-autofill');
  const codes = new Set(history.map(item => item.meetingCode).filter(Boolean));
  const first = await clientMeetingApi.getVerifiedVerification(0, 50, signal, 'pc-autofill');
  const rest = await loadBatch(Array.from({ length: Math.max(0, (first.totalPages ?? 1) - 1) }, (_, index) => async () => {
    throwIfAborted(signal);
    return clientMeetingApi.getVerifiedVerification(index + 1, 50, signal, 'pc-autofill');
  }), () => undefined);
  throwIfAborted(signal);
  return [first, ...rest].flatMap(page => page.content ?? [])
    .filter(entry => codes.has(entry.meetingCode) && (!entry.verificationStatus || entry.verificationStatus === 'VERIFIED')
      && (!(entry as VerificationEntry).clientCode || (entry as VerificationEntry).clientCode?.trim() === meeting.clientCode?.trim()))
    .map(entry => ({ ...meeting, ...entry, clientCode: meeting.clientCode, isClientMeeting: true } as MeetingResponse));
};

export const loadLeadVerificationAutofill = async (meeting: MeetingResponse, signal?: AbortSignal): Promise<MeetingResponse[]> => {
  const fields = ['ageGroup', 'existingSip', 'profession', 'professionDetail', 'bestTimeForMeeting'] as const;
  if (fields.every(field => meeting[field]?.trim())) return [];
  const identity = meeting.leadId != null ? String(meeting.leadId) : meeting.leadCode;
  if (!identity) return [];
  const history = (await meetingApi.getHistory(identity, signal)).data ?? [];
  const historyByCode = new Map(history.map(item => [item.meetingCode, item]));
  const records = await loadBatch([...historyByCode.values()].map(item => async () => {
    throwIfAborted(signal);
    const record = item as MeetingResponse;
    if (record.meetingCode === meeting.meetingCode || record.verificationStatus && record.verificationStatus !== 'VERIFIED') return null;
    if (record.verificationStatus === 'VERIFIED' && fields.every(field => Object.prototype.hasOwnProperty.call(record, field))) return record;
    return record.meetingCode ? (await meetingApi.getMeeting(record.meetingCode, signal)).data ?? null : null;
  }), () => undefined);
  throwIfAborted(signal);
  return records.filter((item): item is MeetingResponse => Boolean(item && item.verificationStatus === 'VERIFIED')).map(item => {
    if (meeting.leadId != null && item.leadId != null && meeting.leadId !== item.leadId || meeting.leadCode && item.leadCode && meeting.leadCode !== item.leadCode) throw new Error('Lead identity mismatch.');
    return { ...item, leadId: item.leadId ?? meeting.leadId, leadCode: item.leadCode ?? meeting.leadCode };
  });
};

export const loadCoordinatorAssignedLeads = async (onProgress?: LoadingProgress, signal?: AbortSignal, pageSize = 100) => {
  const search = (page: number) => leadSearchApi.search({ page, size: pageSize, sortBy: 'assignedAt', sortDirection: 'DESC' }, signal);
  throwIfAborted(signal);
  const firstPage = await search(0);
  throwIfAborted(signal);
  if (!Array.isArray(firstPage.data?.content)) throw new Error('Assigned lead list is incomplete. Please retry.');
  const leads = [...firstPage.data.content];
  const returnedSize = firstPage.data.pageSize ?? (leads.length || pageSize);
  const totalPages = Math.max(1, firstPage.data.totalPages
    ?? Math.ceil((firstPage.data.totalElements ?? leads.length) / Math.max(1, returnedSize)));
  const completedPages = 1;
  onProgress?.(completedPages / totalPages);
  const remainingPages = await loadBatch(
    Array.from({ length: totalPages - 1 }, (_, index) => async () => {
      throwIfAborted(signal);
      const response = await search(index + 1);
      throwIfAborted(signal);
      if (!Array.isArray(response.data?.content)) throw new Error('Assigned lead page is incomplete. Please retry.');
      return response.data.content;
    }),
    fraction => onProgress?.((completedPages + fraction * (totalPages - 1)) / totalPages),
  );
  throwIfAborted(signal);
  // loadBatch preserves page order even when responses arrive out of order.
  leads.push(...remainingPages.flat());
  if (firstPage.data.totalElements != null && leads.length < firstPage.data.totalElements)
    throw new Error('Assigned lead list is incomplete. Please retry.');
  // Keep backend ownership for other employees. TS1208 belongs to the current
  // PC team even when historical rows still carry CRM/direct assignment flags.
  const assignedLeads = leads
    .map(normalizePcAssignedLead)
    .map((lead) => ({ ...lead, assignedAt: lead.assignmentDate ?? lead.assignedDate ?? lead.assignedAt }))
    .filter((lead) => isPcOnlyAssignedLead(lead) || lead.assignmentSource === 'SALES_COORDINATOR' || lead.assignedByCoordinator);
  onProgress?.(1);
  return assignedLeads;
};

// A shared mobile/name is not evidence that two records belong to the same client.
export const priorClientVerification = (meeting: MeetingResponse, records: readonly MeetingResponse[]) => {
  const target = meeting as MeetingResponse & { clientId?: string | number };
  const code = target.clientCode?.trim();
  const id = target.clientId == null ? undefined : String(target.clientId);
  if (!code && !id) return undefined;
  const matches = records.filter(item => {
    const candidate = item as typeof target;
    if (!item.isClientMeeting || !item.blueantAppUsed || item.verificationStatus && item.verificationStatus !== 'VERIFIED') return false;
    if (code && candidate.clientCode && candidate.clientCode.trim() !== code) return false;
    if (id && candidate.clientId != null && String(candidate.clientId) !== id) return false;
    return Boolean(code && candidate.clientCode?.trim() === code || id && candidate.clientId != null && String(candidate.clientId) === id);
  });
  // Conflicting identities or answers are ambiguous: leave the form editable.
  if (new Set(matches.map(item => item.blueantAppUsed)).size > 1) return undefined;
  if (new Set(matches.map(item => (item as typeof target).clientId).filter(value => value != null).map(String)).size > 1) return undefined;
  if (new Set(matches.map(item => item.clientCode?.trim()).filter(Boolean)).size > 1) return undefined;
  return matches[0];
};


export const searchedClientVerificationRecord = (meeting: ClientMeetingResponse, entry: ClientMeetingVerificationResponse): MeetingResponse => clientMeetingAsCoordinatorRecord({
  ...meeting, ...Object.fromEntries(Object.entries(entry).filter(([, value]) => value !== undefined && value !== null)),
  clientCode: meeting.clientCode, clientName: meeting.clientName, mobileNumber: meeting.mobileNumber,
  remarks: meeting.remarks, meetingRemarks: meeting.meetingRemarks ?? meeting.remarks,
  verificationRemarks: entry.verificationRemarks || entry.remarks || meeting.verificationRemarks,
  ...clientVerificationAnswers(entry),
  verificationStatus: 'VERIFIED',
});
