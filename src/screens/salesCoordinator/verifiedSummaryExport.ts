import type { MeetingResponse, MeetingSummary, PageResponse } from '../../types/meeting';
import type { ClientMeetingVerificationResponse } from '../../types/crm';
import type { MeetingColumnFilter } from './coordinatorTypes';
import { filterMeetingRecords } from './coordinatorFilters';
import { matchesVerifiedMeetingSearch } from './verifiedMeetingSearch';
import { normalizeLeadMeetingFields } from './verifiedLeadSearch';

export const VERIFIED_SUMMARY_EXPORT_HEADERS = ['Client Name', 'SM/RM/SC Name', 'Meeting Date', 'Conducted Status'] as const;
export const verifiedSummaryExportRows = (records: readonly MeetingResponse[]) => records.map(record => [
  record.clientName ?? '', record.employeeName ?? record.assignedEmployeeName ?? '',
  record.meetingDate ?? '', record.meetingConducted ?? '',
]);

type Reads = {
  leads: (signal: AbortSignal) => Promise<MeetingResponse[]>;
  leadSearch: (keyword: string, page: number, size: number, signal: AbortSignal) => Promise<PageResponse<MeetingSummary>>;
  clients: (keyword: string, filters: MeetingColumnFilter, signal: AbortSignal) => Promise<ClientMeetingVerificationResponse[]>;
  scope: () => string;
};

// Dedicated list-only export. Never use table-page hydration, meeting details,
// profiles or the visible 100-row page to construct this file.
export const loadVerifiedSummaryExport = async (
  reads: Reads, view: { search: string; filters: MeetingColumnFilter }, signal: AbortSignal,
  progress: (message: string) => void = () => undefined,
): Promise<MeetingResponse[]> => {
  const owner = reads.scope(), controller = new AbortController();
  const cancel = () => controller.abort();
  const check = () => {
    if (signal.aborted || controller.signal.aborted) throw Object.assign(new Error('Export cancelled.'), { name: 'AbortError' });
    if (owner !== reads.scope()) throw new Error('Authentication session changed. Please retry the export.');
  };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    check();
    const keyword = view.search.trim(), filters = { ...view.filters };
    progress('Loading all matching verified meetings...');
    const loadLeadMatches = async () => {
      if (!keyword) return null;
      const matches = new Map<string, MeetingSummary>();
      let pages = 1, expectedTotal: number | undefined;
      for (let page = 0; page < pages; page++) {
        check();
        const result = await reads.leadSearch(keyword, page, 100, controller.signal);
        check();
        if (!Array.isArray(result.content)) throw new Error('Lead search page is incomplete.');
        if (page === 0) {
          expectedTotal = result.totalElements;
          pages = Math.max(1, result.totalPages ?? Math.ceil((expectedTotal ?? result.content.length) / 100));
        } else if (expectedTotal != null && result.totalElements != null && result.totalElements !== expectedTotal) {
          throw new Error('Search results changed during export. Please retry.');
        }
        for (const entry of result.content) {
          if (!entry.meetingCode) throw new Error('Lead meeting identity is missing.');
          matches.set(entry.meetingCode, entry);
        }
        progress(`Loading matching lead meetings: ${matches.size}`);
      }
      if (expectedTotal != null && matches.size !== expectedTotal) throw new Error('Lead search results are incomplete. Please retry.');
      return matches;
    };
    // The existing unpaged lead list supplies role/filter fields omitted by lead
    // search summaries in one bulk request, instead of one detail call per row.
    const [leadList, leadMatches, clientList] = await Promise.all([
      reads.leads(controller.signal), loadLeadMatches(), reads.clients(keyword, filters, controller.signal),
    ]);
    check();
    const leadByCode = new Map(leadList.map(record => [record.meetingCode, record]));
    if (leadMatches) for (const [code, summary] of leadMatches) {
      const record = leadByCode.get(code);
      if (!record || summary.leadId != null && record.leadId != null && summary.leadId !== record.leadId
        || summary.leadCode && record.leadCode && summary.leadCode !== record.leadCode) {
        throw new Error('Lead search and list identity changed. Please retry the export.');
      }
    }
    const leads = leadList.filter(record => !leadMatches || leadMatches.has(record.meetingCode!)).map(record => ({
      ...normalizeLeadMeetingFields(record), employeeName: record.employeeName ?? record.assignedEmployeeName,
      isClientMeeting: false, backendMatchedKeyword: keyword,
    }));
    const clients = clientList.map(entry => ({ ...entry,
      meetingCode: entry.meetingCode, clientName: entry.clientName,
      mobileNumber: entry.clientMobileNumber ?? entry.mobileNumber,
      employeeName: entry.assignedEmployeeName, employeeCode: entry.assignedEmployeeCode,
      meetingTitle: 'Client Meeting', nextMeetingDate: Object.prototype.hasOwnProperty.call(entry, 'nextFollowupDate') ? entry.nextFollowupDate : entry.nextPlanDate,
      aloneWith: entry.aloneWith ?? entry.meetingWith,
      isClientMeeting: true, backendMatchedKeyword: keyword,
    } as MeetingResponse & { backendMatchedKeyword: string }));
    const unique = new Map<string, MeetingResponse>();
    for (const record of [...leads, ...clients]) {
      if (record.verificationStatus && record.verificationStatus !== 'VERIFIED') continue;
      if (!record.meetingCode) throw new Error('Meeting identity is missing. Export not downloaded.');
      unique.set(`${record.isClientMeeting ? 'client' : 'lead'}:${record.meetingCode}`, record);
    }
    const result = filterMeetingRecords([...unique.values()].filter(record => matchesVerifiedMeetingSearch(record, keyword)), filters);
    check(); progress(`Preparing ${result.length} matching records...`);
    return result;
  } catch (error) { controller.abort(); throw error; }
  finally { signal.removeEventListener('abort', cancel); }
};
