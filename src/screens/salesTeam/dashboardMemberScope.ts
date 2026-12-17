import type { SalesHierarchyMember, TeamConversion, TeamProspect } from '../../api/meeting';
import type { ConductedMeetingRecord } from '../../modules/salesManager/dashboard/components/conductedMeetingList';

type OwnedRecord = { assignedSalesPersonId?: number; assignedEmployeeId?: number; assignedEmployeeCode?: string; employeeCode?: string };
export function belongsToSalesMember(record: OwnedRecord, member: SalesHierarchyMember) {
  const id = record.assignedSalesPersonId ?? record.assignedEmployeeId;
  if (id != null) return Number(id) === Number(member.employeeId);
  const code = record.assignedEmployeeCode ?? record.employeeCode;
  return Boolean(code?.trim() && member.employeeCode?.trim() === code.trim());
}

export function scopeDashboardRecords(
  prospects: readonly TeamProspect[] | null,
  meetings: readonly ConductedMeetingRecord[] | null,
  clients: readonly TeamConversion[] | null,
  members: readonly SalesHierarchyMember[],
  employeeId?: number,
) {
  if (employeeId === undefined) return { prospects, meetings, clients };
  const member = members.find(item => Number(item.employeeId) === employeeId);
  return {
    prospects: member ? prospects?.filter(item => belongsToSalesMember(item, member)) ?? null : null,
    meetings: member ? meetings?.filter(item => belongsToSalesMember(item, member)) ?? null : null,
    clients: member ? clients?.filter(item => belongsToSalesMember(item, member)) ?? null : null,
  };
}
