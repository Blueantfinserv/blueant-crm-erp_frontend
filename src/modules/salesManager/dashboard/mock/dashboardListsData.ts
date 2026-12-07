import { DashboardListCard } from '../types/dashboard';
import type { MeetingStatusCategory } from '../meetingTrends';

export const otherMeetingListCard: DashboardListCard = {
  id: 'other-meeting-list', title: 'Other Meetings', icon: 'account-multiple-outline',
  accentColor: '#16A34A', cardBackgroundColor: '#F1FAF3', metricLabel: 'Joined Meetings', items: [],
};

const meetingStatusStyles: Record<MeetingStatusCategory, { title: string; label: string; accentColor: string; cardBackgroundColor: string }> = {
  visitedNotMet: { title: 'Visited but not met – Last 30 Days', label: 'Visited but not met Leads', accentColor: '#D97706', cardBackgroundColor: '#FFFBEB' },
  twice: { title: 'Twice Met – Last 30 Days', label: 'Twice Met Leads', accentColor: '#1266F1', cardBackgroundColor: '#F0F6FF' },
  once: { title: 'Once Met – Last 30 Days', label: 'Once Met Leads', accentColor: '#8754F7', cardBackgroundColor: '#F5F0FF' },
  notMet: { title: 'Not Met – Last 30 Days', label: 'Not Met Leads', accentColor: '#EF4444', cardBackgroundColor: '#FFF3F3' },
};

export function meetingStatusListCard(category: MeetingStatusCategory): DashboardListCard {
  const status = meetingStatusStyles[category];
  return {
    id: 'meeting-status-list',
    title: status.title,
    icon: category === 'twice' ? 'account-multiple-outline' : category === 'once' ? 'calendar-today' : 'alert-outline',
    accentColor: status.accentColor,
    cardBackgroundColor: status.cardBackgroundColor,
    metricLabel: status.label,
    items: [],
  };
}

export const dashboardListsData: readonly DashboardListCard[] = [
  {
    id: 'lead-collected-list',
    title: 'Assigned Prospects List',
    icon: 'account-plus-outline',
    accentColor: '#2563EB',
    cardBackgroundColor: '#F8FBFF',
    metricLabel: 'Assigned Prospects',
    items: [],
  },
  {
    id: 'meeting-done-list',
    title: 'Meeting Conducted List',
    icon: 'calendar-today',
    accentColor: '#16A34A',
    cardBackgroundColor: '#F5FCF7',
    metricLabel: 'Meetings Conducted',
    items: [],
  },
  {
    id: 'client-created-list',
    title: 'Client Created List',
    icon: 'star-four-points-outline',
    accentColor: '#8B5CF6',
    cardBackgroundColor: '#FAF8FF',
    metricLabel: 'Clients Created',
    items: [],
  },
  {
    id: 'pending-document-list',
    title: 'Pending Document List',
    icon: 'file-document-outline',
    accentColor: '#F97316',
    cardBackgroundColor: '#FFFAF5',
    metricLabel: 'Pending Documents',
    items: [],
  },
];
