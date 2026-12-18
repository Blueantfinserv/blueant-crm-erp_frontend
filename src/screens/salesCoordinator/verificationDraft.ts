import type { MeetingVerificationRequest } from '../../types/meeting';
import type { ClientMeetingVerificationRequest } from '../../types/crm';
import type { ClientVerificationForm, VerificationForm } from './coordinatorTypes';
import { isVerificationFieldVisible, timeText } from './coordinatorUtils';

export function leadDraftPayload(form: VerificationForm): MeetingVerificationRequest {
  return Object.fromEntries(Object.entries(form).filter(([key, value]) => value.trim() && isVerificationFieldVisible(key as keyof VerificationForm, form.meetingWith)).concat(
    form.meetingWith ? [['aloneWith', form.meetingWith === 'SELF' ? 'SELF' : 'SOMEONE']] : [],
  ));
}

const draftTime = (value: Parameters<typeof timeText>[0]) => {
  const text = timeText(value);
  return /^\d{2}:\d{2}$/.test(text) ? `${text}:00` : text;
};

export function restoreLeadDraft(form: VerificationForm, data: Partial<MeetingVerificationRequest>): VerificationForm {
  const next = { ...form };
  for (const key of Object.keys(next) as (keyof VerificationForm)[]) {
    if (data[key] !== undefined && data[key] !== null) next[key] = key === 'meetingTiming' ? draftTime(data[key]) : String(data[key]);
  }
  if (!data.meetingWith && data.aloneWith) next.meetingWith = data.aloneWith === 'SELF' ? 'SELF' : 'SOMEONE_ELSE';
  return next;
}

export function clientDraftPayload(form: ClientVerificationForm): ClientMeetingVerificationRequest {
  return {
    ...Object.fromEntries(Object.entries({ newMeetingDate: form.newMeetingDate, meetingDate: form.meetingDate, meetingTime: form.meetingTime,
      blueantAppUsed: form.blueantAppUsed, aloneWith: form.aloneWith, businessGenerated: form.businessGenerated,
      remarks: form.remarks, nextFollowupDate: form.nextFollowupDate,
      ...(form.aloneWith === 'SOMEONE' ? { personName: form.personName, position: form.position.replace(/_/g, ' ') } : {}),
    }).filter(([, value]) => value.trim())),
    businessItems: form.businessGenerated === 'YES' ? form.businessItems.map(item => {
      const amount = item.amount.trim() ? Number(item.amount) : null;
      if (amount !== null && (!Number.isFinite(amount) || amount < 0)) throw new Error('Enter a valid business amount before saving Hold.');
      return { businessType: item.businessType, amount };
    }) : [],
  };
}

export function restoreClientDraft(form: ClientVerificationForm, data: Partial<ClientMeetingVerificationRequest>): ClientVerificationForm {
  const next = { ...form };
  const fields = ['newMeetingDate', 'meetingDate', 'blueantAppUsed', 'aloneWith', 'businessGenerated', 'remarks', 'personName', 'position'] as const;
  for (const key of fields) if (data[key] !== undefined && data[key] !== null) next[key] = String(data[key]);
  if (data.meetingTime != null) next.meetingTime = draftTime(data.meetingTime);
  if (data.nextFollowupDate != null) next.nextFollowupDate = data.nextFollowupDate;
  if (data.businessItems) next.businessItems = data.businessItems.map(item => ({ businessType: item.businessType ?? '', amount: item.amount == null ? '' : String(item.amount) }));
  return next;
}
