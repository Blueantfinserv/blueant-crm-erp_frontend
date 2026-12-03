import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { loadDashboardMeetings } from './clientDashboardMeetings';
import { clientHistoryService } from '../../services/ClientHistoryService';
import { loadClientTaskQueue, mapClientTaskWithHistory } from '../../modules/salesManager/tasks/clientTaskData';
import { hasCompleteClientSummary, mapClientToSalesTask } from '../../modules/salesManager/tasks/taskMappers';
import type { ClientMeetingResponse, ClientWorkFollowResponse } from '../../types/crm';
import { ClientDashboardStore } from './clientDashboardStore';

const currentScope = () => {
  try { return clientHistoryService.captureScope(); } catch { return -1; }
};

export const clientDashboardStore = new ClientDashboardStore({
  scope: currentScope,
  directory: async (valid, publish, force) => {
    const clients: ClientWorkFollowResponse[] = [];
    await loadClientTaskQueue({ directoryOnly: true, forceRefresh: force, valid,
      onClients: page => { clients.push(...page); publish([...clients]); },
    });
  },
  meetings: loadDashboardMeetings,
});
clientHistoryService.subscribeAccountChange(clientDashboardStore.clear);
clientHistoryService.subscribeClientChange(clientDashboardStore.refreshActive);

export function useClientDashboardData(enabled: boolean, employeeCode = '') {
  const scope = currentScope();
  const getSnapshot = useCallback(() => clientDashboardStore.getSnapshot(employeeCode), [employeeCode, scope]);
  const snapshot = useSyncExternalStore(clientDashboardStore.subscribe, getSnapshot, getSnapshot);
  useEffect(() => {
    if (!enabled || !employeeCode) return;
    // The parent establishes the authenticated employee scope first.
    void Promise.resolve().then(() => clientDashboardStore.ensure(employeeCode));
    const subscription = AppState.addEventListener('change', next => { if (next === 'active') void clientDashboardStore.ensure(employeeCode, true); });
    return () => subscription.remove();
  }, [enabled, employeeCode, scope]);
  const meetings = useMemo(() => {
    const byId = new Map(snapshot.clients.filter(client => client.clientId != null).map(client => [client.clientId, client]));
    return snapshot.meetings.map(meeting => {
      const client = meeting.clientId != null ? byId.get(meeting.clientId) : undefined;
      return { ...meeting, clientCode: meeting.clientCode ?? client?.clientCode, clientName: meeting.clientName ?? client?.clientName };
    });
  }, [snapshot.clients, snapshot.meetings]);
  const clientTasks = useMemo(() => {
    const byClient = new Map<string, ClientMeetingResponse[]>();
    meetings.forEach(meeting => {
      const key = meeting.clientCode ?? (meeting.clientId != null ? `id:${meeting.clientId}` : '');
      const history = byClient.get(key) ?? []; history.push(meeting); byClient.set(key, history);
    });
    return snapshot.clients.filter(client => hasCompleteClientSummary(client) || snapshot.meetingsReady).map((client, index) => (
      hasCompleteClientSummary(client) ? mapClientToSalesTask(client, index)
        : mapClientTaskWithHistory(client, index, byClient.get(client.clientCode ?? `id:${client.clientId}`) ?? [])
    ));
  }, [snapshot.clients, meetings, snapshot.meetingsReady]);
  const tasksReady = snapshot.clientsReady && (snapshot.meetingsReady || snapshot.clients.every(hasCompleteClientSummary));
  return { ...snapshot, meetings, clientTasks, tasksReady };
}
