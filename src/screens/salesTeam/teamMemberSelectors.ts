import type { SalesHierarchyMember } from '../../api/meeting';

const parseEmployeeId = (value: string | number | undefined): number | undefined => {
  const parsed = typeof value === 'number'
    ? value
    : typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value) : NaN;
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
};

export function selectSalesManagers(members: readonly SalesHierarchyMember[]): SalesHierarchyMember[] {
  const eligible = new Map<number, SalesHierarchyMember>();
  for (const member of members) {
    const employeeId = parseEmployeeId(member.employeeId);
    const roleCode = member.roleCode?.trim().toUpperCase().replace(/^ROLE_/, '').replace(/[\s-]+/g, '_');
    if (employeeId !== undefined && (roleCode === 'SM' || roleCode === 'SALES_MANAGER')) {
      eligible.set(employeeId, { ...member, employeeId, roleCode });
    }
  }
  return [...eligible.values()];
}

export function selectedSalesManagerId(members: readonly SalesHierarchyMember[], selectedValue: string): number | undefined {
  const selectedId = parseEmployeeId(selectedValue);
  if (selectedId === undefined) return undefined;
  const selectedMember = members.find(member => parseEmployeeId(member.employeeId) === selectedId);
  return selectedMember ? parseEmployeeId(selectedMember.employeeId) : undefined;
}
