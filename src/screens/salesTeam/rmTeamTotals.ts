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

export function rmTlConvertedStatusTotal(members: readonly SalesHierarchyMember[], selectedId?: number):
  { value: number; error: null } | { value?: undefined; error: string } {
  const scopedMembers = selectedId === undefined
    ? members
    : members.filter(member => member.employeeId === selectedId);
  if (selectedId !== undefined && scopedMembers.length !== 1) {
    return { error: 'Selected team member is unavailable. Please select Entire Team again.' };
  }

  let total = 0;
  for (const member of scopedMembers) {
    const count = member.clientMetrics?.convertedStatusLeads;
    if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) {
      return { error: 'Member performance is missing the converted-status lead count for one or more reportees.' };
    }
    total += count;
    if (!Number.isSafeInteger(total)) {
      return { error: 'The converted-status lead total is outside the supported range.' };
    }
  }
  return { value: total, error: null };
}
