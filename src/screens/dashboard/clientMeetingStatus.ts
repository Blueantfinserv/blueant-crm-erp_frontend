import type { ClientWorkFollowResponse } from '../../types/crm';
import { filterConductedMeetingsForEmployee, matchesConductedMeetingDateRange, mergeConductedMeetings, type ConductedMeetingRecord } from '../../modules/salesManager/dashboard/components/conductedMeetingList';

// Current month to date plus the preceding calendar month.
export function getClientMeetingStatus(clients: readonly ClientWorkFollowResponse[], records: readonly ConductedMeetingRecord[], employeeCode?: string, now = new Date()) {
  const key = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const from = key(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const to = key(now);
  const directory = new Map<string, ClientWorkFollowResponse>();
  for (const client of clients) {
    const code = client.clientCode?.trim() || (client.clientId != null ? `id:${client.clientId}` : '');
    if (code) directory.set(code, client);
  }
  const met = new Set<string>();
  const meetings = filterConductedMeetingsForEmployee(mergeConductedMeetings([...records]), employeeCode);
  for (const meeting of meetings) {
    const code = meeting.clientCode?.trim();
    if (code && directory.has(code) && matchesConductedMeetingDateRange(meeting.meetingDate, from, to)) met.add(code);
  }
  return { total: directory.size, twice: null, once: met.size, notMet: directory.size - met.size };
}
