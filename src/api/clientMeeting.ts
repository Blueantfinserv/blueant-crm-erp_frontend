import { publishClientMeetingChange } from '../utils/clientMeetingChanges';
import { SecureStorageService } from '../services/SecureStorageService';
import { requestWithSessionRefresh } from './authenticatedRequest';
import type { ClientMeetingResponse, ClientMeetingUpdateRequest, ClientMeetingVerificationPage, ClientMeetingVerificationRequest, ClientProfileResponse } from '../types/crm';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://api.blueantfinserv.com/api';
type ApiResponse<T> = { success?: boolean; message?: string; data?: T };

const fetchGet = async <T>(path: string): Promise<T> => {
  const token = await SecureStorageService.getToken();
  if (!token) throw new Error('Authentication token is unavailable.');
  let response: Response;
  try {
    response = await requestWithSessionRefresh(token, (accessToken) => fetch(`${API_BASE_URL}${path}`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${accessToken}` },
    }));
  } catch {
    throw Object.assign(new Error('Network unavailable. Please check your internet connection.'), { transientNetwork: true });
  }
  const body = await response.json().catch(() => null) as ApiResponse<T> | null;
  if (!response.ok || body?.success !== true || body.data === undefined) {
    const retryAfter = response.headers.get('Retry-After');
    const seconds = retryAfter === null ? NaN : Number(retryAfter);
    const delay = Number.isFinite(seconds) ? seconds * 1000 : retryAfter ? Date.parse(retryAfter) - Date.now() : 0;
    if (response.status === 429) cooldownUntil = Math.max(cooldownUntil, Date.now() + Math.max(60_000, delay || 0));
    throw Object.assign(new Error(response.status === 429 ? 'Meeting sync is temporarily paused. Retrying automatically.' : body?.message ?? `Client meeting request failed (${response.status}).`),
      { status: response.status, retryAfterMs: Number.isFinite(delay) ? Math.max(0, delay) : 0 });
  }
  return body.data;
};

// Keep reads parallel but bounded across all client meeting loaders.
const MAX_ACTIVE_READS = 4;
let activeReadCount = 0;
const waitingReads: (() => void)[] = [];
let cooldownUntil = 0;
const acquireRead = () => new Promise<void>(resolve => {
  if (activeReadCount < MAX_ACTIVE_READS) { activeReadCount++; resolve(); }
  else waitingReads.push(resolve);
});
const releaseRead = () => {
  const next = waitingReads.shift();
  if (next) next();
  else activeReadCount--;
};
const activeReads = new Map<string, Promise<unknown>>();
const get = <T>(path: string): Promise<T> => {
  // Include the session token in the key so reads cannot be reused across accounts.
  return SecureStorageService.getToken().then(token => {
    const key = `${token}:${path}`;
    const existing = activeReads.get(key);
    if (existing) return existing as Promise<T>;
    const request = acquireRead().then(async () => {
      try {
        if (Date.now() < cooldownUntil) throw Object.assign(new Error('Meeting sync is temporarily paused. Retrying automatically.'), { status: 429, retryAfterMs: cooldownUntil - Date.now() });
        return await fetchGet<T>(path);
      } finally { releaseRead(); }
    });
    activeReads.set(key, request);
    return request.finally(() => { if (activeReads.get(key) === request) activeReads.delete(key); });
  });
};

const post = async <T>(path: string, payload: unknown): Promise<T> => {
  const token = await SecureStorageService.getToken();
  if (!token) throw new Error('Authentication token is unavailable.');
  let response: Response;
  try {
    response = await requestWithSessionRefresh(token, (accessToken) => fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify(payload),
    }));
  } catch {
    throw new Error('Network unavailable. Please check your internet connection.');
  }
  const body = await response.json().catch(() => null) as ApiResponse<T> | null;
  if (!response.ok || body?.success !== true || body.data === undefined) {
    throw new Error(body?.message ?? `Client meeting request failed (${response.status}).`);
  }
  return body.data;
};

const meetingClients = new Map<string, string>();

export const clientMeetingApi = {
  async getBusinessOptions(): Promise<string[]> {
    const values = await get<unknown>('/v1/client-meetings/verification/business-options');
    if (!Array.isArray(values) || values.some(value => typeof value !== 'string')) throw new Error('Business options could not be loaded. Please retry.');
    const options = [...new Set((values as string[]).filter(value => value.trim()))];
    if (!options.length) throw new Error('No business options are currently available. Please retry.');
    return options;
  },
  getPendingVerification(page = 0, size = 100): Promise<ClientMeetingVerificationPage> {
    return get<ClientMeetingVerificationPage>(`/v1/client-meetings/verification/pending?page=${page}&size=${size}`);
  },
  getVerifiedVerification(page = 0, size = 100): Promise<ClientMeetingVerificationPage> {
    return get<ClientMeetingVerificationPage>(`/v1/client-meetings/verification/verified?page=${page}&size=${size}`);
  },
  getMeeting(meetingCode: string): Promise<ClientMeetingResponse> {
    return get<ClientMeetingResponse>(`/v1/client-meetings/${encodeURIComponent(meetingCode)}`).then(meeting => {
      if (meeting.clientCode) meetingClients.set(meetingCode, meeting.clientCode);
      return meeting;
    });
  },
  getByClientCode(clientCode: string): Promise<ClientMeetingResponse[]> {
    return get<ClientMeetingResponse[]>(`/v1/client-meetings/client/${encodeURIComponent(clientCode)}`);
  },
  getProfile(clientCode: string): Promise<ClientProfileResponse> {
    return get<ClientProfileResponse>(`/v1/clients/${encodeURIComponent(clientCode)}/profile`);
  },
  verify(meetingCode: string, payload: ClientMeetingVerificationRequest): Promise<ClientMeetingResponse> {
    return post<ClientMeetingResponse>(`/v1/client-meetings/verification/${encodeURIComponent(meetingCode)}/verify`, payload).then(meeting => {
      publishClientMeetingChange(meeting.clientCode ?? meetingClients.get(meetingCode));
      return meeting;
    });
  },
  async update(clientCode: string, payload: ClientMeetingUpdateRequest): Promise<ClientMeetingResponse> {
    const token = await SecureStorageService.getToken(); if (!token) throw new Error('Authentication token is unavailable.');
    let response: Response; try { response = await requestWithSessionRefresh(token, (accessToken) => fetch(`${API_BASE_URL}/v1/clients/${encodeURIComponent(clientCode)}/meetings/update`, { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` }, body: JSON.stringify(payload) })); } catch { throw new Error('Network unavailable. Please check your internet connection.'); }
    const body = await response.json().catch(() => null) as ApiResponse<ClientMeetingResponse> | null; if (!response.ok || body?.success !== true || !body.data) throw new Error(body?.message ?? `Client meeting update failed (${response.status}).`); publishClientMeetingChange(body.data.clientCode ?? clientCode); return body.data;
  },
};
