import { crmAssignmentApi } from '../../api/crmAssignment';
import type { RmTeamMemberFilter, SalesHierarchyMember } from '../../api/meeting';

export function rmTeamMemberFilter(members: readonly SalesHierarchyMember[], selectedId?: number): RmTeamMemberFilter {
  if (selectedId !== undefined) {
    const member = members.find(item => item.employeeId === selectedId);
    if (!member) throw new Error('Selected team member is unavailable. Please select Entire Team again.');
    return member.roleCode === 'RELATIONSHIP_MANAGER' ? { rmEmployeeId: selectedId } : { scEmployeeId: selectedId };
  }
  const rmEmployeeIds = members.filter(member => member.roleCode === 'RELATIONSHIP_MANAGER').map(member => member.employeeId!);
  const scEmployeeIds = members.filter(member => member.roleCode === 'SALES_COORDINATOR').map(member => member.employeeId!);
  return { ...(rmEmployeeIds.length ? { rmEmployeeIds } : {}), ...(scEmployeeIds.length ? { scEmployeeIds } : {}) };
}

// Count assigned clients, including imported clients without a lead conversion event.
export async function loadRmAssignedClientCount(members: readonly SalesHierarchyMember[], signal: AbortSignal): Promise<number> {
  if (!members.length) return 0;
  const ids = new Set(members.map(member => member.employeeId));
  const codes = new Set(members.map(member => member.employeeCode?.trim()).filter(Boolean));
  const clients = new Set<string>();
  let pages = 1, expectedTotal: number | undefined, received = 0;
  for (let page = 0; page < pages; page++) {
    if (signal.aborted) throw new Error('Request cancelled.');
    const result = await crmAssignmentApi.getVerifiedSearchClientsPage(page, 100, signal);
    if (result.number !== undefined && result.number !== page) throw new Error('Client list pagination is incomplete. Please retry.');
    if (page === 0) { pages = result.totalPages; expectedTotal = result.totalElements; }
    else if (result.totalPages !== pages || result.totalElements !== expectedTotal) throw new Error('Client list changed while loading. Please retry.');
    received += result.content.length;
    for (const client of result.content) {
      const ownerCode = client.salesPersonCode ?? client.assignedSalesPersonCode;
      const assigned = client.salesPersonId != null ? ids.has(Number(client.salesPersonId)) : Boolean(ownerCode?.trim() && codes.has(ownerCode.trim()));
      if (!assigned) continue;
      const identity = client.id != null ? `id:${client.id}` : client.clientCode ? `code:${client.clientCode}` : null;
      if (!identity) throw new Error('An assigned client has no identifier. Please retry.');
      clients.add(identity);
    }
  }
  if (expectedTotal !== undefined && received !== expectedTotal) throw new Error('Client list pagination is incomplete. Please retry.');
  return clients.size;
}
