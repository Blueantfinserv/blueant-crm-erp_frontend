import type { VerificationDraft } from '../types/verificationDraft';
import { SecureStorageService } from '../services/SecureStorageService';
import { requestWithSessionRefresh } from './authenticatedRequest';
import { getApiErrorMessage } from './apiErrorMessage';
import type { ActiveMeetingResponse, ApiResponse, CancelMeetingRequest, MeetingDetail, MeetingDropdown, MeetingResponse, MeetingSearchRequest, MeetingSummary, MeetingUpdate, PageResponse, RescheduleMeetingRequest, ScheduleMeetingRequest, MeetingWorkflowRequest, MeetingVerificationRequest } from '../types/meeting';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://api.blueantfinserv.com/api';
export type SalesHierarchyMember = { employeeId?: number; employeeCode?: string; employeeName?: string; roleCode?: string };
export type TeamProspect = {
  leadId?: number; uniqueLeadId?: string; leadCode?: string; clientName?: string;
  mobileNumber?: string; email?: string; location?: string; leadStatus?: import('../types/lead').LeadStatus;
  assignedSalesPersonId?: number; assignedEmployeeCode?: string; assignedEmployeeName?: string;
  assignmentDate?: string | null; assignedAt?: string | null; lastUpdatedDate?: string | null;
  lastVerifiedDate?: string | null; lastMeetingDate?: string | null; lastRemarks?: string | null;
  nextFollowupDate?: string | null; dueDate?: string | null; completedMeetingsCount?: number;
  meetingConducted?: string | null;
  hasActiveMeetingTask?: boolean; activeMeetingId?: number | null; activeMeetingCode?: string | null;
  activeMeetingTitle?: string | null; activeMeetingNumber?: number | null; activeMeetingStatus?: string | null;
};
export type TeamProspectFilter = { keyword?: string; smEmployeeId?: number };
export type RmTeamMemberFilter = { rmEmployeeId?: number; scEmployeeId?: number; rmEmployeeIds?: number[]; scEmployeeIds?: number[] };
export type TeamConductedMeetingFilter = TeamProspectFilter & { fromDate: string; toDate: string; verificationStatuses?: string[] };
export type TeamConversion = TeamProspect & { convertedAt?: string; convertedSalesPersonId?: number; convertedEmployeeCode?: string; convertedEmployeeName?: string; clientId?: number; clientCode?: string; clientCreatedDate?: string; clientCreatedDateSource?: 'LATEST_CONDUCTED_MEETING' };
export type TeamPendingTask = TeamProspect & { taskType?: string; meetingId?: number; meetingCode?: string; meetingTitle?: string; meetingNumber?: number; meetingStatus?: string };
export type SalesDashboardSummary = { teamMetrics?: { pendingTask?: number; future7DaysTask?: number } };
export class MeetingApiError extends Error { constructor(message: string, public code: string) { super(message); this.name = 'MeetingApiError'; } }

const call = async <T>(path: string, init: RequestInit = {}): Promise<ApiResponse<T>> => {
  const token = await SecureStorageService.getToken();
  if (!token) throw new MeetingApiError('Authentication token is unavailable.', 'UNAUTHENTICATED');
  let response: Response;
  try {
    response = await requestWithSessionRefresh(token, (accessToken) => fetch(`${API_BASE_URL}${path}`, { ...init, headers: { Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}), Authorization: `Bearer ${accessToken}`, ...init.headers } }));
  } catch (error) { if (init.signal?.aborted || (error instanceof Error && error.name === 'AbortError')) throw Object.assign(new Error('Request cancelled.'), { name: 'AbortError' }); throw new MeetingApiError('Network unavailable. Please check your internet connection.', 'NETWORK_ERROR'); }
  const payload: unknown = response.status === 204 ? { success: true, status: 204 } : await response.json().catch(() => null);
  const result = payload as ApiResponse<T> | null;
  if (!response.ok || result?.success !== true) throw new MeetingApiError(getApiErrorMessage(payload, `Meeting request failed (${response.status}).`, response.status), String(response.status));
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
  if (!response.ok || (payload as ApiResponse<T> | null)?.success === false) throw new MeetingApiError(getApiErrorMessage(payload, `Meeting request failed (${response.status}).`, response.status), String(response.status));
  const wrapped = payload as ApiResponse<T> | null;
  return (wrapped?.success === true ? wrapped.data : payload) as T;
};

export const meetingApi = {
  getVerificationDraft: (code: string, signal?: AbortSignal) => directCall<VerificationDraft<MeetingVerificationRequest>>(`/v1/meetings/verification/${codePath(code)}/draft`, { signal }),
  saveVerificationDraft: (code: string, data: MeetingVerificationRequest) => directCall<VerificationDraft<MeetingVerificationRequest>>(`/v1/meetings/verification/${codePath(code)}/draft`, json(data)),
  reject: (meetingCode: string, reason: string) => {
    if (!meetingCode.trim() || !reason.trim()) return Promise.reject(new Error('Meeting code and reason are required.'));
    return directCall<MeetingResponse>(`/v1/meetings/verification/${codePath(meetingCode.trim())}/reject?reason=${encodeURIComponent(reason.trim())}`, { method: 'POST' });
  },
  getTeamConversions: (filter: TeamConductedMeetingFilter, page = 0, size = 50, signal?: AbortSignal) => call<PageResponse<TeamConversion>>(`/v1/meetings/dashboard/conversions?page=${page}&size=${size}`, { ...json({ ...filter, smOnly: true }), signal }),
  getTeamConductedMeetings: (filter: TeamConductedMeetingFilter, page = 0, size = 50, signal?: AbortSignal) => call<PageResponse<MeetingSummary>>(`/v1/meetings/dashboard/meetings?page=${page}&size=${size}`, { ...json({ ...filter, smOnly: true, ...(filter.verificationStatuses?.includes('PENDING') ? {} : { meetingStatuses: ['COMPLETED'] }), meetingConducted: ['CONDUCTED'], meetingModes: ['PHYSICAL', 'VIRTUAL/ONLINE', 'PHONE'] }), signal }),
  getTeamThisWeekProspects: (filter: TeamProspectFilter = {}, page = 0, size = 50, signal?: AbortSignal) => call<PageResponse<TeamProspect>>(`/v1/meetings/dashboard/prospects?page=${page}&size=${size}`, { ...json({ bucket: 'FUTURE_7_DAYS', smOnly: true, ...filter }), signal }),
  getTeamPendingTasks: (filter: TeamProspectFilter = {}, page = 0, size = 50, signal?: AbortSignal) => call<PageResponse<TeamPendingTask>>(`/v1/meetings/dashboard/pending-tasks?page=${page}&size=${size}`, { ...json({ taskScope: 'PENDING', smOnly: true, ...filter }), signal }),
  getSalesDashboardSummary: (signal?: AbortSignal) => call<SalesDashboardSummary>('/v1/meetings/dashboard/summary', { ...json({ smOnly: true }), signal }),
  getTeamProspects: (filter: TeamProspectFilter = {}, page = 0, size = 50, signal?: AbortSignal) => call<PageResponse<TeamProspect>>(`/v1/meetings/dashboard/prospects?page=${page}&size=${size}`, { ...json({ bucket: 'ALL', smOnly: true, ...filter }), signal }),
  getSalesTeamMembers: (signal?: AbortSignal) => call<SalesHierarchyMember[]>('/v1/meetings/dashboard/member-performance', { ...json({}), signal }),
  getRmTeamProspectTotal: async (filter: RmTeamMemberFilter, signal?: AbortSignal) => {
    const response = await call<PageResponse<TeamProspect>>('/v1/meetings/dashboard/prospects?page=0&size=1', { ...json({ bucket: 'ALL', ...filter }), signal });
    const total = response.data?.totalElements;
    if (!Number.isSafeInteger(total) || total! < 0) throw new Error('Total Prospect count is unavailable. Please retry.');
    return total!;
  },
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
