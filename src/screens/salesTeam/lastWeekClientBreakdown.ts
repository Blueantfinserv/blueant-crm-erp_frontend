import { meetingApi, type SalesHierarchyMember } from '../../api/meeting';
import type { RmTlClientDrilldownItemResponse } from '../../api/rmTlDashboardTypes';

// Use exactly the directory behind the Met last week card. Each client belongs
// to one cell: its owner and its most recent conducted meeting in that week.
export async function loadLastWeekClientBreakdown(
  members: readonly SalesHierarchyMember[], dates: readonly string[], expectedCount: number,
  signal: AbortSignal, selectedId?: number,
) {
  const scoped = selectedId === undefined ? members : members.filter(member => member.employeeId === selectedId);
  if (selectedId !== undefined && scoped.length !== 1) throw new Error('Selected member is unavailable.');
  if (!Number.isSafeInteger(expectedCount) || expectedCount < 0 || dates.length !== 7) throw new Error('Met last week total is unavailable.');
  const selected = selectedId === undefined ? undefined : scoped[0];
  const clients = new Map<number, RmTlClientDrilldownItemResponse>();
  let pages = 1;
  for (let page = 0; page < pages; page++) {
    if (signal.aborted) throw new Error('Request cancelled.');
    const response = await meetingApi.getRmTlClients({
      contactFilter: 'MET_LAST_WEEK', page, size: 100,
      ...(selected ? selected.roleCode === 'RELATIONSHIP_MANAGER' ? {rmId: selected.employeeId} : {scId: selected.employeeId} : {}),
    }, signal);
    const data = response.data;
    if (!Array.isArray(data?.content) || !Number.isSafeInteger(data.totalPages) || data.totalPages! < 0
      || data.totalElements !== expectedCount || (data.pageNumber !== undefined && data.pageNumber !== page)) {
      throw new Error('Met last week list and total do not match. Please refresh the dashboard.');
    }
    pages = data.totalPages!;
    for (const client of data.content) {
      if (!Number.isSafeInteger(client.clientId)) throw new Error('Client identity is unavailable.');
      clients.set(client.clientId!, client);
    }
  }
  if (clients.size !== expectedCount) throw new Error('Met last week list is incomplete. Please retry.');
  const counts: Record<string, number> = {};
  for (const member of scoped) {
    if (!Number.isSafeInteger(member.employeeId)) throw new Error('Mapped member identity is unavailable.');
    for (const date of dates) counts[`${member.employeeId}:${date}`] = 0;
  }
  const rows = [...clients.values()];
  let next = 0;
  await Promise.all(Array.from({length: Math.min(3, rows.length)}, async () => {
    while (next < rows.length && !signal.aborted) {
      const client = rows[next++];
      let date = client.lastConductedMeetingDate?.slice(0, 10);
      const candidates = scoped.filter(member => member.roleCode === 'RELATIONSHIP_MANAGER'
        ? client.currentRmId === member.employeeId : client.currentScId === member.employeeId);
      let owner = candidates.length === 1 ? candidates[0] : undefined;
      if (!owner || !date || !dates.includes(date)) {
        const detail = (await meetingApi.getRmTlClient360(client.clientId!, signal)).data;
        if (!detail || (detail.client?.clientId !== undefined && detail.client.clientId !== client.clientId)) throw new Error('Client details could not be confirmed.');
        if (!owner) owner = scoped.find(member => member.employeeCode && member.employeeCode === detail.assignment?.currentOwnerEmployeeCode);
        if (!date || !dates.includes(date)) {
          date = detail.meetings?.filter(meeting => meeting.meetingStatus === 'COMPLETED' && meeting.meetingConducted === 'CONDUCTED')
            .map(meeting => meeting.meetingDate?.slice(0, 10)).filter((day): day is string => Boolean(day && dates.includes(day)))
            .sort().at(-1);
        }
      }
      if (!owner || !date || !dates.includes(date)) throw new Error('A last-week client is missing its member or meeting day.');
      counts[`${owner.employeeId}:${date}`]++;
    }
  }));
  if (signal.aborted) throw new Error('Request cancelled.');
  if (Object.values(counts).reduce((sum, value) => sum + value, 0) !== expectedCount) throw new Error('Met last week breakdown does not match its total.');
  return counts;
}
