import type { ClientProfileResponse, FamilyDetailResponse, FamilyRelationship } from '../types/crm';

type ClientPage = { content: ClientProfileResponse[]; totalPages: number; number?: number };
export async function loadFamilyClientDirectory(
  fetchPage: (page: number) => Promise<ClientPage>,
  valid: () => boolean,
  publish: (clients: ClientProfileResponse[], complete: boolean) => void,
) {
  const pages = new Map<number, ClientPage>();
  const snapshot = () => [...new Map([...pages.entries()].sort(([a], [b]) => a - b)
    .flatMap(([, page]) => page.content).filter(client => client.id !== undefined && client.clientCode)
    .map(client => [client.id!, client])).values()];
  const read = async (page: number) => {
    const result = await fetchPage(page);
    if (result.number !== undefined && result.number !== page) throw new Error('Client search returned an incorrect page. Please retry.');
    if (valid()) pages.set(page, result);
    return result;
  };
  if (!valid()) return;
  const first = await read(0);
  if (!valid()) return;
  publish(snapshot(), first.totalPages <= 1);
  let next = 1;
  let failure: unknown;
  const worker = async () => {
    while (valid() && !failure && next < first.totalPages) {
      try {
        await read(next++);
        if (valid()) publish(snapshot(), pages.size >= first.totalPages);
      } catch (error) { failure = error; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, Math.max(0, first.totalPages - 1)) }, worker));
  if (valid() && failure) throw failure;
}

type FamilyApi = {
  getAssignedClientProfile: (code: string) => Promise<ClientProfileResponse>;
  createFamily: (name: string) => Promise<FamilyDetailResponse>;
  getFamily: (code: string) => Promise<FamilyDetailResponse>;
  addFamilyMember: (code: string, id: number, relationship: FamilyRelationship, head?: boolean) => Promise<unknown>;
};

// Re-read both memberships before writing. Never move a client between families.
// Publish created families immediately so a partially failed operation can be retried.
export async function linkFamilyClients(options: {
  currentCode: string; selectedCode: string; familyName: string; knownFamilyCode?: string;
  selectedExpectedFamilyCode?: string;
  currentRelationship: FamilyRelationship; selectedRelationship: FamilyRelationship;
}, api: FamilyApi, onFamily: (family: FamilyDetailResponse) => void = () => undefined) {
  if (options.currentCode === options.selectedCode) throw new Error('Choose a different client.');
  const [current, selected] = await Promise.all([
    api.getAssignedClientProfile(options.currentCode), api.getAssignedClientProfile(options.selectedCode),
  ]);
  if (!current.id || !selected.id || current.id === selected.id) throw new Error('Two distinct clients with valid client IDs are required.');
  if (current.clientCode !== options.currentCode || selected.clientCode !== options.selectedCode) throw new Error('Client identity changed. Please reload and select again.');
  if ((options.knownFamilyCode && current.familyCode && options.knownFamilyCode !== current.familyCode)
    || (options.selectedExpectedFamilyCode !== undefined && options.selectedExpectedFamilyCode !== (selected.familyCode || ''))) {
    throw new Error('Family membership changed since selection. Refresh the family and search again before adding.');
  }
  let code = current.familyCode || options.knownFamilyCode || selected.familyCode;
  if ((current.familyCode && code !== current.familyCode) || (selected.familyCode && code !== selected.familyCode)) {
    throw new Error('These clients belong to different families. Moving or merging families is not supported.');
  }
  let family: FamilyDetailResponse;
  if (!code) {
    if (!options.familyName.trim()) throw new Error('Enter a family name.');
    family = await api.createFamily(options.familyName.trim());
    code = family.familyCode;
    if (!code) throw new Error('The created family has no family code. Reload before retrying.');
    onFamily(family);
  } else family = await api.getFamily(code);
  for (const [client, relationship] of [[current, options.currentRelationship], [selected, options.selectedRelationship]] as const) {
    const present = family.members?.some(member => member.membershipStatus !== 'INACTIVE' && (member.clientId === client.id || member.clientCode === client.clientCode));
    if (!present) {
      await api.addFamilyMember(code, client.id!, relationship, false);
      family = await api.getFamily(code);
      onFamily(family);
    }
  }
  const confirmed = await api.getFamily(code);
  if (![current, selected].every(client => confirmed.members?.some(member => member.membershipStatus !== 'INACTIVE'
    && (member.clientId === client.id || member.clientCode === client.clientCode)))) {
    throw new Error('The family was updated, but both memberships could not be confirmed. Refresh before retrying.');
  }
  onFamily(confirmed);
  return confirmed;
}
