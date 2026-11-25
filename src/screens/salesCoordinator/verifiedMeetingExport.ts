import type { MeetingResponse } from '../../types/meeting';
import type { ClientMeetingResponse, ClientProfileResponse } from '../../types/crm';

// Recover profile PANs and missing business metadata without changing rows, filters or remarks.
// Lookups are scoped to this export; failures are retried on the next export.
export async function resolveVerifiedExportPans(
  meetings: readonly MeetingResponse[],
  api: { getMeeting: (code: string) => Promise<ClientMeetingResponse>; getProfile: (code: string) => Promise<ClientProfileResponse> },
  onProgress: (done: number, total: number) => void = () => undefined,
) {
  const result = meetings.map(meeting => ({ ...meeting }));
  const missing = result.filter(meeting => !meeting.panNumber?.trim() && (meeting.isClientMeeting || meeting.clientCode));
  const needsBusinessDetails = (meeting: MeetingResponse) => !meeting.meetingMode || !meeting.businessGenerated?.trim()
    || (meeting.businessGenerated.trim().toUpperCase() === 'YES' && !meeting.businessItems?.length);
  const pending = result.filter(meeting => (meeting.isClientMeeting || meeting.clientCode)
    && (!meeting.panNumber?.trim() || needsBusinessDetails(meeting)));
  const profiles = new Map<string, Promise<ClientProfileResponse>>();
  const details = new Map<string, Promise<ClientMeetingResponse>>();
  let next = 0;
  let done = 0;
  onProgress(0, pending.length);
  const worker = async () => {
    while (next < pending.length) {
      const meeting = pending[next++];
      try {
        if (!meeting.panNumber?.trim()) {
        let code = meeting.clientCode?.trim();
        if (!code && meeting.meetingCode) {
          let request = details.get(meeting.meetingCode);
          if (!request) { request = api.getMeeting(meeting.meetingCode); details.set(meeting.meetingCode, request); }
          const detail = await request;
          if (detail.meetingCode && detail.meetingCode !== meeting.meetingCode) throw new Error('Meeting identity mismatch');
          code = detail.clientCode?.trim();
          if (detail.panNumber?.trim()) meeting.panNumber = detail.panNumber.trim();
        }
        if (!meeting.panNumber?.trim() && code) {
          let request = profiles.get(code);
          if (!request) { request = api.getProfile(code); profiles.set(code, request); }
          const profile = await request;
          if (profile.clientCode && profile.clientCode !== code) throw new Error('Client identity mismatch');
          if (profile.panNumber?.trim()) meeting.panNumber = profile.panNumber.trim();
        }
        }
      } catch { /* Keep the row; report unresolved PANs rather than substituting a phone/name match. */ }
      if (needsBusinessDetails(meeting) && meeting.meetingCode) {
        try {
          let request = details.get(meeting.meetingCode);
          if (!request) { request = api.getMeeting(meeting.meetingCode); details.set(meeting.meetingCode, request); }
          const detail = await request;
          if ((detail.meetingCode && detail.meetingCode !== meeting.meetingCode)
            || (meeting.clientCode && detail.clientCode && meeting.clientCode !== detail.clientCode)) throw new Error('Meeting identity mismatch');
          meeting.meetingMode ||= detail.meetingMode as MeetingResponse['meetingMode'];
          meeting.businessGenerated ||= detail.businessGenerated;
          if (!meeting.businessItems?.length) meeting.businessItems = detail.businessItems;
          if (!meeting.businessTypes?.length) meeting.businessTypes = detail.businessTypes;
          meeting.investmentType ||= detail.investmentType;
          meeting.investmentAmount ??= detail.investmentAmount;
        } catch { /* Unavailable business values stay blank; never infer No or invent amounts. */ }
      }
      onProgress(++done, pending.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, pending.length) }, worker));
  return { meetings: result, unresolved: missing.filter(meeting => !meeting.panNumber?.trim()).length };
}

export const VERIFIED_MEETING_EXPORT_HEADERS = [
  'Name', 'PAN Number', 'Sales Person / RM / SC Name', 'Meeting Date', 'Next Plan Date',
  'Remarks RM / SC', 'Remarks PC', 'Address', 'Location',
  'Meeting Mode', 'Business Generated', 'Business Categories', 'Investment Type', 'Total Investment Amount',
  'SIP Amount', 'Lumpsum Amount', 'Insurance Amount', 'Shares Amount', 'Loan Amount', 'Service Request', 'Broker Change',
  // 'Mobile Number',
  // 'Meeting Code',
  // 'Meeting Status',
  // 'Verification Status',
  // 'Verified By',
  // 'Verification Date',
  // 'Meeting Number',
  // 'Clinic Address',
  // 'Meeting Type',
  // 'Meeting Location',
  // 'Lead Code',
  // 'Lead ID',
  // 'Email',
  // 'Alternate Mobile Number',
] as const;

function businessCells(meeting: MeetingResponse): (string | number)[] {
  const generated = meeting.businessGenerated?.trim().toUpperCase();
  const answer = generated === 'YES' ? 'Yes' : generated === 'NO' ? 'No' : '';
  if (generated !== 'YES') return [answer, ...Array(10).fill('')];
  const items = meeting.businessItems ?? [];
  const types = [...new Set([...items.map(item => item.businessType), ...(meeting.businessTypes ?? [])])];
  const label = (type: string) => {
    const item = items.find(item => item.businessType === type);
    const name = item?.displayName || type.replace(/_/g, ' ');
    const legacy = ['SIP', 'LUMP_SUM', 'INSURANCE', 'SHARES', 'LOAN', 'SERVICE_REQUEST', 'BROKER_CHANGE'].includes(type);
    return !legacy && item?.amount != null ? `${name} (${item.amount})` : name;
  };
  const monetary = items.filter(item => item.amount !== null && Number.isFinite(item.amount));
  const amount = (type: string) => {
    const matching = monetary.filter(item => item.businessType === type);
    return matching.length ? matching.reduce((total, item) => total + item.amount!, 0) : '';
  };
  return [answer, types.map(label).join('; '), meeting.investmentType ?? '',
    monetary.length ? monetary.reduce((total, item) => total + item.amount!, 0) : meeting.investmentAmount ?? '',
    ...['SIP', 'LUMP_SUM', 'INSURANCE', 'SHARES', 'LOAN'].map(amount),
    types.includes('SERVICE_REQUEST') ? 'Yes' : '', types.includes('BROKER_CHANGE') ? 'Yes' : ''];
}

// Export exactly the matching verified records in their current order, across all UI pages.
// Missing PC answers stay blank rather than reusing the sales person's remarks.
export const verifiedMeetingExportRows = (meetings: readonly MeetingResponse[]) => meetings.map(meeting => [
  meeting.clientName ?? '',
  meeting.panNumber ?? '',
  meeting.employeeName ?? meeting.assignedEmployeeName ?? '',
  meeting.meetingDate ?? '',
  meeting.nextMeetingDate ?? '',
  (meeting.isClientMeeting ? meeting.meetingRemarks ?? meeting.remarks : meeting.remarks ?? meeting.meetingRemarks) ?? meeting.discussion ?? '',
  meeting.verificationRemarks ?? '',
  meeting.residentialAddress ?? meeting.address ?? meeting.clinicAddress ?? '',
  meeting.currentCity ?? meeting.location ?? meeting.meetingLocation ?? '',
  meeting.meetingMode ?? '',
  ...businessCells(meeting),
  // meeting.mobileNumber ?? '',
  // meeting.meetingCode ?? '',
  // meeting.meetingStatus ?? '',
  // meeting.verificationStatus ?? '',
  // meeting.verifiedBy ?? '',
  // meeting.meetingVerificationDate ?? '',
  // meeting.meetingNumber ?? '',
  // meeting.clinicAddress ?? '',
  // meeting.meetingType ?? '',
  // meeting.meetingLocation ?? meeting.location ?? meeting.currentCity ?? '',
  // meeting.leadCode ?? '',
  // meeting.leadId ?? '',
  // meeting.email ?? '',
  // meeting.alternateMobileNumber ?? '',
]);
