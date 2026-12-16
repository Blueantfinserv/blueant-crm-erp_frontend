import { meetingApi, type SalesHierarchyMember, type TeamConversion } from '../../api/meeting';
import { leadSearchApi } from '../../api/leadSearch';
import { SecureStorageService } from '../../services/SecureStorageService';
import type { LeadResponse } from '../../types/lead';
import type { PageResponse, MeetingSummary } from '../../types/meeting';
import { getWeeklyTrendRange } from '../../modules/salesManager/dashboard/meetingTrends';
import { buildTeamCreatedClients, teamClientStatuses } from './clientCreatedSelectors';

export type TeamCreatedClientsSnapshot = { identity: string; records: TeamConversion[] | null; members: SalesHierarchyMember[]; loading: boolean; error: string | null };
const empty = (identity: string): TeamCreatedClientsSnapshot => ({ identity, records: null, members: [], loading: false, error: null });
let state = empty('');
let request: { identity: string; controller: AbortController; promise: Promise<void> } | null = null;
const listeners = new Set<() => void>();
const publish = (next: TeamCreatedClientsSnapshot) => { state = next; listeners.forEach(listener => listener()); };
export const getTeamCreatedClients = (identity: string) => state.identity === identity ? state : empty(identity);
export const subscribeTeamCreatedClients = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
SecureStorageService.subscribeSessionChanges(() => { request?.controller.abort(); request = null; publish(empty('')); });

function validatePage<T>(data: PageResponse<T> | undefined, page: number, expectedTotal?: number): Required<Pick<PageResponse<T>, 'content' | 'pageSize' | 'totalElements' | 'totalPages'>> {
  if (!Array.isArray(data?.content) || data.pageNumber !== page || !Number.isSafeInteger(data.totalElements) || data.totalElements! < 0
    || !Number.isSafeInteger(data.totalPages) || data.totalPages! < 0 || !Number.isSafeInteger(data.pageSize) || data.pageSize! <= 0
    || (expectedTotal !== undefined && expectedTotal !== data.totalElements)) throw new Error('Client source pagination is incomplete or changed. Please retry.');
  return { content: data.content, pageSize: data.pageSize!, totalElements: data.totalElements!, totalPages: data.totalPages! };
}

export function loadTeamCreatedClients(identity: string, day: string, force = false): Promise<void> {
  if (state.identity !== identity) { request?.controller.abort(); request = null; state = empty(identity); }
  if (request?.identity === identity) return request.promise;
  if (!force && state.records) return Promise.resolve();
  const controller = new AbortController(), current = () => !controller.signal.aborted && state.identity === identity;
  publish({ ...state, loading: true, error: null });
  const promise = (async () => {
    try {
      const [year, month, date] = day.split('-').map(Number);
      const range = getWeeklyTrendRange(new Date(year, month - 1, date, 12));
      const firstMeetingPromise = meetingApi.getTeamConductedMeetings(range, 0, 100, controller.signal).then(
        response => ({ success: true as const, response }),
        error => ({ success: false as const, error }),
      );
      const memberResponse = await meetingApi.getSalesTeamMembers(controller.signal);
      if (!current()) return;
      if (!Array.isArray(memberResponse.data)) throw new Error('Team members could not load.');
      const members = [...new Map(memberResponse.data.filter(member => Number.isSafeInteger(member.employeeId) && member.employeeId! > 0
        && ['SM', 'SALES_MANAGER'].includes(member.roleCode ?? '')).map(member => [member.employeeId, member])).values()];
      const leadsPromise = (async () => {
        const leads: LeadResponse[] = [], jobs: (() => Promise<void>)[] = [];
        for (const member of members) for (const leadStatus of teamClientStatuses) jobs.push(async () => {
          let expectedTotal: number | undefined, size = 100, page = 0, pages = 1;
          const owned: LeadResponse[] = [];
          while (current() && page < pages) {
            const response = await leadSearchApi.search({ filter: { assignedUserId: member.employeeId, leadStatus }, page, size }, controller.signal);
            if (!current()) return;
            const data = validatePage(response.data, page, expectedTotal);
            expectedTotal = data.totalElements; size = data.pageSize; pages = data.totalPages;
            owned.push(...data.content); page++;
          }
          if (current() && owned.length !== expectedTotal) throw new Error('The complete converted lead list could not load.');
          leads.push(...owned.filter(lead => lead.leadStatus === leadStatus && (
            lead.assignedUserId === member.employeeId || Boolean(member.employeeCode && lead.assignedEmployeeCode === member.employeeCode)
          )));
        });
        let next = 0;
        await Promise.all(Array.from({ length: Math.min(3, jobs.length) }, async () => { while (current() && next < jobs.length) await jobs[next++](); }));
        return leads;
      })();
      const meetingsPromise = (async () => {
        const firstResult = await firstMeetingPromise;
        if (!firstResult.success) throw firstResult.error;
        if (!current()) return [];
        const first = validatePage(firstResult.response.data, 0);
        const meetingPages: MeetingSummary[][] = [first.content];
        const jobs: (() => Promise<void>)[] = [];
        for (let page = 1; page < first.totalPages; page++) jobs.push(async () => {
          const response = await meetingApi.getTeamConductedMeetings(range, page, first.pageSize, controller.signal);
          if (current()) meetingPages[page] = validatePage(response.data, page, first.totalElements).content;
        });
        let next = 0;
        await Promise.all(Array.from({ length: Math.min(3, jobs.length) }, async () => { while (current() && next < jobs.length) await jobs[next++](); }));
        if (!current()) return [];
        const meetings = meetingPages.flat();
        const keys = new Set(meetings.map(meeting => meeting.meetingCode ?? (meeting.id === undefined ? null : `id:${meeting.id}`)));
        if (meetings.length !== first.totalElements || keys.has(null) || keys.size !== meetings.length) throw new Error('The complete meeting list could not load. Please retry.');
        return meetings;
      })();
      const [leads, meetings] = await Promise.all([leadsPromise, meetingsPromise]);
      if (!current()) return;
      publish({ identity, records: buildTeamCreatedClients(leads, meetings), members, loading: false, error: null });
    } catch (error) {
      if (!current()) return;
      controller.abort();
      publish({ ...state, loading: false, error: error instanceof Error ? error.message : 'Client source data could not load.' });
    } finally { if (request?.controller === controller) request = null; }
  })();
  request = { identity, controller, promise };
  return promise;
}
