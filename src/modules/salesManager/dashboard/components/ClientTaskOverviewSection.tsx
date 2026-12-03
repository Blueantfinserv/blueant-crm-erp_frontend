import { useMemo } from 'react';
import { useSalesManagerTasks } from '../../tasks/hooks/useSalesManagerTasks';
import { getTaskOverviewCounts } from '../../tasks/taskFilters';
import { smTaskOverviewCards } from '../mock/todayOverviewData';
import type { DashboardTaskFilter } from '../types/dashboard';
import { TodayOverviewSection } from './TodayOverviewSection';
import { useClientDashboardData } from '../../../../screens/dashboard/useClientDashboardData';

export function ClientTaskOverviewSection({ onOpenTaskFilter, employeeCode }: { onOpenTaskFilter: (filter: DashboardTaskFilter) => void; employeeCode?: string }) {
  const { tasks, leadState, meetingState } = useSalesManagerTasks({ includeClientTasks: false, allTaskMode: true, reuseLoadedData: true });
  const source = useClientDashboardData(true, employeeCode);
  const cards = useMemo(() => {
    const result = smTaskOverviewCards(getTaskOverviewCounts([...tasks, ...source.clientTasks]));
    const incomplete = !source.tasksReady || !leadState.timestamp || !meetingState.timestamp;
    return result.map(card => card.scoreDetails ? card
      : card.id === 'all-task' && source.clientsReady && leadState.timestamp && meetingState.timestamp
        ? { ...card, value: tasks.length + source.clients.length }
        : incomplete ? { ...card, value: '—' } : card);
  }, [tasks, source.clientTasks, source.tasksReady, source.clientsReady, source.clients.length, leadState.timestamp, meetingState.timestamp]);
  return <TodayOverviewSection cards={cards} onOpenTaskFilter={onOpenTaskFilter} dashboardLayout />;
}
