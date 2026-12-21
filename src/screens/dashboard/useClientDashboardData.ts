import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { loadDashboardMeetings } from './clientDashboardMeetings';
import { clientHistoryService } from '../../services/ClientHistoryService';
import { loadClientTaskQueue, mapClientTaskWithHistory } from '../../modules/salesManager/tasks/clientTaskData';
import { hasCompleteClientSummary, mapClientToSalesTask } from '../../modules/salesManager/tasks/taskMappers';
import type { ClientMeetingResponse, ClientWorkFollowResponse } from '../../types/crm';
import { ClientDashboardStore } from './clientDashboardStore';
import { leadSearchService } from '../../services/LeadSearchService';
import { meetingService } from '../../services/MeetingService';
import { buildMeetingPerformanceDirectory } from './meetingPerformanceDirectory';

const subscribeLeads = (listener: () => void) => leadSearchService.subscribe(listener);
const getLeads = () => leadSearchService.getState();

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
  const leadState = useSyncExternalStore(subscribeLeads, getLeads, getLeads);
  useEffect(() => {
    if (!enabled || !employeeCode) return;
    // The parent establishes the authenticated employee scope first.
    void Promise.resolve().then(() => clientDashboardStore.ensure(employeeCode));
    void Promise.resolve().then(() => leadSearchService.ensureLoaded());
    let previousMeetings = meetingService.getState().meetings;
    const unsubscribeMeetings = meetingService.subscribe(state => {
      if (state.meetings === previousMeetings) return;
      previousMeetings = state.meetings;
      void clientDashboardStore.ensure(employeeCode, true);
    });
    const subscription = AppState.addEventListener('change', next => { if (next === 'active') void clientDashboardStore.ensure(employeeCode, true); });
    return () => { subscription.remove(); unsubscribeMeetings(); };
  }, [enabled, employeeCode, scope]);
  const meetings = useMemo(() => {
    const byId = new Map(snapshot.clients.filter(client => client.clientId != null).map(client => [client.clientId, client]));
    return snapshot.meetings.map(meeting => {
      const lead = leadState.leads.find(lead => meeting.clientCode === (lead.leadId != null ? `lead:${lead.leadId}` : `lead-code:${lead.leadCode}`));
      const convertedClient = lead?.leadStatus === 'CONVERTED' && lead.mobileNumber
        ? snapshot.clients.find(client => client.mobileNumber?.replace(/\D/g, '') === lead.mobileNumber!.replace(/\D/g, '')) : undefined;
      const client = convertedClient ?? (meeting.clientId != null ? byId.get(meeting.clientId) : undefined);
      return { ...meeting, clientCode: convertedClient?.clientCode ?? meeting.clientCode ?? client?.clientCode, clientName: meeting.clientName ?? client?.clientName };
    });
  }, [snapshot.clients, snapshot.meetings, leadState.leads]);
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
  const performanceClients = useMemo(() => buildMeetingPerformanceDirectory(snapshot.clients, leadState.leads, employeeCode), [snapshot.clients, leadState.leads, employeeCode]);
  return { ...snapshot, meetings, clientTasks, tasksReady, performanceClients,
    performanceClientsReady: snapshot.clientsReady && Boolean(leadState.timestamp) && !leadState.error,
    performanceClientError: snapshot.clientError ?? leadState.error };
}
