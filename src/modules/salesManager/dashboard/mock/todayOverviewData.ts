import { TodayOverviewCard } from '../types/dashboard';

export const todayOverviewData: readonly TodayOverviewCard[] = [
  {
    id: 'todays-meetings',
    title: "Today's Task",
    value: '-',
    icon: 'calendar-today',
    accentColor: '#2563EB',
    iconBackgroundColor: '#EFF6FF',
    cardBackgroundColor: '#F8FBFF',
  },
  {
    id: 'pending-meetings',
    title: 'Pending Task',
    value: '-',
    icon: 'calendar-clock',
    accentColor: '#F59E0B',
    iconBackgroundColor: '#FFFBEB',
    cardBackgroundColor: '#FFFCF5',
  },
  {
    id: 'pending-client-creation',
    title: 'Pending Client Creation',
    value: '-',
    icon: 'account-plus-outline',
    accentColor: '#8B5CF6',
    iconBackgroundColor: '#F5F3FF',
    cardBackgroundColor: '#FAF8FF',
  },
  {
    id: 'pending-documents',
    title: 'Pending Documents',
    value: '-',
    icon: 'file-document-outline',
    accentColor: '#F97316',
    iconBackgroundColor: '#FFF7ED',
    cardBackgroundColor: '#FFFAF5',
  },
  {
    id: 'current-score',
    title: 'Current Score',
    value: '-',
    icon: 'star-four-points-outline',
    accentColor: '#16A34A',
    iconBackgroundColor: '#F0FDF4',
    cardBackgroundColor: '#F5FCF7',
    featured: true,
    scoreDetails: {
      points: null,
      rank: null,
      previousWeekPoints: null,
    },
  },
];

export function smTaskOverviewCards(counts: { today: number; overdue: number; pending: number; taskToDo: number; future: number; allTasks: number }): readonly TodayOverviewCard[] {
  return [
    { ...todayOverviewData[0], value: counts.today },
    { ...todayOverviewData[1], title: 'Overdue Task', value: counts.overdue, icon: 'alert-outline', accentColor: '#DC2626', iconBackgroundColor: '#FFF1F2', cardBackgroundColor: '#FFF5F6' },
    { ...todayOverviewData[0], id: 'normal-pending-tasks', title: 'Pending Task', value: counts.pending },
    { id: 'task-to-do', title: 'Total Task Due', value: counts.taskToDo, icon: 'format-list-checks', accentColor: '#0F172A', iconBackgroundColor: '#EFF6FF', cardBackgroundColor: '#F8FAFF' },
    { id: 'future-3-days', title: 'Upcoming Meetings', value: counts.future, icon: 'calendar-clock', accentColor: '#EA8800', iconBackgroundColor: '#FFF7ED', cardBackgroundColor: '#FFFAF3' },
    { id: 'all-task', title: 'All Task', value: counts.allTasks, icon: 'account-multiple-outline', accentColor: '#0062FF', iconBackgroundColor: '#EFF6FF', cardBackgroundColor: '#F4F8FF' },
    todayOverviewData[4],
  ];
}
