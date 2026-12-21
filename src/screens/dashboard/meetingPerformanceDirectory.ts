import type { ClientWorkFollowResponse } from '../../types/crm';
import type { LeadResponse } from '../../types/lead';

// Keep lead identities separate from client IDs: both APIs use numeric IDs.
export function buildMeetingPerformanceDirectory(clients: readonly ClientWorkFollowResponse[], leads: readonly LeadResponse[], employeeCode: string): ClientWorkFollowResponse[] {
  const directory = new Map<string, ClientWorkFollowResponse>();
  for (const client of clients) {
    if (client.assignedSalesPersonCode && client.assignedSalesPersonCode !== employeeCode) continue;
    const key = client.clientCode || (client.clientId != null ? `id:${client.clientId}` : '');
    if (key) directory.set(key, client);
  }
  for (const lead of leads) {
    if (lead.assignedEmployeeCode !== employeeCode) continue;
    const key = lead.leadId != null ? `lead:${lead.leadId}` : lead.leadCode ? `lead-code:${lead.leadCode}` : '';
    if (!key) continue;
    // A converted lead already represented by a client must not inflate Not Met.
    if (lead.leadStatus === 'CONVERTED' && clients.some(client => client.mobileNumber && client.mobileNumber.replace(/\D/g, '') === lead.mobileNumber?.replace(/\D/g, ''))) continue;
    directory.set(key, { clientCode: key, clientName: lead.clientName, mobileNumber: lead.mobileNumber,
      alternateMobileNumber: lead.alternateMobileNumber, location: lead.location,
      assignedSalesPersonCode: employeeCode, assignmentDate: lead.assignmentDate ?? lead.assignedDate ?? lead.assignedAt });
  }
  return [...directory.values()];
}
