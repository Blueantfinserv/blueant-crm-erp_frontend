import type { RmTlExecutiveSummary, ClientPortfolioMetrics, SalesScopeDashboardMetrics, RmTlClientDrilldownRequest, RmTlClientDrilldownItemResponse, WeeklyMeetingProspectDrilldownRequest, WeeklyMeetingProspectItemResponse } from './rmTlDashboardTypes';
import type { VerificationDraft } from '../types/verificationDraft';
import type { RmTlClient360Response } from './rmTlDashboardTypes';
import type { RmTlClientAnalytics } from './rmTlDashboardTypes';
import { SecureStorageService } from '../services/SecureStorageService';
import { requestWithSessionRefresh } from './authenticatedRequest';
import { getApiErrorMessage } from './apiErrorMessage';
import type { ActiveMeetingResponse, ApiResponse, CancelMeetingRequest, MeetingDetail, MeetingDropdown, MeetingResponse, MeetingSearchRequest, MeetingSummary, MeetingUpdate, PageResponse, RescheduleMeetingRequest, ScheduleMeetingRequest, MeetingWorkflowRequest, MeetingVerificationRequest } from '../types/meeting';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://api.blueantfinserv.com/api';
export type SalesHierarchyMember = {
  employeeId?: number;
  employeeCode?: string;
  employeeName?: string;
  roleCode?: string;
  clientMetrics?: { convertedStatusLeads?: number };
};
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
export type RmTlProspectBucket = 'ALL';
export type RmTlProspectFilter = RmTeamMemberFilter & { bucket?: RmTlProspectBucket; keyword?: string };
export type RmTlDashboardSummaryFilter = RmTeamMemberFilter & { fromDate?: string; toDate?: string; meetingModes?: string[]; notMetWeeks?: number };
export type RmTlDashboardSummary = {
  executiveSummary?: RmTlExecutiveSummary;
  combinedTeamClientMetrics?: ClientPortfolioMetrics;
  teamMetrics?: SalesScopeDashboardMetrics;
};
export type TeamConductedMeetingFilter = TeamProspectFilter & { fromDate: string; toDate: string; verificationStatuses?: string[] };
export type TeamConversion = TeamProspect & { convertedAt?: string; convertedSalesPersonId?: number; convertedEmployeeCode?: string; convertedEmployeeName?: string; clientId?: number; clientCode?: string; clientCreatedDate?: string; clientCreatedDateSource?: 'LATEST_CONDUCTED_MEETING' };
export type TeamPendingTask = TeamProspect & { taskType?: string; meetingId?: number; meetingCode?: string; meetingTitle?: string; meetingNumber?: number; meetingStatus?: string };
export type SalesDashboardSummary = { teamMetrics?: { pendingTask?: number; future7DaysTask?: number } };
export class MeetingApiError extends Error { constructor(message: string, public code: string) { super(message); this.name = 'MeetingApiError'; } }

const sendCall = async <T>(path: string, init: RequestInit, token: string): Promise<ApiResponse<T>> => {
  let response: Response;
  try {
    response = await requestWithSessionRefresh(token, (accessToken) => fetch(`${API_BASE_URL}${path}`, { ...init, headers: { Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}), Authorization: `Bearer ${accessToken}`, ...init.headers } }));
  } catch (error) { if (init.signal?.aborted || (error instanceof Error && error.name === 'AbortError')) throw Object.assign(new Error('Request cancelled.'), { name: 'AbortError' }); throw new MeetingApiError('Network unavailable. Please check your internet connection.', 'NETWORK_ERROR'); }
  const payload: unknown = response.status === 204 ? { success: true, status: 204 } : await response.json().catch(() => null);
  const result = payload as ApiResponse<T> | null;
  if (!response.ok || result?.success !== true) throw new MeetingApiError(getApiErrorMessage(payload, `Meeting request failed (${response.status}).`, response.status), String(response.status));
  return result;
};

type PendingDashboardRead = {
  controller: AbortController;
  consumers: Set<symbol>;
  settled: boolean;
  promise: Promise<ApiResponse<unknown>>;
};
const dashboardReads = new Map<string, PendingDashboardRead>();
const cancelledRead = () => Object.assign(new Error('Request cancelled.'), { name: 'AbortError' });
SecureStorageService.subscribeSessionChanges?.(() => {
  dashboardReads.forEach(read => read.controller.abort());
  dashboardReads.clear();
});

// Share only identical requests that are currently running. Completed responses
// are not cached, and cancelling one consumer does not cancel another's request.
const call = async <T>(path: string, init: RequestInit = {}): Promise<ApiResponse<T>> => {
  if (init.signal?.aborted) throw cancelledRead();
  const token = await SecureStorageService.getToken();
  if (!token) throw new MeetingApiError('Authentication token is unavailable.', 'UNAUTHENTICATED');
  if (!path.startsWith('/v1/meetings/dashboard/')) return sendCall<T>(path, init, token);
  const key = JSON.stringify([SecureStorageService.getSessionScope?.(), token, path, init.method, init.body]);
  let read = dashboardReads.get(key);
  if (!read || read.controller.signal.aborted) {
    const controller = new AbortController();
    const created: PendingDashboardRead = { controller, consumers: new Set(), settled: false, promise: Promise.resolve({} as ApiResponse<unknown>) };
    created.promise = Promise.resolve().then(() => {
      if (controller.signal.aborted) throw cancelledRead();
      return sendCall<unknown>(path, { ...init, signal: controller.signal }, token);
    }).finally(() => {
      created.settled = true;
      if (dashboardReads.get(key) === created) dashboardReads.delete(key);
    });
    dashboardReads.set(key, created);
    read = created;
  }
  const pending = read;
  return new Promise<ApiResponse<T>>((resolve, reject) => {
    const consumer = Symbol();
    const detach = () => {
      init.signal?.removeEventListener('abort', cancel);
      pending.consumers.delete(consumer);
      if (!pending.settled && pending.consumers.size === 0) {
        if (dashboardReads.get(key) === pending) dashboardReads.delete(key);
        pending.controller.abort();
      }
    };
    const cancel = () => { detach(); reject(cancelledRead()); };
    pending.consumers.add(consumer);
    init.signal?.addEventListener('abort', cancel, { once: true });
    pending.promise.then(result => {
      const aborted = init.signal?.aborted || pending.controller.signal.aborted;
      detach();
      if (aborted) reject(cancelledRead()); else resolve(result as ApiResponse<T>);
    }, error => { detach(); reject(error); });
    if (init.signal?.aborted) cancel();
  });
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
  getRmTlClients: (filter: RmTlClientDrilldownRequest, signal?: AbortSignal) => call<PageResponse<RmTlClientDrilldownItemResponse>>('/v1/meetings/dashboard/clients', { ...json(filter), signal }),
  getRmTlClient360: (clientId: number, signal?: AbortSignal) => Number.isSafeInteger(clientId) && clientId > 0
    ? call<RmTlClient360Response>(`/v1/meetings/dashboard/clients/${clientId}/360`, { signal })
    : Promise.reject(new MeetingApiError('Client identity is unavailable. Return to the list and retry.', 'INVALID_CLIENT_ID')),
  getRmTlProspects: (filter: RmTlProspectFilter, page = 0, size = 50, signal?: AbortSignal) => call<PageResponse<TeamProspect>>(`/v1/meetings/dashboard/prospects?page=${page}&size=${size}`, { ...json({ bucket: 'ALL', ...filter }), signal }),
  getRmTlWeeklyMeetingProspects: (filter: WeeklyMeetingProspectDrilldownRequest, page = 0, size = 1, signal?: AbortSignal) => call<PageResponse<WeeklyMeetingProspectItemResponse>>(`/v1/meetings/dashboard/weekly-meetings/prospects?page=${page}&size=${size}`, { ...json(filter), signal }),
  getRmTlDashboardSummary: (filter: RmTlDashboardSummaryFilter = {}, signal?: AbortSignal) => call<RmTlDashboardSummary>('/v1/meetings/dashboard/summary', { ...json(filter), signal }),
  getRmTlClientAnalytics: (filter: RmTeamMemberFilter & ({ year: number; anchorDate: string } | { fromDate: string; toDate: string; granularity: 'DAILY' | 'WEEKLY' | 'MONTHLY' }), signal?: AbortSignal) => call<RmTlClientAnalytics>('/v1/meetings/dashboard/rm-tl/analytics', { ...json(filter), signal }),
  getTeamProspects: (filter: TeamProspectFilter = {}, page = 0, size = 50, signal?: AbortSignal) => call<PageResponse<TeamProspect>>(`/v1/meetings/dashboard/prospects?page=${page}&size=${size}`, { ...json({ bucket: 'ALL', smOnly: true, ...filter }), signal }),
  getSalesTeamMembers: (signal?: AbortSignal) => call<SalesHierarchyMember[]>('/v1/meetings/dashboard/member-performance', { ...json({}), signal }),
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
