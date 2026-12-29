import type { ClientProfileResponse } from '../types/crm';

export const CRM_ASSIGNED_CLIENT_EXPORT_HEADERS = ['Client Name', 'Investwell ID', 'Client PAN'] as const;

export function buildCrmAssignedClientExport(clients: readonly ClientProfileResponse[]) {
  return {
    headers: CRM_ASSIGNED_CLIENT_EXPORT_HEADERS,
    rows: clients.map(client => [client.clientName, client.investwellId, client.panNumber]),
  };
}
