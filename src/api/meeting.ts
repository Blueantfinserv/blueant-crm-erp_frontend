import { SecureStorageService } from '../services/SecureStorageService';
import { requestWithSessionRefresh } from './authenticatedRequest';
import type { ActiveMeetingResponse, ApiResponse, CancelMeetingRequest, MeetingDetail, MeetingDropdown, MeetingResponse, MeetingSearchRequest, MeetingSummary, MeetingUpdate, PageResponse, RescheduleMeetingRequest, ScheduleMeetingRequest, MeetingWorkflowRequest, MeetingVerificationRequest } from '../types/meeting';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://api.blueantfinserv.com/api';
export type SalesHierarchyMember = { employeeId?: number; employeeCode?: string; employeeName?: string; roleCode?: string };
export type SalesDashboardSummary = { teamMetrics?: { totalLeads?: number } };
export class MeetingApiError extends Error { constructor(message: string, public code: string) { super(message); this.name = 'MeetingApiError'; } }
const messageOf = (value: unknown) => typeof value === 'object' && value !== null && 'message' in value && typeof value.message === 'string' ? value.message : null;

const call = async <T>(path: string, init: RequestInit = {}): Promise<ApiResponse<T>> => {
  const token = await SecureStorageService.getToken();
  if (!token) throw new MeetingApiError('Authentication token is unavailable.', 'UNAUTHENTICATED');
  let response: Response;
  try {
    response = await requestWithSessionRefresh(token, (accessToken) => fetch(`${API_BASE_URL}${path}`, { ...init, headers: { Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}), Authorization: `Bearer ${accessToken}`, ...init.headers } }));
  } catch (error) { if (init.signal?.aborted || (error instanceof Error && error.name === 'AbortError')) throw Object.assign(new Error('Request cancelled.'), { name: 'AbortError' }); throw new MeetingApiError('Network unavailable. Please check your internet connection.', 'NETWORK_ERROR'); }
  const payload: unknown = response.status === 204 ? { success: true, status: 204 } : await response.json().catch(() => null);
  const result = payload as ApiResponse<T> | null;
  if (!response.ok || result?.success !== true) throw new MeetingApiError(messageOf(payload) ?? `Meeting request failed (${response.status}).`, String(response.status));
  return result;
};
const json = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });
const codePath = (code: string) => encodeURIComponent(code);

const directCall = async <T>(path: string, init: RequestInit): Promise<T> => {
  const token = await SecureStorageService.getToken();
  if (!token) throw new MeetingApiError('Authentication token is unavailable.', 'UNAUTHENTICATED');
  let response: Response;
  try {
    response = await requestWithSessionRefresh(token, (accessToken) => fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        Authorization: `Bearer ${accessToken}`,
        ...init.headers,
      },
    }));
  } catch {
    throw new MeetingApiError('Network unavailable. Please check your internet connection.', 'NETWORK_ERROR');
  }
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new MeetingApiError(messageOf(payload) ?? `Meeting request failed (${response.status}).`, String(response.status));
  const wrapped = payload as ApiResponse<T> | null;
  return (wrapped?.success === true ? wrapped.data : payload) as T;
};

export const meetingApi = {
  getSalesTeamMembers: (signal?: AbortSignal) => call<SalesHierarchyMember[]>('/v1/meetings/dashboard/member-performance', { ...json({}), signal }),
  getSalesDashboardSummary: (signal?: AbortSignal) => call<SalesDashboardSummary>('/v1/meetings/dashboard/summary', { ...json({ smOnly: true }), signal }),
  getMeetings: (query = '', signal?: AbortSignal) => call<MeetingResponse[]>(`/v1/meetings${query}`, { signal }),
  getMeeting: (code: string, signal?: AbortSignal) => call<MeetingDetail>(`/v1/meetings/${codePath(code)}`, { signal }),
  submitWorkflowUpdate: (code: string, body: MeetingWorkflowRequest) => call<MeetingResponse>(`/v1/meetings/${codePath(code)}/workflow-update`, json(body)),
  getActiveMeeting: (leadId: string) => call<ActiveMeetingResponse>(`/v1/meetings/lead/${encodeURIComponent(leadId)}/active`),
  getJourney: (leadId: string) => call<MeetingSummary[]>(`/v1/meetings/lead/${encodeURIComponent(leadId)}/journey`),
  getHistory: (leadId: string, signal?: AbortSignal) => call<MeetingSummary[]>(`/v1/meetings/lead/${encodeURIComponent(leadId)}/history`, { signal }),
  getUpdateHistory: (code: string) => call<MeetingUpdate[]>(`/v1/meetings/${codePath(code)}/update-history`),
  search: (body: MeetingSearchRequest, page = 0, size = 100, signal?: AbortSignal, sort: readonly string[] = []) => call<PageResponse<MeetingSummary>>(`/v1/meetings/search?page=${page}&size=${size}${sort.map(value => `&sort=${encodeURIComponent(value)}`).join('')}`, { ...json(body), signal }),
  schedule: (body: ScheduleMeetingRequest) => call<MeetingResponse>('/v1/meetings/schedule', json(body)),
  reschedule: (code: string, body: RescheduleMeetingRequest) => call<MeetingResponse>(`/v1/meetings/${codePath(code)}/reschedule`, json(body)),
  cancel: (code: string, body: CancelMeetingRequest) => call<void>(`/v1/meetings/${codePath(code)}/cancel`, json(body)),
  getToday: () => call<MeetingDetail[]>('/v1/meetings/today'),
  getUpcoming: () => call<MeetingDetail[]>('/v1/meetings/upcoming'),
  getByDate: (date: string, signal?: AbortSignal) => call<MeetingDetail[]>(`/v1/meetings/by-date?meetingDate=${encodeURIComponent(date)}`, { signal }),
  getDropdown: () => call<MeetingDropdown[]>('/v1/meetings/dropdown'),
  getByVerificationStatus: (status: 'PENDING' | 'VERIFIED', signal?: AbortSignal) =>
    call<MeetingResponse[]>(`/v1/meetings?verificationStatus=${encodeURIComponent(status)}`, { signal }),
  verify: (meetingCode: string, body: MeetingVerificationRequest) =>
    directCall<MeetingResponse>(`/v1/meetings/verification/${codePath(meetingCode)}/verify`, json(body)),
};
