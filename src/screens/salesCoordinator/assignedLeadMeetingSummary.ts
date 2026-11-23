import type { LeadResponse } from '../../types/lead';
import type { MeetingResponse } from '../../types/meeting';

export const MEETING_SUMMARY_HEADERS = ['Total Meetings', 'Last Meeting Date', 'No Meeting in Last 15 Days'] as const;
type Cells = [number | 'Unknown', string, string];
type Api = {
  getHistory: (id: string) => Promise<{ data?: MeetingResponse[] }>;
  getMeeting: (code: string) => Promise<{ data?: MeetingResponse }>;
};
const unknown = (): Cells => ['Unknown', 'Unknown', 'Unknown'];

// Keep row selection identical to the untouched legacy export builder.
function exportLeads(leads: readonly LeadResponse[]) {
  const stamp = (lead: LeadResponse) => String(lead.assignedAt ?? lead.assignmentDate ?? lead.assignedDate ?? '');
  const byLead = new Map<string, LeadResponse>();
  leads.forEach(lead => {
    const key = lead.uniqueLeadId?.trim() || String(lead.leadId ?? lead.leadCode ?? `${lead.mobileNumber ?? ''}:${lead.clientName ?? ''}`);
    const current = byLead.get(key);
    if (!current || stamp(lead) > stamp(current)) byLead.set(key, lead);
  });
  return [...byLead.values()];
}

function day(value?: string): number | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value ? timestamp / 86400000 : null;
}

function conducted(meeting: MeetingResponse): boolean | null {
  if (meeting.meetingConducted === 'NOT_CONDUCTED' || meeting.meetingStatus === 'NOT_CONDUCTED') return false;
  if (meeting.meetingConducted === 'CONDUCTED' || meeting.meetingStatus === 'COMPLETED') return true;
  if (['SCHEDULED', 'RESCHEDULED', 'CANCELLED', 'NO_SHOW'].includes(meeting.meetingStatus ?? '')) return false;
  return null;
}

export async function loadAssignedLeadMeetingSummaries(
  leads: readonly LeadResponse[], api: Api,
  onProgress: (done: number, total: number) => void = () => undefined,
  now = new Date(),
): Promise<Cells[]> {
  const selected = exportLeads(leads);
  // Shift the instant to IST, then compare date-only UTC ordinals (no host timezone/DST).
  const today = day(new Date(now.getTime() + 330 * 60000).toISOString().slice(0, 10))!;
  const histories = new Map<string, Promise<Cells>>();
  const details = new Map<string, Promise<MeetingResponse>>();
  const results: Cells[] = new Array(selected.length);
  let next = 0;
  let done = 0;
  onProgress(0, selected.length);

  const summarize = async (lead: LeadResponse): Promise<Cells> => {
    try {
      const identifier = lead.uniqueLeadId?.trim() || (lead.leadId !== undefined ? String(lead.leadId) : '');
      if (!identifier) return unknown();
      const response = await api.getHistory(identifier);
      if (!Array.isArray(response.data)) return unknown();
      const records = new Set<MeetingResponse>();
      const codes = new Map<string, MeetingResponse>();
      const ids = new Map<number, MeetingResponse>();
      for (const meeting of response.data) {
        if (!meeting || typeof meeting !== 'object') return unknown();
        // History is scoped by stable lead identity; reject conflicting records, never match by phone.
        if ((lead.leadId !== undefined && meeting.leadId !== undefined && lead.leadId !== meeting.leadId)
          || (lead.leadCode && meeting.leadCode && lead.leadCode !== meeting.leadCode)) return unknown();
        const code = meeting.meetingCode?.trim();
        if (!code && meeting.id === undefined) return unknown();
        const byCode = code ? codes.get(code) : undefined;
        const byId = meeting.id !== undefined ? ids.get(meeting.id) : undefined;
        const existing = byCode ?? byId;
        if (byCode && byId && byCode !== byId) {
          Object.assign(byCode, byId);
          records.delete(byId);
          codes.forEach((record, alias) => { if (record === byId) codes.set(alias, byCode); });
          ids.forEach((record, alias) => { if (record === byId) ids.set(alias, byCode); });
        }
        const record = existing ?? { ...meeting };
        if (existing) Object.assign(record, meeting);
        else records.add(record);
        if (code) codes.set(code, record);
        if (meeting.id !== undefined) ids.set(meeting.id, record);
      }
      let latest: number | null = null;
      let incomplete = false;
      for (let meeting of records) {
        // The summary contract already supplies status/date. Enrich only incomplete summaries.
        if (conducted(meeting) === null || (conducted(meeting) === true && day(meeting.meetingDate) === null)) {
          const code = meeting.meetingCode?.trim();
          if (!code) { incomplete = true; continue; }
          try {
            let request = details.get(code);
            if (!request) {
              request = api.getMeeting(code).then(result => {
                if (!result.data) throw new Error('Meeting details unavailable');
                return result.data;
              });
              details.set(code, request);
            }
            const detail = await request;
            if ((lead.leadId !== undefined && detail.leadId !== undefined && lead.leadId !== detail.leadId)
              || (lead.leadCode && detail.leadCode && lead.leadCode !== detail.leadCode)) throw new Error('Meeting identity mismatch');
            meeting = { ...meeting, ...detail };
          } catch { incomplete = true; continue; }
        }
        const isConducted = conducted(meeting);
        if (isConducted === null) incomplete = true;
        if (isConducted !== true) continue;
        const date = day(meeting.meetingDate);
        if (date === null) { incomplete = true; continue; }
        if (date <= today && (latest === null || date > latest)) latest = date;
      }
      if (incomplete) return [records.size, 'Unknown', 'Unknown'];
      return [records.size, latest === null ? '' : new Date(latest * 86400000).toISOString().slice(0, 10), latest === null || today - latest > 15 ? 'Yes' : 'No'];
    } catch { return unknown(); }
  };
  const worker = async () => {
    while (next < selected.length) {
      const index = next++;
      const lead = selected[index];
      const key = lead.leadId !== undefined ? `id:${lead.leadId}` : lead.leadCode ? `code:${lead.leadCode}` : lead.uniqueLeadId?.trim();
      if (!key) results[index] = unknown();
      else {
        let request = histories.get(key);
        if (!request) { request = summarize(lead); histories.set(key, request); }
        results[index] = await request;
      }
      onProgress(++done, selected.length);
    }
  };
  // Each worker awaits its history and each necessary detail, bounding all network calls to four.
  await Promise.all(Array.from({ length: Math.min(4, selected.length) }, worker));
  return results;
}
