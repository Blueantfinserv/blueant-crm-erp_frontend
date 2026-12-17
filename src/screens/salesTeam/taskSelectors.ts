import type { TeamPendingTask, TeamProspect } from '../../api/meeting';
import { isHiddenCompletedLead, isRemovedLead } from '../../modules/salesManager/tasks/taskMeetingSelectors';
import { isOverdueTaskDate } from '../../modules/salesManager/tasks/overdueTasks';

export type TeamTaskMode = 'all' | 'today' | 'pending' | 'overdue' | 'week' | 'metLastWeek' | 'notMet2' | 'notMet4';
export const teamCalendarDate = (now = new Date()) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(now);
const dateOnly = (value?: string | null) => value?.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
export function previousTeamWeek(today = teamCalendarDate()) {
  const monday = new Date(`${today}T00:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  const end = new Date(monday); end.setUTCDate(end.getUTCDate() - 1);
  monday.setUTCDate(monday.getUTCDate() - 7);
  return { start: monday.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
}
export const teamProspectKey = (record: TeamProspect) => record.leadId !== undefined
  ? `id:${record.leadId}` : record.uniqueLeadId ? `uuid:${record.uniqueLeadId}` : record.leadCode ? `code:${record.leadCode}` : null;

export function teamTaskBuckets(prospects: readonly TeamProspect[], now = new Date()) {
  const today = teamCalendarDate(now);
  const lastWeek = previousTeamWeek(today);
  // Existing SM helper uses local calendar components. Anchor it to the IST day.
  const calendarNow = new Date(`${today}T12:00:00`);
  const result: { all: TeamProspect[]; today: TeamPendingTask[]; pending: TeamPendingTask[]; overdue: TeamPendingTask[]; week: TeamProspect[]; metLastWeek: TeamProspect[] } = { all: [], today: [], pending: [], overdue: [], week: [], metLastWeek: [] };
  const seen = new Set<string>();
  for (const prospect of prospects) {
    const key = teamProspectKey(prospect);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.all.push(prospect);
    if (isHiddenCompletedLead(prospect.leadStatus) || isRemovedLead(prospect.leadStatus)) continue;
    const updated = dateOnly(prospect.lastUpdatedDate);
    // User-defined weekly heuristic: updated in the previous IST Mon-Sun AND conducted.
    // The prospect list currently exposes a completed count, not a conducted flag.
    // Prefer an explicit flag if supplied; otherwise use positive completed count as the indicator.
    const conducted = typeof prospect.meetingConducted === 'string'
      ? prospect.meetingConducted.trim().toUpperCase() === 'CONDUCTED'
      : typeof prospect.completedMeetingsCount === 'number' && prospect.completedMeetingsCount > 0;
    if (updated && updated >= lastWeek.start && updated <= lastWeek.end && conducted) result.metLastWeek.push(prospect);
    else result.week.push(prospect);
    // Match SM: only SCHEDULED, non-intro meetings replace the standalone lead task.
    const active = prospect.activeMeetingStatus === 'SCHEDULED'
      && Boolean(prospect.activeMeetingCode || prospect.activeMeetingId)
      && !/intro/i.test(prospect.activeMeetingTitle ?? '');
    const due = active
      ? dateOnly(prospect.dueDate ?? prospect.nextFollowupDate)
      : dateOnly(prospect.nextFollowupDate ?? prospect.dueDate ?? prospect.assignmentDate ?? prospect.assignedAt);
    // Record-edit lastUpdatedDate and backend overdue booleans are deliberately unused.
    const reference = active
      ? prospect.lastVerifiedDate ?? prospect.assignmentDate ?? prospect.assignedAt
      : prospect.assignmentDate ?? prospect.assignedAt;
    const overdue = isOverdueTaskDate(reference ?? undefined, calendarNow);
    const task: TeamPendingTask = {
      ...prospect,
      taskType: active ? 'MEETING_TASK' : 'LEAD_TASK',
      ...(active ? { meetingId: prospect.activeMeetingId ?? undefined, meetingCode: prospect.activeMeetingCode ?? undefined,
        meetingTitle: prospect.activeMeetingTitle ?? undefined, meetingNumber: prospect.activeMeetingNumber ?? undefined,
        meetingStatus: prospect.activeMeetingStatus ?? undefined } : {}),
      dueDate: due,
    };
    if (due === today) result.today.push(task);
    if (overdue) result.overdue.push(task);
    if (!overdue && ((due && due < today) || (!active && !due))) result.pending.push(task);
  }
  return result;
}
