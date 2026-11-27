import type { ClientMeetingVerificationResponse } from '../../types/crm';
import type { MeetingResponse } from '../../types/meeting';

// Verification answers must not fall back to original RM/SC meeting fields.
export const clientVerificationAnswers = (
  entry: ClientMeetingVerificationResponse & Pick<MeetingResponse, 'meetingTiming' | 'verificationMeetingDate'>,
): Pick<MeetingResponse, 'meetingTiming' | 'verificationMeetingDate' | 'verificationRemarks'> => {
  const fields: Pick<MeetingResponse, 'meetingTiming' | 'verificationMeetingDate' | 'verificationRemarks'> = {};
  if (entry.meetingTiming !== undefined) fields.meetingTiming = entry.meetingTiming;
  else if (Object.prototype.hasOwnProperty.call(entry, 'meetingTime')) {
    const time = entry.meetingTime;
    fields.meetingTiming = typeof time === 'string' ? time : time?.hour != null
      ? [time.hour, time.minute ?? 0, time.second ?? 0].map(value => String(value).padStart(2, '0')).join(':') : '';
  }
  if (entry.verificationMeetingDate !== undefined) fields.verificationMeetingDate = entry.verificationMeetingDate;
  else if (Object.prototype.hasOwnProperty.call(entry, 'newMeetingDate')) fields.verificationMeetingDate = entry.newMeetingDate ?? null;
  if (entry.verificationRemarks?.trim()) fields.verificationRemarks = entry.verificationRemarks;
  else if (Object.prototype.hasOwnProperty.call(entry, 'remarks')) fields.verificationRemarks = entry.remarks ?? '';
  else if (Object.prototype.hasOwnProperty.call(entry, 'verificationRemarks')) fields.verificationRemarks = entry.verificationRemarks ?? '';
  return fields;
};
