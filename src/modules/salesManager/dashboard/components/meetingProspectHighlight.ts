import type { LeadResponse } from '../../../../types/lead';
import type { MeetingResponse } from '../../../../types/meeting';
import type { DashboardListItem } from '../types/dashboard';
import { getLeadsByCompletedMeetingCount, type ConductedMeetingRecord } from './conductedMeetingList';
import { getActionableTaskMeetings, isHiddenCompletedLead, isRemovedLead } from '../../tasks/taskMeetingSelectors';

const sameProspect = (left: { leadId?: number; leadCode?: string }, right: { leadId?: number; leadCode?: string }) => (
  (left.leadId !== undefined && right.leadId === left.leadId)
  || Boolean(left.leadCode && right.leadCode === left.leadCode)
);

export function createMeetingProspectHighlighter(leads: readonly LeadResponse[], currentMeetings: readonly MeetingResponse[], ready: boolean) {
  const actionableMeetings = ready ? getActionableTaskMeetings(currentMeetings, leads) : [];
  return (meeting: ConductedMeetingRecord): DashboardListItem['historyBadge'] => {
    if (!ready) return undefined;
    let lead = leads.find(lead => sameProspect(meeting, lead));
    // Some older history rows have only a phone number. Match it only when unambiguous.
    if (!lead && meeting.leadId === undefined && !meeting.leadCode && meeting.mobileNumber) {
      const phone = meeting.mobileNumber.replace(/\D/g, '');
      const matches = phone ? leads.filter(lead => lead.mobileNumber?.replace(/\D/g, '') === phone) : [];
      if (matches.length === 1) lead = matches[0];
    }
    if (lead && isHiddenCompletedLead(lead.leadStatus)) return {
      label: 'Converted client', reason: 'Excluded from active prospects; past meetings are retained.',
    };
    if (lead && isRemovedLead(lead.leadStatus)) return {
      label: lead.leadStatus?.includes('NOT_INTERESTED') ? 'Not interested' : 'Removed prospect',
      reason: 'Excluded from active prospects; past meetings are retained.',
    };
    if (lead || actionableMeetings.some(current => sameProspect(meeting, current))) return undefined;
    return { label: 'Not in current prospect list', reason: 'This prospect appears in meeting history but not in the current active prospect data.' };
  };
}

export function getOutsideProspectMeetingCounts(verifiedMeetings: readonly ConductedMeetingRecord[], leads: readonly LeadResponse[], currentMeetings: readonly MeetingResponse[], ready: boolean, maxMeetingCount = 10): (number | null)[] {
  if (!ready) return Array<number | null>(maxMeetingCount).fill(null);
  const highlight = createMeetingProspectHighlighter(leads, currentMeetings, true);
  return Array.from({ length: maxMeetingCount }, (_, index) =>
    getLeadsByCompletedMeetingCount(verifiedMeetings, index + 1).filter(meeting => highlight(meeting)).length);
}

/** Graphs and their drilldowns include only leads still in the active prospect roster. */
export function filterActiveProspectMeetings<T extends ConductedMeetingRecord>(meetings: readonly T[], leads: readonly LeadResponse[]): T[] {
  const outside = createMeetingProspectHighlighter(leads, [], true);
  return meetings.filter(meeting => !outside(meeting));
}
