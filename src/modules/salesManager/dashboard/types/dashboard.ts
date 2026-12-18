export type TodayOverviewIconName =
  | 'calendar-today'
  | 'calendar-clock'
  | 'account-plus-outline'
  | 'file-document-outline'
  | 'headset'
  | 'star-four-points-outline'
  | 'alert-outline'
  | 'format-list-checks'
  | 'account-multiple-outline';

export type DashboardTaskFilter = 'Today' | 'Pending' | 'Overdue' | 'Task To Do' | 'Future 3 Days' | 'All Task';

export interface TodayOverviewCard {
  id: string;
  title: string;
  value: number | string;
  subtitle?: string;
  icon: TodayOverviewIconName;
  accentColor: string;
  iconBackgroundColor: string;
  cardBackgroundColor: string;
  featured?: boolean;
  scoreDetails?: {
    points: number | null;
    rank: number | null;
    previousWeekPoints: number | null;
  };
}

export interface SalesMetricPeriod {
  label:
    | 'Today'
    | 'This Week'
    | 'Last Month'
    | 'Today Meeting'
    | 'This Week Meeting'
    | 'Last Month Meeting';
  value: number | string;
}

export interface SalesSummaryCard {
  id: string;
  type: 'summary';
  title: string;
  icon: TodayOverviewIconName;
  accentColor: string;
  cardBackgroundColor: string;
  values: readonly SalesMetricPeriod[];
}

export interface QuickAction {
  id: string;
  label: string;
  icon?: TodayOverviewIconName;
  disabled?: boolean;
}

export interface QuickActionsCard {
  id: string;
  type: 'quick-actions';
  title: string;
  accentColor: string;
  cardBackgroundColor: string;
  featured: true;
  actions: readonly QuickAction[];
}

export type SalesActivityCard = SalesSummaryCard | QuickActionsCard;

export type DashboardListPeriod = 'today' | 'thisWeek' | 'thisMonth' | 'lastMonth';

export type DashboardListSelection = {
  contactCycle?: { periodIndex: number; year: number; metric: import('../../../../screens/dashboard/clientContactCycles').ContactCycleMetric };
  period?: DashboardListPeriod;
  meetingNumber?: number;
  meetingCountMode?: 'atLeast' | 'exact';
  meetingStatusCategory?: 'twice' | 'once' | 'notMet' | 'visitedNotMet';
};

export interface DashboardListItem {
  historyBadge?: { label: string; reason: string };
  detailsTask?: import('../../tasks/types/tasks').SalesTask;
  id: string;
  primaryText: string;
  secondaryText: string;
  remarks?: string;
  mobileNumber?: string;
  dateLabel: string;
  dateValue?: string;
  period: DashboardListPeriod;
}

export interface DashboardListCard {
  id: 'lead-collected-list' | 'meeting-done-list' | 'client-created-list' | 'pending-document-list' | 'meeting-number-list' | 'meeting-status-list' | 'other-meeting-list' | 'client-contact-cycle-list';
  title: string;
  icon: TodayOverviewIconName;
  accentColor: string;
  cardBackgroundColor: string;
  metricLabel: string;
  items: readonly DashboardListItem[];
}

export interface DailyConversionPerformance {
  id: string;
  dayLabel: string;
  fullDateLabel: string;
  meetings: number;
  clients: number;
}
