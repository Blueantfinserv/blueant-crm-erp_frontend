import type { LeadResponse } from '../../types/lead';
import type { MeetingResponse } from '../../types/meeting';

type Reads = {
  getHistory: (id: string, signal: AbortSignal) => Promise<{ data?: MeetingResponse[] }>;
  getMeeting: (code: string, signal: AbortSignal) => Promise<{ data?: MeetingResponse }>;
  scope: () => string;
};
const aborted = () => Object.assign(new Error('Export cancelled.'), { name: 'AbortError' });
const leadKey = (lead: LeadResponse) => lead.leadId != null ? `id:${lead.leadId}`
  : lead.uniqueLeadId?.trim() ? `unique:${lead.uniqueLeadId.trim()}` : lead.leadCode?.trim() ? `code:${lead.leadCode.trim()}` : undefined;
const stamp = (lead: LeadResponse) => String(lead.assignedAt ?? lead.assignmentDate ?? lead.assignedDate ?? '');
const exportDate = (value?: string | null) => value ? `${value.slice(8, 10)}/${value.slice(5, 7)}/${value.slice(0, 4)}` : '';
const status = (meeting: MeetingResponse) => {
  if (meeting.meetingConducted === 'NOT_CONDUCTED') return 'Not Conducted';
  if (meeting.meetingConducted === 'CONDUCTED') return 'Conducted';
  if (meeting.meetingStatus === 'COMPLETED') return 'Conducted';
  if (['NOT_CONDUCTED', 'SCHEDULED', 'RESCHEDULED', 'CANCELLED', 'NO_SHOW'].includes(meeting.meetingStatus ?? '')) return 'Not Conducted';
  return undefined;
};
const validDate = (value: unknown) => value === null || typeof value === 'string'
  && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`))
  && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const checkIdentity = (lead: LeadResponse, meeting: MeetingResponse) => {
  if (meeting.isClientMeeting || lead.leadId != null && meeting.leadId != null && lead.leadId !== meeting.leadId
    || lead.leadCode && meeting.leadCode && lead.leadCode !== meeting.leadCode) throw new Error('Meeting history belongs to another lead.');
};

// Export-only history loading. Table pagination and meeting workflows are not involved.
export const loadAssignedLeadHistoryExport = async (
  leads: readonly LeadResponse[], reads: Reads, signal: AbortSignal,
  progress: (done: number, total: number) => void = () => undefined,
): Promise<{ headers: string[]; rows: string[][] }> => {
  const controller = new AbortController(), owner = reads.scope();
  const cancel = () => controller.abort();
  const check = () => {
    if (signal.aborted || controller.signal.aborted) throw aborted();
    if (owner !== reads.scope()) throw new Error('Authentication session changed. Please retry the export.');
  };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    check();
    const uniqueLeads = new Map<string, LeadResponse>();
    for (const lead of leads) {
      const key = leadKey(lead);
      if (!key) throw new Error('Lead identity is missing. Export not downloaded.');
      const previous = uniqueLeads.get(key);
      if (!previous || stamp(lead) > stamp(previous)) uniqueLeads.set(key, lead);
    }
    const selected = [...uniqueLeads.values()];
    const histories = new Array<MeetingResponse[]>(selected.length);
    const details = new Map<string, Promise<MeetingResponse>>();
    const meetingOwners = new Map<string, string>();
    let next = 0, done = 0, failed = false;
    progress(0, selected.length);
    const load = async (lead: LeadResponse) => {
      const identifier = lead.uniqueLeadId?.trim() || (lead.leadId != null ? String(lead.leadId) : '');
      if (!identifier) throw new Error(`History identity is unavailable for ${lead.clientName ?? lead.leadCode ?? 'a lead'}.`);
      const response = await reads.getHistory(identifier, controller.signal);
      check();
      if (!Array.isArray(response.data)) throw new Error('Meeting history response is incomplete.');
      const records = new Set<MeetingResponse>(), codes = new Map<string, MeetingResponse>(), ids = new Map<number, MeetingResponse>();
      for (const entry of response.data) {
        if (!entry || typeof entry !== 'object') throw new Error('Meeting history record is invalid.');
        checkIdentity(lead, entry);
        const code = entry.meetingCode?.trim();
        if (!code && entry.id == null) throw new Error('Meeting identity is missing from history.');
        const keys = [...(code ? [`code:${code}`] : []), ...(entry.id != null ? [`id:${entry.id}`] : [])];
        for (const key of keys) {
          if (meetingOwners.has(key) && meetingOwners.get(key) !== leadKey(lead)) throw new Error('Meeting is linked to conflicting leads.');
          meetingOwners.set(key, leadKey(lead)!);
        }
        const byCode = code ? codes.get(code) : undefined, byId = entry.id != null ? ids.get(entry.id) : undefined;
        const record: MeetingResponse = byCode ?? byId ?? {};
        if (byCode && byId && byCode !== byId) {
          Object.assign(record, byId); records.delete(byId);
          codes.forEach((value, key) => { if (value === byId) codes.set(key, record); });
          ids.forEach((value, key) => { if (value === byId) ids.set(key, record); });
        }
        // Prefer the latest revision when duplicate meeting rows are returned.
        if (!record.updatedAt || !entry.updatedAt || entry.updatedAt >= record.updatedAt) Object.assign(record, entry);
        else Object.assign(record, { ...entry, ...record });
        records.add(record);
        if (code) codes.set(code, record);
        if (entry.id != null) ids.set(entry.id, record);
      }
      const meetings: MeetingResponse[] = [];
      for (let meeting of records) {
        check();
        if (!status(meeting) || !validDate(meeting.meetingDate)) {
          const code = meeting.meetingCode?.trim();
          if (!code) throw new Error('Meeting date/status cannot be confirmed.');
          let detail = details.get(code);
          if (!detail) {
            detail = reads.getMeeting(code, controller.signal).then(result => {
              if (!result.data) throw new Error('Meeting details are unavailable.');
              return result.data;
            });
            details.set(code, detail);
          }
          const resolved = await detail;
          check(); checkIdentity(lead, resolved);
          if (resolved.meetingCode !== code || meeting.id != null && resolved.id != null && meeting.id !== resolved.id) throw new Error('Meeting detail identity mismatch.');
          meeting = { ...meeting, ...Object.fromEntries(Object.entries(resolved).filter(([, value]) => value !== undefined)) };
          if (!status(meeting) || !validDate(meeting.meetingDate)) throw new Error('Meeting date/status cannot be confirmed.');
        }
        meetings.push(meeting);
      }
      return meetings.sort((a, b) => (a.meetingDate ?? '9999').localeCompare(b.meetingDate ?? '9999')
        || (a.meetingNumber ?? 0) - (b.meetingNumber ?? 0) || String(a.meetingCode ?? a.id).localeCompare(String(b.meetingCode ?? b.id)));
    };
    await Promise.all(Array.from({ length: Math.min(50, selected.length) }, async () => {
      while (!failed && next < selected.length) {
        const index = next++;
        try {
          check(); histories[index] = await load(selected[index]); check();
          progress(++done, selected.length);
        } catch (error) { failed = true; controller.abort(); throw error; }
      }
    }));
    check();
    const count = histories.reduce((max, history) => Math.max(max, history.length), 1);
    const headers = ['Lead Name', 'Mobile Number', 'Assigned To', 'Last Meeting Date', 'Number of Meetings Conducted', 'Last Remarks', 'Lead Status', ...Array.from({ length: count }, (_, index) => `Meeting ${index + 1}`)];
    const rows = selected.map((lead, index) => {
      const lastRemark = [...histories[index]].reverse().map(meeting => meeting.remarks?.trim() || meeting.meetingRemarks?.trim() || meeting.discussion?.trim()).find(Boolean) || lead.remarks || '';
      const lastMeetingDate = [...histories[index]].reverse().find(meeting => status(meeting) === 'Conducted' && meeting.meetingDate)?.meetingDate ?? '';
      const conductedCount = histories[index].filter(meeting => status(meeting) === 'Conducted').length;
      return [lead.clientName ?? '', lead.mobileNumber ?? '', lead.assignedEmployeeName ?? '', exportDate(lastMeetingDate), String(conductedCount), lastRemark, lead.leadStatus?.replace(/_/g, ' ') ?? '',
      ...Array.from({ length: count }, (_, column) => {
        const meeting = histories[index][column];
        return meeting ? `${exportDate(meeting.meetingDate) || 'Date unavailable'} - ${status(meeting)!}` : '';
      })];
    });
    return { headers, rows };
  } catch (error) { controller.abort(); throw error; }
  finally { signal.removeEventListener('abort', cancel); }
};
