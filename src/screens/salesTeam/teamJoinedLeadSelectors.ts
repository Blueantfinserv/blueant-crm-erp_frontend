import type { SalesHierarchyMember, TeamProspect } from '../../api/meeting';
import type { ConductedMeetingRecord } from '../../modules/salesManager/dashboard/components/conductedMeetingList';
import { isConductedMeeting } from '../../modules/salesManager/dashboard/components/conductedMeetingList';
import { isHiddenCompletedLead, isRemovedLead } from '../../modules/salesManager/tasks/taskMeetingSelectors';
import { SecureStorageService } from '../../services/SecureStorageService';

export type TeamJoinedLeadMetric = {
  employeeId: number;
  employeeName: string;
  activeLeadCount: number;
  joinedLeadCount: number;
};

export type TeamJoinedLeadDetails = TeamJoinedLeadMetric & {
  joinedLeads: readonly TeamProspect[];
};

const metricCache = new Map<string, readonly TeamJoinedLeadMetric[]>();
SecureStorageService.subscribeSessionChanges(() => metricCache.clear());

export const getCachedTeamJoinedLeadMetrics = (identity: string) => metricCache.get(identity) ?? null;
export const cacheTeamJoinedLeadMetrics = (identity: string, metrics: readonly TeamJoinedLeadMetric[]) => {
  metricCache.set(identity, metrics);
};

type LeadMatch = { key: string; employeeId: number };

const leadKey = (lead: TeamProspect) => lead.leadId != null
  ? `id:${lead.leadId}`
  : lead.leadCode?.trim() ? `code:${lead.leadCode.trim()}`
    : lead.uniqueLeadId?.trim() ? `unique:${lead.uniqueLeadId.trim()}` : null;

export function buildTeamJoinedLeadDetails(
  members: readonly SalesHierarchyMember[],
  prospects: readonly TeamProspect[],
  meetings: readonly ConductedMeetingRecord[],
): TeamJoinedLeadDetails[] {
  const eligibleMembers = [...new Map(members
    .filter(member => Number.isSafeInteger(member.employeeId) && member.employeeId! > 0
      && ['SM', 'SALES_MANAGER'].includes(member.roleCode ?? ''))
    .map(member => [member.employeeId!, member])).values()]
    .sort((a, b) => (a.employeeName ?? '').localeCompare(b.employeeName ?? ''));
  const memberById = new Map(eligibleMembers.map(member => [member.employeeId!, member.employeeId!]));
  const memberByCode = new Map(eligibleMembers
    .filter(member => member.employeeCode?.trim())
    .map(member => [member.employeeCode!.trim(), member.employeeId!]));
  const activeLeads = new Map<number, Map<string, TeamProspect>>(eligibleMembers.map(member => [member.employeeId!, new Map()]));
  const joinedLeadKeys = new Map<number, Set<string>>(eligibleMembers.map(member => [member.employeeId!, new Set()]));
  const leadsById = new Map<number, LeadMatch>();
  const leadsByCode = new Map<string, LeadMatch>();
  const leadsByUniqueId = new Map<string, LeadMatch>();

  for (const prospect of prospects) {
    if (isHiddenCompletedLead(prospect.leadStatus) || isRemovedLead(prospect.leadStatus)) continue;
    const employeeId = (prospect.assignedSalesPersonId != null
      ? memberById.get(prospect.assignedSalesPersonId)
      : undefined)
      ?? (prospect.assignedEmployeeCode?.trim() ? memberByCode.get(prospect.assignedEmployeeCode.trim()) : undefined);
    const key = leadKey(prospect);
    if (employeeId === undefined || !key) continue;

    const aliases = [
      prospect.leadId != null ? leadsById.get(prospect.leadId) : undefined,
      prospect.leadCode?.trim() ? leadsByCode.get(prospect.leadCode.trim()) : undefined,
      prospect.uniqueLeadId?.trim() ? leadsByUniqueId.get(prospect.uniqueLeadId.trim()) : undefined,
    ].filter((match): match is LeadMatch => match !== undefined);
    const existing = aliases[0];
    if (aliases.some(match => match.key !== existing?.key || match.employeeId !== existing?.employeeId)
      || (existing && existing.employeeId !== employeeId)) continue;

    const match = existing ?? { key, employeeId };
    const activeMemberLeads = activeLeads.get(employeeId);
    if (activeMemberLeads && !activeMemberLeads.has(match.key)) activeMemberLeads.set(match.key, prospect);
    if (prospect.leadId != null) leadsById.set(prospect.leadId, match);
    if (prospect.leadCode?.trim()) leadsByCode.set(prospect.leadCode.trim(), match);
    if (prospect.uniqueLeadId?.trim()) leadsByUniqueId.set(prospect.uniqueLeadId.trim(), match);
  }

  for (const meeting of meetings) {
    if (meeting.aloneWith?.trim().toUpperCase() !== 'SOMEONE'
      || !isConductedMeeting(meeting)
      || !(meeting.verificationStatus?.trim().toUpperCase() === 'VERIFIED' || Boolean(meeting.verifiedBy))) continue;

    const meetingEmployeeId = (meeting.employeeCode?.trim() ? memberByCode.get(meeting.employeeCode.trim()) : undefined)
      ?? (meeting.assignedEmployeeCode?.trim() ? memberByCode.get(meeting.assignedEmployeeCode.trim()) : undefined);
    if (meetingEmployeeId === undefined) continue;

    const idMatch = meeting.leadId != null ? leadsById.get(meeting.leadId) : undefined;
    const codeMatch = meeting.leadCode?.trim() ? leadsByCode.get(meeting.leadCode.trim()) : undefined;
    if (idMatch && codeMatch && (idMatch.key !== codeMatch.key || idMatch.employeeId !== codeMatch.employeeId)) continue;
    const match = idMatch ?? codeMatch;
    if (match?.employeeId === meetingEmployeeId) joinedLeadKeys.get(meetingEmployeeId)?.add(match.key);
  }

  return eligibleMembers.map(member => {
    const activeMemberLeads = activeLeads.get(member.employeeId!);
    const joinedKeys = joinedLeadKeys.get(member.employeeId!);
    const joinedLeads = [...(activeMemberLeads ?? [])]
      .filter(([key]) => joinedKeys?.has(key))
      .map(([, prospect]) => prospect);
    return {
      employeeId: member.employeeId!,
      employeeName: member.employeeName?.trim() || member.employeeCode?.trim() || 'Sales Manager',
      activeLeadCount: activeMemberLeads?.size ?? 0,
      joinedLeadCount: joinedKeys?.size ?? 0,
      joinedLeads,
    };
  });
}

export function buildTeamJoinedLeadMetrics(
  members: readonly SalesHierarchyMember[],
  prospects: readonly TeamProspect[],
  meetings: readonly ConductedMeetingRecord[],
): TeamJoinedLeadMetric[] {
  return buildTeamJoinedLeadDetails(members, prospects, meetings).map(({ joinedLeads, ...metric }) => metric);
}
