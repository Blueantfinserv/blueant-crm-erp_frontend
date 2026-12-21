import type { TeamProspect } from '../../api/meeting';
import type { LeadResponse } from '../../types/lead';
import { getLeadsByCompletedMeetingCounts, getLeadsByExactCompletedMeetingCounts, mergeConductedMeetings, type ConductedMeetingRecord } from '../../modules/salesManager/dashboard/components/conductedMeetingList';
import { filterActiveProspectMeetings } from '../../modules/salesManager/dashboard/components/meetingProspectHighlight';

export type TeamMeetingPerformance = {
  periodMeetings: ConductedMeetingRecord[];
  meetingCounts: number[];
  exactMeetingCounts: number[];
  exactMeetingsByCount: ConductedMeetingRecord[][];
  outsideMeetingCounts: (number | null)[];
  totalMeetingCount: number;
  conductedMeetings: ConductedMeetingRecord[];
  meetingsByCount: ConductedMeetingRecord[][];
};

const isVerifiedMeeting = (meeting: ConductedMeetingRecord) => (
  meeting.verificationStatus === 'VERIFIED' || Boolean(meeting.verifiedBy)
);

export function getTeamMeetingPerformance(meetings: readonly ConductedMeetingRecord[], prospects: readonly TeamProspect[]): TeamMeetingPerformance {
  const verifiedMeetings = meetings.filter(isVerifiedMeeting);
  const leads: LeadResponse[] = prospects.map(prospect => ({
    leadId: prospect.leadId,
    leadCode: prospect.leadCode,
    mobileNumber: prospect.mobileNumber,
    leadStatus: prospect.leadStatus,
  }));
  const conductedMeetings = mergeConductedMeetings(verifiedMeetings);
  const activeMeetings = filterActiveProspectMeetings(verifiedMeetings, leads);
  const meetingsByCount = getLeadsByCompletedMeetingCounts(activeMeetings);
  const exactMeetingsByCount = getLeadsByExactCompletedMeetingCounts(activeMeetings);
  return {
    periodMeetings: mergeConductedMeetings([...meetings]),
    exactMeetingsByCount,
    exactMeetingCounts: exactMeetingsByCount.map(rows => rows.length),
    meetingCounts: meetingsByCount.map(matches => matches.length),
    outsideMeetingCounts: Array<number>(10).fill(0),
    totalMeetingCount: mergeConductedMeetings(activeMeetings).length,
    conductedMeetings,
    meetingsByCount,
  };
}
