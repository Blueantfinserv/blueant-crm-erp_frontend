import type { ClientMeetingResponse, ClientProfileResponse, FamilyDetailResponse } from '../types/crm';

export const crmClientFamilyProfile = (profile: ClientProfileResponse, family: FamilyDetailResponse): ClientProfileResponse => {
  if (profile.familyCode && family.familyCode !== profile.familyCode) throw new Error('Family details do not match this client.');
  const member = family.members?.find(item => item.membershipStatus !== 'INACTIVE'
    && ((profile.id !== undefined && item.clientId === profile.id) || Boolean(profile.clientCode && item.clientCode === profile.clientCode)));
  const isHead = (profile.id !== undefined && family.familyHeadClientId === profile.id)
    || Boolean(profile.clientCode && family.familyHeadClientCode === profile.clientCode)
    || member?.isFamilyHead === true;
  return { ...profile, familyName: family.familyName ?? profile.familyName,
    familyHeadName: family.familyHeadClientName || (isHead ? profile.clientName : profile.familyHeadName),
    relationshipToHead: isHead ? 'SELF' : member?.relationshipToHead ?? profile.relationshipToHead,
    isFamilyHead: isHead,
  };
};
import type { SalesTask } from '../modules/salesManager/tasks/types/tasks';
import { mapClientToSalesTask } from '../modules/salesManager/tasks/taskMappers';
import { latestClientMeeting } from '../utils/clientHistorySelectors';
import { formatTimestamp } from '../modules/salesManager/tasks/taskDateUtils';

export const crmClientDetailTask = (profile: ClientProfileResponse, history: readonly ClientMeetingResponse[]): SalesTask => {
  const latest = latestClientMeeting(history);
  const task = mapClientToSalesTask({
    clientId: profile.id, clientCode: profile.clientCode,
    clientName: profile.clientName, mobileNumber: profile.mobileNumber,
    location: profile.location ?? profile.city,
    clinicAddress: profile.clinicAddress ?? profile.officeAddress,
    assignmentDate: profile.assignmentDate ?? profile.assignedAt,
    activeMeetingCode: latest?.meetingCode,
    activeMeetingNumber: latest?.meetingNumber,
    activeMeetingDate: latest?.nextPlanDate,
  }, 0);
  return {
    ...task, email: profile.email,
    remarks: latest?.remarks?.trim() || profile.remarks?.trim() || 'No meeting remarks recorded.',
    lastUpdated: formatTimestamp(latest?.meetingDate ?? profile.assignmentDate ?? profile.assignedAt),
  };
};

export const mergeCrmClientProfile = (existing: ClientProfileResponse, fresh: ClientProfileResponse): ClientProfileResponse => ({
  ...existing,
  ...Object.fromEntries(Object.entries(fresh).filter(([, value]) => value !== undefined && value !== null)),
});
