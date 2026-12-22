// UpdateClientRequest fields from the backend schema. Assignment/family names and
// document metadata use separate workflows and must not appear editable here.
export const CRM_CLIENT_EDIT_FIELDS = new Set([
  'clientStatus', 'clientName', 'mobileNumber', 'email', 'panNumber', 'amc', 'scheme',
  'investmentType', 'clientSince', 'relationshipManagerId', 'crmOwnerId', 'speciality',
  'location', 'clinicAddress', 'alternateMobileNumber', 'dateOfBirth', 'actualDateOfBirth',
  'occupation', 'motherName', 'placeOfBirth', 'residentialAddress', 'correspondenceAddress',
  'officeAddress', 'city', 'state', 'pinCode', 'clientSource', 'sourceDescription',
  'expectedMaxSIP', 'firstInvestmentAmount', 'investwellId', 'bestTimeToMeet', 'assignmentDate',
  'remarks', 'familyHeadName', 'familyDetails', 'applicationReceivedDate', 'applicationMode',
  'investmentTypes', 'clientReportDate', 'paymentStatus', 'paymentAmount', 'paymentDate',
  'paymentReference', 'nominees', 'familyCode',
]);

export function crmClientEditPayload(draft: Record<string, string>, profile: Record<string, unknown>) {
  const payload: Record<string, unknown> = {};
  for (const [key, raw] of Object.entries(draft)) {
    if (!CRM_CLIENT_EDIT_FIELDS.has(key)) continue;
    const value = raw.trim();
    const previous = Array.isArray(profile[key]) ? (profile[key] as unknown[]).join(', ') : String(profile[key] ?? '');
    if (value === previous.trim()) continue;
    if (key === 'applicationMode' && value.length > 1000) throw new Error('Other Important Information must be 1000 characters or fewer.');
    if (['expectedMaxSIP', 'firstInvestmentAmount', 'paymentAmount', 'relationshipManagerId', 'crmOwnerId'].includes(key)) {
      if (!value || !Number.isFinite(Number(value)) || Number(value) < 0) throw new Error(`Enter a valid number for ${key}.`);
      payload[key] = Number(value);
    } else if (key === 'investmentTypes') payload[key] = value.split(',').map(item => item.trim()).filter(Boolean);
    else payload[key] = value;
  }
  const nominees = profile.nominees as Record<string, unknown>[] | undefined;
  if (nominees?.length) {
    let changed = false;
    const updated = nominees.map((nominee, index) => {
      const result: Record<string, unknown> = { ...nominee };
      for (const field of ['nomineeName', 'relationship', 'dateOfBirth', 'contactNumber', 'isMinor', 'guardianName', 'guardianRelationship', 'guardianContact']) {
        const raw = draft[`nominee_${index}_${field}`];
        if (raw === undefined || raw.trim() === String(nominee[field] ?? '').trim()) continue;
        changed = true;
        if (field === 'isMinor' && !['true', 'false'].includes(raw.trim())) throw new Error('Minor must be true or false.');
        result[field] = field === 'isMinor' ? raw.trim() === 'true' : raw.trim();
      }
      return result;
    });
    if (changed) payload.nominees = updated;
  }
  return payload;
}

// Confirm persisted values using the profile endpoint, rather than treating a 200
// response (which may be partial) as proof that every edit was retained.
export async function saveCrmClientProfile(
  profile: import('../types/crm').ClientProfileResponse,
  draft: Record<string, string>,
  api: Pick<typeof import('../api/crmAssignment').crmAssignmentApi, 'updateClientProfile' | 'getAssignedClientProfile'>,
) {
  if (!profile.id || !profile.clientCode) throw new Error('Client ID or client code is unavailable. Reload the profile before editing.');
  const payload = crmClientEditPayload(draft, profile as unknown as Record<string, unknown>);
  if (!Object.keys(payload).length) return profile;
  await api.updateClientProfile(profile.id, payload);
  let fresh: import('../types/crm').ClientProfileResponse;
  try { fresh = await api.getAssignedClientProfile(profile.clientCode); }
  catch { throw new Error('Save was submitted, but the updated profile could not be reloaded. Retry or reopen the profile to confirm the saved data.'); }
  if ((fresh.id !== undefined && fresh.id !== profile.id) || (fresh.clientCode && fresh.clientCode !== profile.clientCode)) throw new Error('Updated client identity does not match. Reload the profile before retrying.');
  const matches = (expected: unknown, actual: unknown): boolean => {
    if (Array.isArray(expected)) return Array.isArray(actual) && expected.length === actual.length && expected.every((value, index) => matches(value, actual[index]));
    if (expected && typeof expected === 'object') return Boolean(actual && typeof actual === 'object') && Object.entries(expected).every(([key, value]) => matches(value, (actual as Record<string, unknown>)[key]));
    if (expected === '') return actual === '' || actual === null || actual === undefined;
    return typeof expected === 'number' ? Number(actual) === expected : String(expected).trim() === String(actual ?? '').trim();
  };
  const missing = Object.keys(payload).filter(key => !matches(payload[key], (fresh as unknown as Record<string, unknown>)[key]));
  if (missing.length) throw new Error(`The server did not retain these changes: ${missing.join(', ')}. Your edits are still open; please retry or contact the backend team.`);
  return { ...profile, ...fresh };
}
