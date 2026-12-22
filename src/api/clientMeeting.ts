import type { VerificationDraft } from '../types/verificationDraft';
import { publishClientMeetingChange,subscribeClientMeetingChanges } from '../utils/clientMeetingChanges';
import { SecureStorageService } from '../services/SecureStorageService';
import { requestWithSessionRefresh } from './authenticatedRequest';
import { getApiErrorMessage } from './apiErrorMessage';
import type { ClientMeetingResponse, ClientMeetingUpdateRequest, ClientMeetingVerificationPage, ClientMeetingVerificationRequest, ClientProfileResponse } from '../types/crm';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://api.blueantfinserv.com/api';
type ApiResponse<T> = { success?: boolean; message?: string; data?: T };
export type ClientVerificationSearchRequest = {
  keyword?: string; employeeRole?: string; employeeName?: string; employeeCode?: string;
  meetingCode?: string; clientName?: string; mobileNumber?: string;
  fromDate?: string; toDate?: string; verificationStatus?: string;
  businessGenerated?: string; businessType?: string;
  employeeCodes?: string[]; employeeRoles?: string[]; verifiedFromDate?: string; verifiedToDate?: string;
  nextPlanDate?: string; nextPlanFromDate?: string; nextPlanToDate?: string;
  aloneWith?: string[]; meetingConducted?: string[]; verificationStatuses?: string[]; businessTypes?: string[];
};

const fetchGet = async <T>(path: string, signal?: AbortSignal, expectedScope?: string | null, payload?: unknown): Promise<T> => {
  const token = await SecureStorageService.getToken();
  if (!token) throw new Error('Authentication token is unavailable.');
  if (expectedScope !== undefined && (SecureStorageService.getSessionScope?.() ?? token) !== expectedScope) throw Object.assign(new Error('Authentication session changed.'), { status: 401 });
  let response: Response;
  try {
    response = await requestWithSessionRefresh(token, (accessToken) => fetch(`${API_BASE_URL}${path}`, {
      signal, ...(payload === undefined ? {} : { method: 'POST', body: JSON.stringify(payload) }),
      headers: { Accept: 'application/json', Authorization: `Bearer ${accessToken}`, ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }) },
    }));
  } catch (error) {
    if (signal?.aborted || (error instanceof Error && error.name === 'AbortError')) throw abortError();
    throw Object.assign(new Error('Network unavailable. Please check your internet connection.'), { transientNetwork: true });
  }
  const body = await response.json().catch(() => null) as ApiResponse<T> | null;
  checkAbort(signal);
  if (!response.ok || body?.success !== true || body.data === undefined) {
    const retryAfter = response.headers.get('Retry-After');
    const seconds = retryAfter === null ? NaN : Number(retryAfter);
    const delay = Number.isFinite(seconds) ? seconds * 1000 : retryAfter ? Date.parse(retryAfter) - Date.now() : 0;
    if (response.status === 429) cooldownUntil = Math.max(cooldownUntil, Date.now() + Math.max(60_000, delay || 0));
    throw Object.assign(new Error(getApiErrorMessage(body, response.status === 429 ? 'Meeting sync is temporarily paused. Retrying automatically.' : `Client meeting request failed (${response.status}).`, response.status)),
      { status: response.status, retryAfterMs: Number.isFinite(delay) ? Math.max(0, delay) : 0 });
  }
  return body.data;
};

// Keep reads parallel but bounded across all client meeting loaders.
const MAX_ACTIVE_READS = 4;
let activeReadCount = 0;
const waitingReads: (() => void)[] = [];
let cooldownUntil = 0;
const abortError = () => Object.assign(new Error('Request cancelled.'), { name: 'AbortError' });
const checkAbort = (signal?: AbortSignal) => { if (signal?.aborted) throw abortError(); };
const acquireRead = (signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  if (signal?.aborted) { reject(abortError()); return; }
  if (activeReadCount < MAX_ACTIVE_READS) { activeReadCount++; resolve(); return; }
  const start = () => { signal?.removeEventListener('abort', cancel); resolve(); };
  const cancel = () => { const index = waitingReads.indexOf(start); if (index >= 0) waitingReads.splice(index, 1); reject(abortError()); };
  waitingReads.push(start);
  signal?.addEventListener('abort', cancel, { once: true });
});
const releaseRead = () => { const next = waitingReads.shift(); if (next) next(); else activeReadCount--; };
type ReadFlight = { controller: AbortController; consumers: Set<symbol>; promise: Promise<unknown> };
const activeReads = new Map<string, ReadFlight>();
const cache = new Map<string, { value: unknown; expires: number }>();
let cacheScope: string | null = null;
let cacheGeneration = 0;
const clearCoordinatorCache = () => { cache.clear(); cacheGeneration++; };
subscribeClientMeetingChanges?.(clearCoordinatorCache);
SecureStorageService.subscribeSessionChanges?.(() => { clearCoordinatorCache(); cooldownUntil = 0; });
const get = <T>(path: string, signal?: AbortSignal, revision?: string, payload?: unknown): Promise<T> => {
  return SecureStorageService.getToken().then(token => {
    checkAbort(signal);
    const scope = SecureStorageService.getSessionScope?.() ?? token;
    if (cacheScope !== scope) { clearCoordinatorCache(); cacheScope = scope; cooldownUntil = 0; }
    const cacheKey = JSON.stringify([scope, path, payload, revision]);
    const cacheable = revision !== undefined && revision !== 'pc-profile' && revision !== 'pc-autofill';
    const cached = cacheable ? cache.get(cacheKey) : undefined;
    if (cached && cached.expires > Date.now()) return cached.value as T;
    const key = JSON.stringify([scope, cacheGeneration, path, payload]);
    let flight = activeReads.get(key);
    const generation = cacheGeneration;
    if (!flight || flight.controller.signal.aborted) {
    const controller = new AbortController();
    const owned = { controller, consumers: new Set<symbol>(), promise: Promise.resolve(undefined as unknown) };
    const sharedSignal = controller.signal;
    owned.promise = acquireRead(sharedSignal).then(async () => {
      try {
        checkAbort(sharedSignal);
        if (Date.now() < cooldownUntil) throw Object.assign(new Error('Meeting sync is temporarily paused. Retrying automatically.'), { status: 429, retryAfterMs: cooldownUntil - Date.now() });
        const value = await fetchGet<T>(path, sharedSignal, scope, payload);
        checkAbort(sharedSignal);
        if ((SecureStorageService.getSessionScope?.() ?? await SecureStorageService.getToken()) !== scope) throw Object.assign(new Error('Authentication session changed.'), { status: 401 });
        if (cacheable && cacheScope === scope && generation === cacheGeneration) {
          if (cache.size >= 1000) cache.delete(cache.keys().next().value!);
          cache.set(cacheKey, { value, expires: Date.now() + 5 * 60_000 });
        }
        return value;
      } finally { releaseRead(); }
    });
    owned.promise = owned.promise.finally(() => { if (activeReads.get(key) === owned) activeReads.delete(key); });
    activeReads.set(key, owned); flight = owned;
    }
    const shared = flight, consumer = Symbol(); shared.consumers.add(consumer);
    return new Promise<T>((resolve, reject) => {
      const cleanup = () => { signal?.removeEventListener('abort', cancel); shared.consumers.delete(consumer); };
      const cancel = () => { cleanup(); if (!shared.consumers.size) shared.controller.abort(); reject(abortError()); };
      signal?.addEventListener('abort', cancel, { once: true });
      shared.promise.then(value => { cleanup(); try { checkAbort(signal); resolve(value as T); } catch (error) { reject(error); } }, error => { cleanup(); reject(error); });
    });
  });
};

const post = async <T>(path: string, payload?: unknown): Promise<T> => {
  const token = await SecureStorageService.getToken();
  if (!token) throw new Error('Authentication token is unavailable.');
  let response: Response;
  try {
    response = await requestWithSessionRefresh(token, (accessToken) => fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      headers: { Accept: 'application/json', ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }), Authorization: `Bearer ${accessToken}` },
      ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
    }));
  } catch {
    throw new Error('Network unavailable. Please check your internet connection.');
  }
  const body = await response.json().catch(() => null) as ApiResponse<T> | null;
  if (!response.ok || body?.success !== true || body.data === undefined) {
    throw new Error(getApiErrorMessage(body, `Client meeting request failed (${response.status}).`, response.status));
  }
  return body.data;
};

const meetingClients = new Map<string, string>();

export const clientMeetingApi = {
  clearCoordinatorCache,
  getVerificationDraft: (code: string, signal?: AbortSignal) => get<VerificationDraft<ClientMeetingVerificationRequest>>(`/v1/client-meetings/verification/${encodeURIComponent(code)}/draft`, signal),
  saveVerificationDraft: (code: string, data: ClientMeetingVerificationRequest) => post<VerificationDraft<ClientMeetingVerificationRequest>>(`/v1/client-meetings/verification/${encodeURIComponent(code)}/draft`, data),
  async reject(meetingCode: string, reason: string): Promise<ClientMeetingResponse> {
    if (!meetingCode.trim() || !reason.trim()) throw new Error('Meeting code and reason are required.');
    const meeting = await post<ClientMeetingResponse>(`/v1/client-meetings/verification/${encodeURIComponent(meetingCode.trim())}/reject?reason=${encodeURIComponent(reason.trim())}`);
    clearCoordinatorCache();
    publishClientMeetingChange(meeting.clientCode ?? meetingClients.get(meetingCode));
    return meeting;
  },
  searchVerifications(criteria: ClientVerificationSearchRequest, page = 0, size = 100, signal?: AbortSignal, sort: readonly string[] = []): Promise<ClientMeetingVerificationPage> {
    return get(`/v1/client-meetings/verification/search?page=${page}&size=${size}${sort.map(value => `&sort=${encodeURIComponent(value)}`).join('')}`, signal, undefined, criteria);
  },
  async getBusinessOptions(): Promise<string[]> {
    const values = await get<unknown>('/v1/client-meetings/verification/business-options');
    if (!Array.isArray(values) || values.some(value => typeof value !== 'string')) throw new Error('Business options could not be loaded. Please retry.');
    const options = [...new Set((values as string[]).filter(value => value.trim()))];
    if (!options.length) throw new Error('No business options are currently available. Please retry.');
    return options;
  },
  getPendingVerification(page = 0, size = 100, signal?: AbortSignal): Promise<ClientMeetingVerificationPage> {
    return get<ClientMeetingVerificationPage>(`/v1/client-meetings/verification/pending?page=${page}&size=${size}`, signal);
  },
  getVerifiedVerification(page = 0, size = 100, signal?: AbortSignal, revision?: string): Promise<ClientMeetingVerificationPage> {
    return get<ClientMeetingVerificationPage>(`/v1/client-meetings/verification/verified?page=${page}&size=${size}`, signal, revision);
  },
  getMeeting(meetingCode: string, signal?: AbortSignal, revision?: string): Promise<ClientMeetingResponse> {
    return get<ClientMeetingResponse>(`/v1/client-meetings/${encodeURIComponent(meetingCode)}`, signal, revision).then(meeting => {
      if (meeting.clientCode) meetingClients.set(meetingCode, meeting.clientCode);
      return meeting;
    });
  },
  getByClientCode(clientCode: string, signal?: AbortSignal, revision?: string): Promise<ClientMeetingResponse[]> {
    return get<ClientMeetingResponse[]>(`/v1/client-meetings/client/${encodeURIComponent(clientCode)}`, signal, revision);
  },
  getProfile(clientCode: string, signal?: AbortSignal, revision?: string): Promise<ClientProfileResponse> {
    return get<ClientProfileResponse>(`/v1/clients/${encodeURIComponent(clientCode)}/profile`, signal, revision);
  },
  verify(meetingCode: string, payload: ClientMeetingVerificationRequest): Promise<ClientMeetingResponse> {
    return post<ClientMeetingResponse>(`/v1/client-meetings/verification/${encodeURIComponent(meetingCode)}/verify`, payload).then(meeting => {
      clearCoordinatorCache();
      publishClientMeetingChange(meeting.clientCode ?? meetingClients.get(meetingCode));
      return meeting;
    });
  },
  async update(clientCode: string, payload: ClientMeetingUpdateRequest): Promise<ClientMeetingResponse> {
    const token = await SecureStorageService.getToken(); if (!token) throw new Error('Authentication token is unavailable.');
    let response: Response; try { response = await requestWithSessionRefresh(token, (accessToken) => fetch(`${API_BASE_URL}/v1/clients/${encodeURIComponent(clientCode)}/meetings/update`, { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` }, body: JSON.stringify(payload) })); } catch { throw new Error('Network unavailable. Please check your internet connection.'); }
    const body = await response.json().catch(() => null) as ApiResponse<ClientMeetingResponse> | null; if (!response.ok || body?.success !== true || !body.data) throw new Error(getApiErrorMessage(body, `Client meeting update failed (${response.status}).`, response.status)); clearCoordinatorCache(); publishClientMeetingChange(body.data.clientCode ?? clientCode); return body.data;
  },
};
