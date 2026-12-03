import type { ClientMeetingVerificationResponse } from '../../types/crm';
import { isConductedMeeting, matchesConductedMeetingDateRange } from '../../modules/salesManager/dashboard/components/conductedMeetingList';

const normalizeName = (value: string) => value.trim().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/^(?:(?:mr|mrs|ms|miss|dr|shri|smt)\.?\s+)+/i, '')
  .replace(/\((?:rm|sc|relationship manager|sales coordinator)\)/g, '')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
export function joinedPersonMatches(personName: string | undefined, fullName: string) {
  const target = normalizeName(fullName);
  if (!target || !personName?.trim()) return false;
  return personName.split(/[,;/&+\n]|\s+and\s+/i).some(name => normalizeName(name) === target);
}
export function getOtherMeetings(records: readonly ClientMeetingVerificationResponse[], employeeCode: string, fullName: string, now = new Date()) {
  const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const lastMonthFrom = dateKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const lastMonthTo = dateKey(new Date(now.getFullYear(), now.getMonth(), 0));
  const latest = new Map<string, ClientMeetingVerificationResponse>();
  for (const record of records) {
    const current = record as ClientMeetingVerificationResponse & { isCurrent?: boolean; createdAt?: string };
    if (!record.meetingCode || current.isCurrent === false) continue;
    const previous = latest.get(record.meetingCode);
    if (!previous || String(record.verifiedAt ?? current.createdAt ?? '') >= String(previous.verifiedAt ?? (previous as typeof current).createdAt ?? '')) latest.set(record.meetingCode, record);
  }
  return [...latest.values()].filter(record => {
    const ownerCode = record.assignedEmployeeCode?.trim().toLowerCase();
    const role = record.employeeRole?.toUpperCase().replace(/[\s-]+/g, '_');
    const joined = record.aloneWith?.toUpperCase().replace(/[\s-]+/g, '_');
    const status = record as ClientMeetingVerificationResponse & { meetingStatus?: string };
    return Boolean(employeeCode.trim() && ownerCode && ownerCode !== employeeCode.trim().toLowerCase())
      && (!role || ['RM', 'SC', 'RELATIONSHIP_MANAGER', 'SALES_COORDINATOR'].includes(role))
      && !['SELF', 'ALONE'].includes(joined ?? '')
      && record.verificationStatus !== 'REJECTED'
      && isConductedMeeting({ ...record, meetingStatus: status.meetingStatus ?? record.clientMeetingStatus })
      && matchesConductedMeetingDateRange(record.meetingDate ?? record.newMeetingDate, lastMonthFrom, lastMonthTo)
      && joinedPersonMatches((record as typeof record & { personName?: string }).personName, fullName);
  });
}
