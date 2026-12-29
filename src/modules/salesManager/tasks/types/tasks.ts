import type { LeadResponse, LeadStatus } from '../../../../types/lead';

export type TaskScheduleFilter = 'Today' | 'Pending' | 'Future 3 Days' | 'Later' | 'Unscheduled';

export interface SalesTask {
  id: string;
  taskKind: 'LEAD' | 'MEETING' | 'CLIENT';
  clientCode?: string;
  clientId?: number;
  historyLoadState?: 'loading' | 'error';
  clientMeetingCount?: number;
  uniqueLeadId?: string;
  meetingCode?: string;
  meetingNumber?: number;
  meetingTitle?: string;
  meetingType?: string;
  meetingStatus?: string;
  verificationStatus?: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'CLARIFICATION';
  verificationPending?: boolean;
  leadCode?: string;
  leadId?: number;
  leadStatus?: LeadStatus;
  prospectDetails?: LeadResponse;
  assignedAt?: string;
  scheduledAt?: string;
  name: string;
  phone: string;
  locationText: string;
  clinicAddress?: string;
  coordinates: {
    latitude: number;
    longitude: number;
  };
  hasLocationPin?: boolean;
  taskLabel: string;
  remarks: string;
  lastUpdated: string;
  lastUpdatedAt?: string;
  nextFollowUpDate: string;
  nextPlanDate?: string;
  schedule: TaskScheduleFilter;
  email?: string;
  leadSource?: string;
}

export const getTaskLeadIdentifier = (task: SalesTask) => (
  task.uniqueLeadId ?? (task.leadId !== undefined ? String(task.leadId) : undefined)
);
