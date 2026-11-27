import type { LeadResponse } from '../types/lead';

// Current Assigned Leads ownership overrides historical CRM/RM assignment flags
// for this employee. Do not rewrite the backend assignment or assigner metadata.
export const isPcOnlyAssignedLead = (lead: Pick<LeadResponse, 'assignedEmployeeCode'>) =>
  lead.assignedEmployeeCode?.trim().toUpperCase() === 'TS1208';

export const normalizePcAssignedLead = (lead: LeadResponse): LeadResponse => isPcOnlyAssignedLead(lead)
  ? { ...lead, assignedEmployeeName: 'Tejprakash Sharma', assignedEmployeeRole: 'SALES_MANAGER' }
  : lead;
