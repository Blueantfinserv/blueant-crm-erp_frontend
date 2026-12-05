import type { MeetingResponse, MeetingSummary, PageResponse } from '../../types/meeting';
import type { ClientMeetingVerificationResponse, ClientMeetingResponse, ClientProfileResponse } from '../../types/crm';
import type { MeetingColumnFilter } from './coordinatorTypes';
import { filterMeetingRecords } from './coordinatorFilters';
import { matchesVerifiedMeetingSearch } from './verifiedMeetingSearch';
import { normalizeLeadMeetingFields, normalizeVerifiedLeadRecord } from './verifiedLeadSearch';

const text = (...values: (string | null | undefined)[]) => values.find(value => value?.trim()
  && !['no provided', 'not provided', 'not available', 'n/a', '—', '-'].includes(value.trim().toLowerCase()))?.trim() ?? '';
const isClientRecord = (record: MeetingResponse) => Boolean(record.isClientMeeting || record.clientCode);
const address = (record: MeetingResponse) => isClientRecord(record) ? text(record.residentialAddress) : text(record.residentialAddress, record.address, record.clinicAddress);
const location = (record: MeetingResponse) => isClientRecord(record) ? text(record.currentCity) : text(record.currentCity, record.location, record.meetingLocation);
export const VERIFIED_SUMMARY_EXPORT_HEADERS = [
  'Client Name', 'SM/RM/SC Name', 'PAN Number', 'Address', 'Location',
  'Business Generated', 'SIP STP Start', 'Lumpsum Switch / Change', 'Change of Broker', 'Meeting Date',
] as const;
const normalizeBusiness = (value?: string) => value?.toLowerCase().replace(/[^a-z0-9]/g, '') ?? '';
const exportBusinessAmount = (record: MeetingResponse, aliases: readonly string[]): number | '' => {
  if (record.businessGenerated?.trim().toUpperCase() !== 'YES') return '';
  const items = (record.businessItems ?? []).filter(item => (
    aliases.includes(normalizeBusiness(item.businessType)) || aliases.includes(normalizeBusiness(item.displayName))
  ) && typeof item.amount === 'number' && Number.isFinite(item.amount) && item.amount >= 0);
  return items.length ? items.reduce((paise, item) => paise + Math.round(item.amount! * 100), 0) / 100 : '';
};
const needsBusinessDetails = (record: MeetingResponse) => !text(record.businessGenerated)
  || (record.businessGenerated?.trim().toUpperCase() === 'YES' && !record.businessItems?.length)
  || !text(record.meetingDate);
export const verifiedSummaryExportRows = (records: readonly MeetingResponse[]) => records.map(record => [
  record.clientName ?? '', text(record.employeeName, record.assignedEmployeeName),
  text(record.panNumber), address(record), location(record),
  record.businessGenerated?.trim().toUpperCase() === 'YES' ? 'Yes' : record.businessGenerated?.trim().toUpperCase() === 'NO' ? 'No' : '',
  exportBusinessAmount(record, ['sipstpstart']),
  exportBusinessAmount(record, ['lumpsumswitchchange', 'lumpsum']),
  exportBusinessAmount(record, ['changeofbroker', 'brokerchange']),
  text(record.meetingDate),
]);

// Export meeting-specific RM/SC address/location; profiles supply PAN only.
export const resolveVerifiedSummaryExportFields = async (
  records: readonly MeetingResponse[],
  reads: {
    meeting: (code: string, signal: AbortSignal) => Promise<ClientMeetingResponse>;
    prospectMeeting?: (code: string, signal: AbortSignal) => Promise<MeetingResponse | undefined>;
    profile: (code: string, signal: AbortSignal) => Promise<ClientProfileResponse>;
    scope: () => string;
  },
  signal: AbortSignal, progress: (message: string) => void = () => undefined,
): Promise<MeetingResponse[]> => {
  const owner = reads.scope(), controller = new AbortController();
  const cancel = () => controller.abort();
  const check = () => {
    if (signal.aborted || controller.signal.aborted) throw Object.assign(new Error('Export cancelled.'), { name: 'AbortError' });
    if (reads.scope() !== owner) throw new Error('Authentication session changed. Please retry the export.');
  };
  signal.addEventListener('abort', cancel, { once: true });
  const result = records.map(record => ({ ...record }));
  const runJobs = async (
    jobs: [string, MeetingResponse[]][], label: string,
    load: (code: string, entries: MeetingResponse[]) => Promise<void>,
  ) => {
    let next = 0, done = 0;
    const worker = async () => {
      while (next < jobs.length) {
        check();
        const [code, entries] = jobs[next++];
        await load(code, entries);
        check();
        progress(`${label}: ${++done} of ${jobs.length}`);
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, jobs.length) }, worker));
  };
  try {
    check();
    // Search summaries may omit PAN/address/business fields used only by the
    // explicit export. Hydrate those missing fields from the correct source.
    if (reads.prospectMeeting) {
      const prospects = new Map<string, MeetingResponse[]>();
      for (const record of result) {
        if (isClientRecord(record) || (text(record.panNumber) && address(record) && location(record) && !needsBusinessDetails(record))) continue;
        if (!record.meetingCode) throw new Error('Prospect meeting identity is missing. Export not downloaded.');
        const entries = prospects.get(record.meetingCode) ?? [];
        entries.push(record); prospects.set(record.meetingCode, entries);
      }
      await runJobs([...prospects], 'Loading prospect export fields', async (code, entries) => {
        const detail = await reads.prospectMeeting!(code, controller.signal);
        check();
        if (!detail || detail.meetingCode !== code || detail.isClientMeeting || entries.some(record => (
          record.leadId != null && detail.leadId != null && record.leadId !== detail.leadId
          || record.leadCode && detail.leadCode && record.leadCode !== detail.leadCode
        ))) throw new Error('Prospect identity mismatch. Export not downloaded.');
        const normalized = normalizeVerifiedLeadRecord(detail);
        for (const record of entries) for (const field of ['panNumber', 'residentialAddress', 'address', 'clinicAddress', 'currentCity',
          'location', 'meetingLocation', 'businessGenerated', 'businessItems', 'meetingDate', 'clientName', 'employeeName', 'assignedEmployeeName'] as const) {
          if (normalized[field] !== undefined) Object.assign(record, { [field]: normalized[field] });
        }
      });
    }
    const meetings = new Map<string, MeetingResponse[]>();
    for (const record of result) {
      if (!isClientRecord(record) || (address(record) && location(record) && (text(record.panNumber) || record.clientCode?.trim()) && !needsBusinessDetails(record))) continue;
      const code = record.meetingCode?.trim();
      if (!code) throw new Error('Meeting code is missing. Cannot safely retrieve the submitted address/location.');
      const entries = meetings.get(code) ?? [];
      entries.push(record); meetings.set(code, entries);
    }
    await runJobs([...meetings], 'Loading meeting details', async (code, entries) => {
      const detail = await reads.meeting(code, controller.signal);
      check();
      if ((detail.meetingCode && detail.meetingCode !== code) || entries.some(record => (
        (record.clientCode && detail.clientCode && record.clientCode !== detail.clientCode)
        || (record.clientId != null && detail.clientId != null && record.clientId !== detail.clientId)
      ))) throw new Error('Meeting/client identity mismatch. Export not downloaded.');
      for (const record of entries) {
        // Explicit nulls remain blank, never substituted from a profile or another meeting.
        if (Object.prototype.hasOwnProperty.call(detail, 'residentialAddress')) record.residentialAddress = detail.residentialAddress;
        if (Object.prototype.hasOwnProperty.call(detail, 'currentCity')) record.currentCity = detail.currentCity;
        if (!record.clientCode) record.clientCode = detail.clientCode;
        if (!text(record.panNumber)) record.panNumber = text(detail.panNumber);
        if (Object.prototype.hasOwnProperty.call(detail, 'businessGenerated')) record.businessGenerated = detail.businessGenerated;
        if (Object.prototype.hasOwnProperty.call(detail, 'businessItems')) record.businessItems = detail.businessItems;
        if (!text(record.meetingDate)) record.meetingDate = detail.meetingDate;
      }
    });
    const clients = new Map<string, MeetingResponse[]>();
    for (const record of result) {
      if (!isClientRecord(record) || text(record.panNumber)) continue;
      const code = record.clientCode?.trim();
      if (!code) throw new Error('Client code is missing. Cannot safely retrieve PAN for this export.');
      const entries = clients.get(code) ?? [];
      entries.push(record); clients.set(code, entries);
    }
    await runJobs([...clients], 'Loading client PAN', async (code, entries) => {
      const profile = await reads.profile(code, controller.signal);
      check();
      if ((profile.clientCode && profile.clientCode !== code)
        || entries.some(record => record.clientId != null && profile.id != null && record.clientId !== profile.id)) {
        throw new Error('Client profile identity mismatch. Export not downloaded.');
      }
      for (const record of entries) if (!text(record.panNumber)) record.panNumber = text(profile.panNumber);
    });
    check();
    return result;
  } catch (error) { controller.abort(); throw error; }
  finally { signal.removeEventListener('abort', cancel); }
};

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
