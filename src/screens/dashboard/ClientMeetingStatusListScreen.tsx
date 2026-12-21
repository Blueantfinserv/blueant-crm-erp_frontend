import { useMemo } from 'react';
import { DashboardListScreen } from '../../modules/salesManager/dashboard/components/DashboardListScreen';
import { meetingStatusListCard } from '../../modules/salesManager/dashboard/mock/dashboardListsData';
import type { MeetingStatusCategory } from '../../modules/salesManager/dashboard/meetingTrends';
import { useClientDashboardData } from './useClientDashboardData';
import { getClientMeetingStatusGroups } from './clientMeetingStatus';

export function ClientMeetingStatusListScreen({ employeeCode, category, onBack }: {
  employeeCode?: string; category: MeetingStatusCategory; onBack: () => void;
}) {
  const source = useClientDashboardData(true, employeeCode);
  const ready = (source.performanceClientsReady ?? source.clientsReady) && source.meetingsReady;
  const error = (source.performanceClientError ?? source.clientError) ?? source.meetingError;
  const items = useMemo(() => {
    if (!ready || (category !== 'once' && category !== 'notMet')) return [];
    return getClientMeetingStatusGroups((source.performanceClients ?? source.clients), source.meetings, employeeCode)[category].map(client => ({
      id: client.clientCode || `id:${client.clientId}`,
      primaryText: client.clientName || client.clientCode || 'Unnamed client',
      secondaryText: [client.clientCode, client.location].filter(Boolean).join(' · '),
      mobileNumber: client.mobileNumber || client.alternateMobileNumber,
      dateLabel: category === 'once' ? 'Met in the last 2 months' : 'Not met in the last 2 months',
      period: 'lastMonth' as const,
    }));
  }, [ready, (source.performanceClients ?? source.clients), source.meetings, employeeCode, category]);
  const card = meetingStatusListCard(category);
  return <DashboardListScreen list={{ ...card, title: `${category === 'once' ? 'Once Met' : 'Not Met'} — Last 2 Months`, metricLabel: 'Clients', items }}
    onBack={onBack} externalState={{ loading: !ready && !error, error }} />;
}
