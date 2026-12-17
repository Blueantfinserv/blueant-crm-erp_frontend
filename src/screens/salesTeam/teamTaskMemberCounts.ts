import type { SalesHierarchyMember, TeamProspect } from '../../api/meeting';
import { selectSalesManagers } from './teamMemberSelectors';

export type TeamTaskMemberCount = { employeeId: number; employeeName: string; today: number; pending: number; overdue: number };

export function buildTeamTaskMemberCounts(
  members: readonly SalesHierarchyMember[],
  buckets: { today: readonly TeamProspect[]; pending: readonly TeamProspect[]; overdue: readonly TeamProspect[] },
): TeamTaskMemberCount[] {
  const roster = selectSalesManagers(members);
  const rows = roster.map(member => ({ employeeId: member.employeeId!, employeeName: member.employeeName?.trim() || member.employeeCode || 'Sales Manager', today: 0, pending: 0, overdue: 0 }));
  const byId = new Map(rows.map(row => [row.employeeId, row]));
  const byCode = new Map(roster.filter(member => member.employeeCode?.trim()).map(member => [member.employeeCode!.trim(), byId.get(member.employeeId!)!]));
  for (const mode of ['today', 'pending', 'overdue'] as const) {
    for (const task of buckets[mode]) {
      const row = byId.get(Number(task.assignedSalesPersonId)) ?? byCode.get(task.assignedEmployeeCode?.trim() ?? '');
      if (row) row[mode]++;
    }
  }
  return rows.sort((a, b) => a.employeeName.localeCompare(b.employeeName));
}
