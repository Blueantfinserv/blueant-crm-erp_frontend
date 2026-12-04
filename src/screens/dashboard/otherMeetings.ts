import type { ClientMeetingVerificationResponse } from '../../types/crm';

const normalizeName = (value: string) => value.trim().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/^(?:(?:mr|mrs|ms|miss|dr|shri|smt)\.?\s+)+/i, '')
  .replace(/\((?:rm|sc|relationship manager|sales coordinator)\)/g, '')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
export function joinedPersonMatches(personName: string | undefined, fullName: string) {
  const target = normalizeName(fullName);
  if (!target || !personName?.trim()) return false;
  const targetParts = target.split(' ');
  return personName.split(/[,;/&+\n]|\s+and\s+/i).some(name => {
    const candidate = normalizeName(name);
    if (!candidate) return false;
    if (candidate === target) return true;
    const candidateParts = candidate.split(' ');
    return candidateParts.length === 1
      ? targetParts[0] === candidate
      : targetParts.length === 1 && candidateParts[0] === target;
  });
}
const OTHER_MEETINGS_START_DATE = '2026-12-03';
const meetingDate = (record: ClientMeetingVerificationResponse) => (record.newMeetingDate ?? record.meetingDate)?.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
export function getOtherMeetings(records: readonly ClientMeetingVerificationResponse[], employeeCode: string, fullName: string) {
  const latest = new Map<string, ClientMeetingVerificationResponse>();
  for (const record of records) {
    const current = record as ClientMeetingVerificationResponse & { isCurrent?: boolean; createdAt?: string; updatedAt?: string };
    if (!record.meetingCode || current.isCurrent === false) continue;
    const previous = latest.get(record.meetingCode);
    const recordVersion = String(current.updatedAt ?? record.verifiedAt ?? current.createdAt ?? '');
    const previousVersion = previous
      ? previous as ClientMeetingVerificationResponse & { createdAt?: string; updatedAt?: string }
      : undefined;
    // An explicitly current verification takes precedence over historical attempts,
    // including legacy responses that omitted isCurrent.
    if (previous && (previous as typeof current).isCurrent === true && current.isCurrent !== true) continue;
    const previousTimestamp = String(previousVersion?.updatedAt ?? previous?.verifiedAt ?? previousVersion?.createdAt ?? '');
    if (!previous || (current.isCurrent === true && (previous as typeof current).isCurrent !== true)
      || recordVersion >= previousTimestamp) latest.set(record.meetingCode, record);
  }
  return [...latest.values()].filter(record => {
    const ownerCode = record.assignedEmployeeCode?.trim().toLowerCase();
    const role = record.employeeRole?.toUpperCase().replace(/[\s-]+/g, '_');
    const joined = (record.aloneWith ?? record.meetingWith)?.toUpperCase().replace(/[\s-]+/g, '_');
    const date = meetingDate(record);
    return Boolean(employeeCode.trim() && ownerCode && ownerCode !== employeeCode.trim().toLowerCase())
      && (!role || ['RM', 'SC', 'RELATIONSHIP_MANAGER', 'SALES_COORDINATOR'].includes(role))
      && !['SELF', 'ALONE'].includes(joined ?? '')
      && record.verificationStatus !== 'REJECTED'
      && Boolean(date && date >= OTHER_MEETINGS_START_DATE)
      && joinedPersonMatches(record.personName, fullName);
  });
}
