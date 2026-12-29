import type { ClientWorkFollowResponse } from '../../types/crm';
import { mergeConductedMeetings, type ConductedMeetingRecord } from '../../modules/salesManager/dashboard/components/conductedMeetingList';

export type ContactCycleMetric = 'total' | 'unique' | 'notMet';
export type ContactCycle = { label: string; total: number | null; unique: number | null; notMet: number | null; physicalUnique?: number | null; phoneUnique?: number | null };
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export const contactCycleLabels = ['Jan–Feb', 'Mar–Apr', 'May–Jun', 'Jul–Aug', 'Sep–Oct', 'Nov–Dec'] as const;

export function getClientContactCycleDetails(clients: readonly ClientWorkFollowResponse[], records: readonly (ConductedMeetingRecord & { newMeetingDate?: string })[], employeeCode: string | undefined, periodIndex: number, now = new Date(), year = now.getFullYear()) {
  const today = dateKey(now);
  const from = dateKey(new Date(year, periodIndex * 2, 1));
  const end = dateKey(new Date(year, periodIndex * 2 + 2, 0));
  const to = end < today ? end : today;
  const available = Number.isInteger(periodIndex) && periodIndex >= 0 && periodIndex < 6 && from <= today;
  const directory = new Map<string, ClientWorkFollowResponse>();
  for (const client of clients) {
    if (employeeCode && client.assignedSalesPersonCode && client.assignedSalesPersonCode !== employeeCode) continue;
    const key = client.clientCode?.trim() || (client.clientId != null ? `id:${client.clientId}` : '');
    if (key) directory.set(key, client);
  }
  const codesById = new Map([...directory].flatMap(([key, client]) => client.clientId != null ? [[client.clientId, key] as const] : []));
  const eligible = new Map([...directory].filter(([, client]) => available && (!client.assignmentDate || client.assignmentDate.slice(0, 10) <= to)));
  const conducted = mergeConductedMeetings([...records].filter(record => !employeeCode || (record.employeeCode ?? record.assignedEmployeeCode) === employeeCode)
    .map(record => ({ ...record, meetingDate: record.newMeetingDate || record.meetingDate })))
    .filter(record => record.verificationStatus !== 'REJECTED');
  const met = new Set<string>();
  const physical = new Set<string>();
  const phone = new Set<string>();
  const meetings: ConductedMeetingRecord[] = [];
  for (const meeting of conducted) {
    const key = meeting.clientCode?.trim() || (meeting.clientId != null ? codesById.get(meeting.clientId) : undefined);
    const date = meeting.meetingDate?.slice(0, 10);
    if (!key || !eligible.has(key) || !date || date < from || date > to) continue;
    const client = eligible.get(key)!;
    const assigned = client.assignmentDate?.slice(0, 10);
    if (assigned && date < assigned) continue;
    meetings.push({ ...meeting, clientCode: client.clientCode ?? meeting.clientCode, clientName: client.clientName ?? meeting.clientName, mobileNumber: meeting.mobileNumber ?? client.mobileNumber });
    met.add(key);
    const mode = meeting.meetingMode?.trim().toUpperCase().replace(/[\s/-]+/g, '_');
    if (mode === 'PHYSICAL') physical.add(key);
    if (mode && ['PHONE', 'CALL', 'ON_CALL', 'PHONE_CALL', 'TELEPHONIC'].includes(mode)) phone.add(key);
  }
  return { label: contactCycleLabels[periodIndex], from, to, available, meetings, physicalUnique: physical.size, phoneUnique: phone.size,
    metClients: [...eligible].filter(([key]) => met.has(key)).map(([, client]) => client),
    notMetClients: [...eligible].filter(([key]) => !met.has(key)).map(([, client]) => client),
  };
}

export function buildClientContactCycles(clients: readonly ClientWorkFollowResponse[], records: readonly (ConductedMeetingRecord & { newMeetingDate?: string })[], employeeCode?: string, ready = true, now = new Date()): ContactCycle[] {
  return contactCycleLabels.map((label, index) => {
    if (!ready) return { label, total: null, unique: null, notMet: null, physicalUnique: null, phoneUnique: null };
    const group = getClientContactCycleDetails(clients, records, employeeCode, index, now);
    return group.available ? { label, total: group.meetings.length, unique: group.metClients.length, notMet: group.notMetClients.length, physicalUnique: group.physicalUnique, phoneUnique: group.phoneUnique }
      : { label, total: null, unique: null, notMet: null, physicalUnique: null, phoneUnique: null };
  });
}
