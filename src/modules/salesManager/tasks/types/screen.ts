import type { ClientHistoryReadCycle } from '../../../../services/ClientHistoryService';
import type { SalesTask } from './tasks';
import type { TaskTypeFilter } from '../mock/taskFilterOptions';

export type SalesManagerTasksProps = {
  active?: boolean;
  historyCycle?: ClientHistoryReadCycle;
  onCreateNewLead?: () => void;
  onUpdateMeeting?: (lead: SalesTask) => void;
  onOpenLeadDetails?: (lead: SalesTask) => void;
  includeClientTasks?: boolean;
  reuseLoadedData?: boolean;
  initialTaskType?: TaskTypeFilter;
  allTaskMode?: boolean;
  taskToDoMode?: boolean;
  todaysTaskMode?: boolean;
  pendingTaskMode?: boolean;
  overdueTaskMode?: boolean;
  future3DaysTaskMode?: boolean;
  allLeadsMode?: boolean;
};
