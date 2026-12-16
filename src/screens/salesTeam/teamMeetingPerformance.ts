import type { TeamProspect } from '../../api/meeting';
import type { MeetingSummary } from '../../types/meeting';
import type { LeadResponse } from '../../types/lead';
import { getLeadsByCompletedMeetingCounts, mergeConductedMeetings, type ConductedMeetingRecord } from '../../modules/salesManager/dashboard/components/conductedMeetingList';
import { getOutsideProspectMeetingCounts } from '../../modules/salesManager/dashboard/components/meetingProspectHighlight';

export type TeamMeetingPerformance = {
  meetingCounts: number[];
  outsideMeetingCounts: (number | null)[];
  totalMeetingCount: number;
  conductedMeetings: ConductedMeetingRecord[];
  meetingsByCount: ConductedMeetingRecord[][];
};

const isVerifiedMeeting = (meeting: ConductedMeetingRecord) => (
  meeting.verificationStatus === 'VERIFIED' || Boolean(meeting.verifiedBy)
);

export function getTeamMeetingPerformance(meetings: readonly MeetingSummary[], prospects: readonly TeamProspect[]): TeamMeetingPerformance {
  const verifiedMeetings = meetings.filter(isVerifiedMeeting);
  const leads: LeadResponse[] = prospects.map(prospect => ({
    leadId: prospect.leadId,
    leadCode: prospect.leadCode,
    mobileNumber: prospect.mobileNumber,
    leadStatus: prospect.leadStatus,
  }));
  const conductedMeetings = mergeConductedMeetings(verifiedMeetings);
  const meetingsByCount = getLeadsByCompletedMeetingCounts(verifiedMeetings);
  return {
    meetingCounts: meetingsByCount.map(matches => matches.length),
    outsideMeetingCounts: getOutsideProspectMeetingCounts(verifiedMeetings, leads, [], true),
    totalMeetingCount: conductedMeetings.length,
    conductedMeetings,
    meetingsByCount,
  };
}
