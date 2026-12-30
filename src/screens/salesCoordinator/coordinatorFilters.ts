import type { LeadResponse } from '../../types/lead';
import type { MeetingResponse } from '../../types/meeting';
import type { MeetingColumnFilter } from './coordinatorTypes';
import { assignedEmployeeDisplayName, meetingRole } from './coordinatorUtils';

export const leadCardTone = (lead: LeadResponse) => [...String(lead.assignedByEmployeeCode ?? lead.assignedByEmployeeName ?? '')].reduce((total, character) => total + character.charCodeAt(0), 0) % 4;

export const filterMeetingRecords = (items: readonly MeetingResponse[], filters: MeetingColumnFilter, namesByCode?: ReadonlyMap<string, string>) => items.filter((meeting) => Object.entries(filters).every(([key, filter]) => {
  if (key === 'meetingDate' && filter?.startsWith('range:')) {
    const [from, to] = filter.slice(6).split(',');
    const date = String(meeting.meetingDate ?? '');
    return (!from || date >= from) && (!to || date <= to);
  }
  const choices = filter?.split('|').filter(Boolean) ?? [];
  const current = String(key === 'employeeName' ? assignedEmployeeDisplayName(meeting, namesByCode) ?? ''
    : key === 'meetingTitle' ? meeting.isClientMeeting ? 'Client Meeting' : meeting.meetingTitle ?? meeting.meetingType ?? ''
    : key === 'employeeRole' ? meetingRole(meeting)
      : key === 'aloneWith' ? meeting.aloneWith ?? meeting.meetingWith
        : key === 'nextMeetingDate' ? meeting.nextMeetingDate ?? meeting.nextFollowupDate
          : meeting[key as keyof MeetingResponse] ?? '').toLowerCase();
  return !choices.length || choices.some((choice) => {
    const selected = choice.toLowerCase();
    if (key === 'employeeName' && meeting.isClientMeeting && meeting.assignedToMatches?.some(name =>
      name.trim().replace(/\s+/g, ' ').toLowerCase() === choice.trim().replace(/\s+/g, ' ').toLowerCase())) return true;
    if (key === 'meetingConducted') return current === selected;
    if (key === 'meetingTitle') return current.trim().replace(/\s+/g, ' ') === selected.trim().replace(/\s+/g, ' ');
    return key === 'employeeName' ? current === selected || current.startsWith(`${selected} `) || selected.startsWith(`${current} `) : current.includes(selected);
  });
}));
