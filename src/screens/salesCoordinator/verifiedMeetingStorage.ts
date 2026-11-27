import { SecureStorageService } from '../../services/SecureStorageService';
import type { MeetingResponse } from '../../types/meeting';
import { VERIFIED_CLIENT_MEETINGS_STORAGE_PREFIX } from './coordinatorConstants';

export const parseStoredVerifiedClientMeetings = (value: string | null): MeetingResponse[] => {
  try {
    const parsed = value ? JSON.parse(value) : [];
    return Array.isArray(parsed) ? parsed.filter((item): item is MeetingResponse => Boolean(item && typeof item === 'object' && item.isClientMeeting && item.meetingCode)) : [];
  } catch { return []; }
};

export const mergeVerifiedMeetings = (...groups: readonly MeetingResponse[][]): MeetingResponse[] => Array.from(groups.flat().reduce((records, meeting) => {
  const key = meeting.meetingCode ?? `${meeting.id ?? ''}:${meeting.clientName ?? ''}:${meeting.meetingDate ?? ''}`;
  // A verification response can intentionally contain only PC answers. Do not let its absent
  // profile values erase already-loaded client information.
  const merged = { ...(records.get(key) ?? {}) } as MeetingResponse;
  Object.entries(meeting).forEach(([field, value]) => {
    if (value !== undefined && value !== null && value !== '') (merged as Record<string, unknown>)[field] = value;
  });
  records.set(key, merged);
  return records;
}, new Map<string, MeetingResponse>()).values());

// Legacy global/current/employee caches are never trusted. One envelope is scoped to
// this login lifecycle and user; a browser restart requires a fresh server snapshot.
const STORAGE_KEY = `${VERIFIED_CLIENT_MEETINGS_STORAGE_PREFIX}.session`;
export const verifiedClientStorageKeys = (_employeeId?: string) => [STORAGE_KEY];
const owner = async (employeeId?: string) => {
  const user = await SecureStorageService.getUserData();
  const token = await SecureStorageService.getToken();
  if (!user || !token || employeeId && employeeId !== user.employeeId) return null;
  return `${SecureStorageService.getSessionScope()}:${user.id}:${user.employeeId ?? ''}`;
};
export const loadStoredVerifiedClientMeetings = async (employeeId?: string): Promise<MeetingResponse[]> => {
  const scope = await owner(employeeId);
  if (!scope) return [];
  const raw = await SecureStorageService.getPersistentItem(STORAGE_KEY);
  if (scope !== await owner(employeeId)) return [];
  try {
    const envelope = JSON.parse(raw ?? 'null');
    return envelope?.scope === scope ? parseStoredVerifiedClientMeetings(JSON.stringify(envelope.records)) : [];
  } catch { return []; }
};
export const saveStoredVerifiedClientMeetings = async (records: MeetingResponse[], employeeId?: string) => {
  const scope = await owner(employeeId);
  if (!scope) return;
  await SecureStorageService.setPersistentItem(STORAGE_KEY, JSON.stringify({ scope, records: records.filter(item => item.isClientMeeting && item.verificationStatus !== 'REJECTED') }));
  if (scope !== await owner(employeeId)) await SecureStorageService.removePersistentItem(STORAGE_KEY);
};
