import { clientMeetingApi } from '../../api/clientMeeting';
import { meetingApi } from '../../api/meeting';
import type { ClientMeetingResponse } from '../../types/crm';

export async function loadDashboardMeetings(employeeCode: string, signal: AbortSignal): Promise<ClientMeetingResponse[]> {
  const [clients, leads] = await Promise.all([
    loadClientMeetings(employeeCode, signal), loadLeadMeetings(employeeCode, signal),
  ]);
  return [...clients, ...leads];
}

async function loadLeadMeetings(employeeCode: string, signal: AbortSignal): Promise<ClientMeetingResponse[]> {
  const read = async (page: number) => {
    const response = await meetingApi.search({ employeeCodes: [employeeCode] }, page, 100, signal);
    if (!Array.isArray(response.data?.content)) throw new Error('Lead meeting summary is incomplete. Please retry.');
    return response.data;
  };
  const first = await read(0);
  const records = [...first.content!];
  const totalPages = first.totalPages ?? Math.ceil((first.totalElements ?? records.length) / 100);
  let next = 1;
  await Promise.all(Array.from({ length: Math.min(3, Math.max(0, totalPages - 1)) }, async () => {
    while (next < totalPages) records.push(...(await read(next++)).content!);
  }));
  return records.filter(record => record.employeeCode === employeeCode).map(record => ({
    ...record,
    clientCode: record.leadId != null ? `lead:${record.leadId}` : record.leadCode ? `lead-code:${record.leadCode}` : undefined,
    assignedEmployeeCode: record.employeeCode,
    meetingTime: typeof record.meetingTime === 'string' ? record.meetingTime : undefined,
    verificationStatus: record.verificationStatus === 'CLARIFICATION' ? undefined : record.verificationStatus,
  }));
}

async function loadClientMeetings(employeeCode: string, signal: AbortSignal): Promise<ClientMeetingResponse[]> {
  const first = await clientMeetingApi.searchVerifications({ employeeCode }, 0, 100, signal);
  if (!Array.isArray(first.content)) throw new Error('Meeting summary is incomplete. Please retry.');
  const records = [...(first.content ?? [])];
  const totalPages = first.totalPages ?? Math.ceil((first.totalElements ?? first.content.length) / 100);
  let next = 1;
  const worker = async () => {
    while (next < totalPages) {
      const page = next++;
      const response = await clientMeetingApi.searchVerifications({ employeeCode }, page, 100, signal);
      if (!Array.isArray(response.content)) throw new Error('Meeting summary page is incomplete. Please retry.');
      records.push(...(response.content ?? []));
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, Math.max(0, totalPages - 1)) }, worker));
  return records.filter(record => record.assignedEmployeeCode === employeeCode).map(record => ({ ...record,
    meetingDate: record.meetingDate ?? record.newMeetingDate,
    nextPlanDate: record.nextPlanDate ?? record.nextFollowupDate,
    mobileNumber: record.mobileNumber ?? record.clientMobileNumber,
    meetingStatus: (record as { meetingStatus?: string }).meetingStatus ?? record.clientMeetingStatus,
    meetingTime: typeof record.meetingTime === 'string' ? record.meetingTime : undefined,
    verificationStatus: record.verificationStatus === 'VERIFIED' || record.verificationStatus === 'PENDING' || record.verificationStatus === 'REJECTED' ? record.verificationStatus : undefined,
  }));
}
