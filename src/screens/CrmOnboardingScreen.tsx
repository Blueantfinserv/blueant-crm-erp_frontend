import { platformShadow } from '../theme/shadow';
import { Surface } from '../components/ui/Surface';
import { palette, fontTokens } from '../theme/designTokens';
import { CrmClientDetailsDialog } from './CrmClientDetailsDialog';
import { isPcOnlyAssignedLead } from './assignedLeadWorkspace';
import { CrmAssignedClientPages, assignedClientPageRows, CRM_ASSIGNED_CLIENT_PAGE_SIZE } from './crmAssignedClientPages';
import { CrmAssignedToDropdown } from './CrmAssignedToDropdown';
import { buildCrmAssignedClientExport } from './crmAssignedClientExport';
import { buildCrmAssignedLeadExport } from './crmAssignedLeadExport';
import { downloadCsv, exportDatePart, exportNamePart } from './salesCoordinator/coordinatorExport';
import { styles as pcHistoryStyles } from './salesCoordinatorStyles';
import { LeadHistoryContent } from './salesCoordinator/components/LeadHistory';
import { leadApi } from '../api/lead';
import { meetingApi } from '../api/meeting';
import type { MeetingResponse } from '../types/meeting';
import { parsePastedDate } from '../utils/parsePastedDate';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Platform, Animated, Easing, Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Button as Pressable } from '../components/ui/Button';
import { Input as TextInput } from '../components/ui/Input';
import { SearchField } from '../components/ui/SearchField';
import { Picker } from '@react-native-picker/picker';
import * as DocumentPicker from 'expo-document-picker';
import { Icon } from 'react-native-paper';
import { crmAssignmentApi, type ClientDocumentType } from '../api/crmAssignment';
import { clientMeetingApi } from '../api/clientMeeting';
import { leadSearchApi } from '../api/leadSearch';
import { SecureStorageService } from '../services/SecureStorageService';
import type { LeadResponse } from '../types/lead';
import type { ClientProfileResponse, ClientRegistrationRequest, CrmAssignmentTarget, CrmPhysicalLeadRequest } from '../types/crm';
import { theme } from '../theme/theme';
import { useAppTheme } from '../theme/ThemeProvider';

export type CrmTab = 'assignClients' | 'assignedClients' | 'assign' | 'assigned';
export const CRM_TABS: readonly { key: CrmTab; label: string; icon: string }[] = [
  { key: 'assignClients', label: 'Assign Clients', icon: 'account-plus-outline' },
  { key: 'assignedClients', label: 'Assigned Clients', icon: 'account-arrow-right-outline' },
  { key: 'assign', label: 'Assign Leads', icon: 'account-plus-outline' },
  { key: 'assigned', label: 'Assigned Leads', icon: 'account-arrow-right-outline' },
];

type ClientFormSection = 'basic' | 'personal' | 'source' | 'investment' | 'family' | 'nominee' | 'documents' | 'assignment';
type CrmAssignForm = {
  clientName: string; mobileNumber: string; location: string; clinicAddress: string;
  speciality: string; salesPersonEmployeeCode: string; alternateMobileNumber: string; email: string;
  remarks: string; bestTimeToMeet: string; assignedAt: string;
  panNumber: string; dateOfBirth: string; motherName: string; placeOfBirth: string; occupation: string;
  actualDateOfBirth: string;
  familyHeadName: string; familyDetails: string; residentialAddress: string; correspondenceAddress: string; officeAddress: string;
  city: string; state: string; pinCode: string; clientSource: string; sourceDescription: string;
  applicationReceivedDate: string; applicationMode: string;
  expectedMaxSIP: string; investwellId: string; clientReportDate: string;
  familyCode: string; newFamilyName: string; relationshipToHead: string; designateAsHead: string;
  nomineeName: string; nomineeRelationship: string; nomineeDateOfBirth: string; nomineeContactNumber: string; nomineePanNumber: string;
  panDocumentReference: string; aadhaarDocumentReference: string; passportDocumentReference: string; chequeDocumentReference: string; signatureDocumentReference: string; otherDocumentReference: string;
  panDocumentName: string; aadhaarDocumentName: string; passportDocumentName: string; chequeDocumentName: string; signatureDocumentName: string; otherDocumentName: string;
};
type AssignedClient = CrmAssignForm & {
  id: string;
  clientId?: number;
  clientCode?: string;
  salesPersonId?: number;
  assignedEmployeeName?: string;
  assignedEmployeeRole?: CrmAssignmentTarget['role'];
  status: 'ASSIGNED';
  profile?: ClientProfileResponse;
};
const parseStoredAssignedClients = (value: string | null): AssignedClient[] => {
  try {
    const parsed = value ? JSON.parse(value) : [];
    return Array.isArray(parsed) ? parsed as AssignedClient[] : [];
  } catch {
    return [];
  }
};
const resolveAssignedClientTarget = (client: AssignedClient, targets: readonly CrmAssignmentTarget[]): AssignedClient => {
  const employeeCode = client.salesPersonEmployeeCode?.trim().toUpperCase();
  const target = targets.find((item) => (
    (employeeCode && item.employeeCode.trim().toUpperCase() === employeeCode)
    || (client.salesPersonId !== undefined && item.id === client.salesPersonId)
  ));
  const savedEmployeeRole = assignedClientRole(client.assignedEmployeeRole);
  const providedName = client.assignedEmployeeName?.trim();
  const normalizeEmployeeCode = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const nameIsEmployeeCode = Boolean(employeeCode && providedName
    && normalizeEmployeeCode(providedName) === normalizeEmployeeCode(employeeCode));
  // Employee code is authoritative: use its current directory display name so
  // a stale local spelling cannot create a second dropdown option.
  return {
    ...client,
    assignedEmployeeName: target?.fullName ?? (nameIsEmployeeCode ? undefined : providedName),
    assignedEmployeeRole: target?.role ?? savedEmployeeRole,
  };
};
type AssignmentFilters = { search: string; assignedTo: string; role: string; from: string; to: string };
type AssignmentFilterItem = { name?: string; mobile?: string; panNumber?: string; assignedTo?: string; role?: string; assignedAt?: string };
const DATE_FORM_FIELDS = new Set<keyof CrmAssignForm>([
  'dateOfBirth', 'actualDateOfBirth', 'applicationReceivedDate', 'clientReportDate',
  'nomineeDateOfBirth',
]);

const localToday = () => { const date = new Date(); return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const emptyForm = (): CrmAssignForm => ({
  clientName: '', mobileNumber: '', location: '', clinicAddress: '', speciality: '', salesPersonEmployeeCode: '', alternateMobileNumber: '', email: '', remarks: '', bestTimeToMeet: '', assignedAt: localToday(),
  panNumber: '', dateOfBirth: '', actualDateOfBirth: '', motherName: '', placeOfBirth: '', occupation: '', familyHeadName: '', familyDetails: '', residentialAddress: '', correspondenceAddress: '', officeAddress: '', city: '', state: '', pinCode: '', clientSource: '', sourceDescription: '', applicationReceivedDate: '', applicationMode: '', expectedMaxSIP: '', investwellId: '', clientReportDate: '', familyCode: '', newFamilyName: '', relationshipToHead: '', designateAsHead: '', nomineeName: '', nomineeRelationship: '', nomineeDateOfBirth: '', nomineeContactNumber: '', nomineePanNumber: '', panDocumentReference: '', aadhaarDocumentReference: '', passportDocumentReference: '', chequeDocumentReference: '', signatureDocumentReference: '', otherDocumentReference: '', panDocumentName: '', aadhaarDocumentName: '', passportDocumentName: '', chequeDocumentName: '', signatureDocumentName: '', otherDocumentName: '',
});
const roleLabel = (role: CrmAssignmentTarget['role']) => role === 'RELATIONSHIP_MANAGER' ? 'RM' : 'SC';
const roleName = (role: CrmAssignmentTarget['role']) => role === 'RELATIONSHIP_MANAGER' ? 'Relationship Manager' : 'Sales Coordinator';
// CRM assignments intentionally use this frontend-maintained employee list.
const CRM_ASSIGNMENT_TARGETS: readonly CrmAssignmentTarget[] = [
  { id: 0, employeeCode: 'DG1906', fullName: 'DG1906', role: 'SALES_COORDINATOR' },
  { id: 0, employeeCode: 'ST3007', fullName: 'Shachi Tomar', role: 'SALES_COORDINATOR' },
  { id: 0, employeeCode: 'AP2605', fullName: 'AP2605', role: 'RELATIONSHIP_MANAGER' },
  { id: 0, employeeCode: 'VA0607', fullName: 'VA0607', role: 'RELATIONSHIP_MANAGER' },
  { id: 0, employeeCode: 'RK2303', fullName: 'RK2303', role: 'RELATIONSHIP_MANAGER' },
  { id: 0, employeeCode: 'YK0509', fullName: 'YK0509', role: 'RELATIONSHIP_MANAGER' },
  { id: 0, employeeCode: 'SP2007', fullName: 'SP2007', role: 'RELATIONSHIP_MANAGER' },
  { id: 0, employeeCode: 'TS1208', fullName: 'TS1208', role: 'RELATIONSHIP_MANAGER' },
  { id: 0, employeeCode: 'AT1404', fullName: 'AT1404', role: 'RELATIONSHIP_MANAGER' },
  { id: 0, employeeCode: 'MK1908', fullName: 'MK1908', role: 'RELATIONSHIP_MANAGER' },
  { id: 0, employeeCode: 'RK0502', fullName: 'RK0502', role: 'RELATIONSHIP_MANAGER' },
  { id: 0, employeeCode: 'AKS0108', fullName: 'AKS0108', role: 'RELATIONSHIP_MANAGER' },
];
const CRM_LEGACY_ASSIGNMENT_TARGETS: readonly CrmAssignmentTarget[] = [
  { id: 0, employeeCode: 'MS0508', fullName: 'MS0508', role: 'SALES_COORDINATOR' },
];
const CRM_KNOWN_ASSIGNMENT_TARGETS = [...CRM_ASSIGNMENT_TARGETS, ...CRM_LEGACY_ASSIGNMENT_TARGETS];
const ASSIGNED_CLIENTS_STORAGE_PREFIX = 'blueant.crm.assignedClients';
const CLIENT_FORM_DRAFT_STORAGE_PREFIX = 'blueant.crm.clientAssignmentDraft';
type ClientFormDraft = { form?: Partial<CrmAssignForm>; section?: ClientFormSection };
const parseStoredClientFormDraft = (value: string | null): ClientFormDraft | null => {
  try {
    const parsed = value ? JSON.parse(value) : null;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as ClientFormDraft : null;
  } catch {
    return null;
  }
};
const show = (value?: string | null) => value?.trim() || '-';
const roleCode = (value?: string) => String(value ?? '').trim().toUpperCase().replace(/[\s-]+/g, '_');
const assignedClientRole = (value?: string): CrmAssignmentTarget['role'] | undefined => {
  const role = roleCode(value);
  if (role === 'RM' || role === 'RELATIONSHIP_MANAGER') return 'RELATIONSHIP_MANAGER';
  if (role === 'SC' || role === 'SALES_COORDINATOR') return 'SALES_COORDINATOR';
  return undefined;
};
const messageFor = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Please try again.';
const emptyAssignmentFilters = (): AssignmentFilters => ({ search: '', assignedTo: '', role: '', from: '', to: '' });
const CLIENT_FORM_SECTIONS: readonly { key: ClientFormSection; label: string }[] = [
  { key: 'basic', label: 'Basic Client Details' }, { key: 'personal', label: 'PAN Details & Address' }, { key: 'investment', label: 'Investment Details' }, { key: 'family', label: 'Family Details' }, { key: 'nominee', label: 'Nominee Details' }, { key: 'documents', label: 'Documents' }, { key: 'assignment', label: 'Assignment Details' }, { key: 'source', label: 'Source & Application' },
];
const CLIENT_LOCATIONS: readonly string[] = [
  'Gurugam', 'Noida', 'Greater Noida', 'Old Ghaziabad', 'New Ghaziabad', 'Dwarka',
  'Central Delhi', 'East Delhi', 'Faridabad', 'Out Of City', 'Out Of Country',
];
const CLIENT_PROFESSIONS: readonly string[] = [
  'Gov. job', 'Private Sector', 'Professional', 'Medical Profession', 'Business',
  'House Wife', 'Student', 'Retired', 'Not Working',
];

const CLIENT_SECTION_INTRO: Record<ClientFormSection, { title: string; subtitle: string }> = {
  basic: { title: 'Basic Client Details', subtitle: 'Enter the client’s contact, clinic and meeting preference details.' },
  personal: { title: 'PAN Details & Address', subtitle: 'Add personal identification and address information.' },
  source: { title: 'Source & Application', subtitle: 'Record the source and application information.' },
  investment: { title: 'Investment Details', subtitle: 'Add investment preferences.' },
  family: { title: 'Family Details', subtitle: 'Add family information when it is available.' },
  nominee: { title: 'Nominee Details', subtitle: 'Add the nominee information.' },
  documents: { title: 'Documents', subtitle: 'Upload client documents for verification.' },
  assignment: { title: 'Assignment Details', subtitle: 'Select the RM or SC and complete the client assignment.' },
};
const CLIENT_FORM_REQUIRED_FIELDS: readonly (keyof CrmAssignForm)[] = [
  'clientName', 'mobileNumber', 'location', 'clinicAddress', 'speciality', 'bestTimeToMeet',
  'panNumber', 'dateOfBirth', 'residentialAddress', 'city', 'state', 'investwellId',
  'expectedMaxSIP', 'clientSource', 'sourceDescription', 'applicationMode',
];
// Older drafts can contain optional fields that are now intentionally locked.
// Keep only fields the CRM assignment form currently permits users to fill.
const sanitizeClientAssignmentForm = (form?: Partial<CrmAssignForm>): CrmAssignForm => {
  const clean = emptyForm();
  for (const key of [...CLIENT_FORM_REQUIRED_FIELDS, 'salesPersonEmployeeCode'] as (keyof CrmAssignForm)[]) {
    if (typeof form?.[key] === 'string') clean[key] = form[key]!;
  }
  // Preserve the previous meeting-address alias without retaining officeAddress.
  if (!clean.clinicAddress && typeof form?.officeAddress === 'string') clean.clinicAddress = form.officeAddress;
  return clean;
};
const CLIENT_DRAFT_RESTORED_MESSAGE = 'Your saved client-assignment draft has been restored.';
const hasClientDraftData = (form?: Partial<CrmAssignForm>) =>
  Boolean(form && [...CLIENT_FORM_REQUIRED_FIELDS, 'salesPersonEmployeeCode' as const]
    .some((key) => typeof form[key] === 'string' && form[key]!.trim()));

const LEAD_REQUIRED_FIELDS: readonly (keyof CrmAssignForm)[] = ['clientName', 'mobileNumber', 'location', 'clinicAddress', 'speciality', 'salesPersonEmployeeCode'];
const matchesAssignmentFilters = (item: AssignmentFilterItem, filters: AssignmentFilters) => {
  const query = filters.search.trim().toLowerCase();
  const phoneQuery = query.replace(/\D/g, '');
  const assignedAt = String(item.assignedAt ?? '').slice(0, 10);
  const searchMatches = !query
    || [item.name, item.mobile, item.panNumber, item.assignedTo].some((value) => String(value ?? '').toLowerCase().includes(query))
    || Boolean(phoneQuery && String(item.mobile ?? '').replace(/\D/g, '').includes(phoneQuery));
  return searchMatches
    && (!filters.assignedTo || item.assignedTo === filters.assignedTo)
    && (!filters.role || roleCode(item.role) === filters.role)
    && (!filters.from || assignedAt >= filters.from)
    && (!filters.to || assignedAt <= filters.to);
};

const loadCrmAssignedLeads = async (targets: readonly CrmAssignmentTarget[]): Promise<LeadResponse[]> => {
  const currentUser = await SecureStorageService.getUserData();
  const currentEmployeeCode = currentUser?.employeeId?.trim();
  if (!currentEmployeeCode) return [];
  const first = await leadSearchApi.search({ page: 0, size: 100, sortBy: 'assignedAt', sortDirection: 'DESC' });
  const all = [...(first.data?.content ?? [])];
  // The remaining pages are independent, so fetch them together instead of
  // making the CRM wait once for every page before rendering Assigned Leads.
  const pages = Array.from({ length: Math.max(0, (first.data?.totalPages ?? 1) - 1) }, (_, index) => index + 1);
  const remaining = await Promise.all(pages.map((page) => leadSearchApi.search({ page, size: 100, sortBy: 'assignedAt', sortDirection: 'DESC' })));
  remaining.forEach((response) => all.push(...(response.data?.content ?? [])));
  return all
    .map((lead) => ({ ...lead, assignedAt: lead.assignmentDate ?? lead.assignedDate ?? lead.assignedAt }))
    .filter((lead) => {
      if (isPcOnlyAssignedLead(lead)) return false;
      const source = String(lead.assignmentSource ?? '').toUpperCase();
      const isRmOrSc = ['RELATIONSHIP_MANAGER', 'SALES_COORDINATOR'].includes(roleCode(lead.assignedEmployeeRole));
      const isKnownCrmTarget = targets.some((target) => target.employeeCode === lead.assignedEmployeeCode);
      const assignedByCurrentCrmUser = lead.assignedByEmployeeCode === currentEmployeeCode;
      // Older CRM records do not always return the assigner/role fields. A CRM
      // source, the current CRM assigner, or an RM/SC CRM target identifies
      // them without bringing PC -> SM assignments into this list.
      return (source.includes('CRM') || assignedByCurrentCrmUser || isKnownCrmTarget)
        && !source.includes('SALES_COORDINATOR')
        && (isRmOrSc || isKnownCrmTarget);
    });
};

export function CrmOnboardingScreen({ activeTab, onTabChange }: { activeTab?: CrmTab; onTabChange?: (tab: CrmTab) => void } = {}) {
  const styles = useCrmStyles();
  const { isDark } = useAppTheme();
  const mobile = useWindowDimensions().width < 768;
  const [localTab, setLocalTab] = useState<CrmTab>('assign');
  const tab = activeTab ?? localTab;
  const setTab = (next: CrmTab) => { setLocalTab(next); onTabChange?.(next); };
  const [clientSection, setClientSection] = useState<ClientFormSection>('basic');
  const [form, setForm] = useState<CrmAssignForm>(emptyForm);
  const [clientForm, setClientForm] = useState<CrmAssignForm>(emptyForm);
  const assignmentTargets = CRM_ASSIGNMENT_TARGETS;
  const [assignedClientTargets, setAssignedClientTargets] = useState<CrmAssignmentTarget[]>([]);
  const [assignedLeads, setAssignedLeads] = useState<LeadResponse[]>([]);
  const [exportingLeads, setExportingLeads] = useState(false);
  const [leadExportError, setLeadExportError] = useState<string | null>(null);
  const exportInFlight = useRef(false);
  const [exportingClients, setExportingClients] = useState(false);
  const [clientExportError, setClientExportError] = useState<string | null>(null);
  const clientExportInFlight = useRef(false);
  const [assignedClients, setAssignedClients] = useState<AssignedClient[]>([]);
  const [leadFilters, setLeadFilters] = useState<AssignmentFilters>(emptyAssignmentFilters);
  const [clientFilters, setClientFilters] = useState<AssignmentFilters>(emptyAssignmentFilters);
  const [clientPage, setClientPage] = useState(0);
  const [clientPagesComplete, setClientPagesComplete] = useState(false);
  const [clientTotal, setClientTotal] = useState<number | undefined>();
  const clientPages = useRef<CrmAssignedClientPages | null>(null);
  const clientDirectory = useRef<Promise<CrmAssignmentTarget[]> | null>(null);
  const clientQueryActive = useRef(false);
  clientQueryActive.current = Boolean(clientFilters.search.trim() || clientFilters.assignedTo);
  const [loadingAssigned, setLoadingAssigned] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [assigningClient, setAssigningClient] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [assignedError, setAssignedError] = useState<string | null>(null);
  const [selectedLead, setSelectedLead] = useState<LeadResponse | null>(null);
  const [selectedClientDetails, setSelectedClientDetails] = useState<AssignedClient | null>(null);
  const [clientMessage, setClientMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const hasAssignedLeadsData = useRef(false);
  const assignedLeadsLoadInFlight = useRef(false);
  const hasAssignedClientsData = useRef(false);
  const assignedClientsLoadInFlight = useRef(false);
  const assignedClientsGeneration = useRef(0);
  useEffect(() => () => {
    assignedClientsGeneration.current++;
    assignedClientsLoadInFlight.current = false;
  }, []);
  const clientDraftHydrated = useRef(false);
  const skipNextClientDraftSave = useRef(false);



  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const user = await SecureStorageService.getUserData();
        const key = `${CLIENT_FORM_DRAFT_STORAGE_PREFIX}.${user?.employeeId ?? 'current'}`;
        const draft = parseStoredClientFormDraft(await SecureStorageService.getPersistentItem(key));
        if (active && draft?.form) {
          const restoredForm = sanitizeClientAssignmentForm(draft.form);
          setClientForm(restoredForm);
          if (draft.section && CLIENT_FORM_SECTIONS.some((item) => item.key === draft.section)) setClientSection(draft.section);
          if (hasClientDraftData(restoredForm)) setClientMessage({ type: 'success', text: CLIENT_DRAFT_RESTORED_MESSAGE });
        }
      } finally {
        if (active) clientDraftHydrated.current = true;
      }
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!clientDraftHydrated.current) return undefined;
    if (skipNextClientDraftSave.current) {
      skipNextClientDraftSave.current = false;
      return undefined;
    }
    const saveTimer = setTimeout(() => {
      void (async () => {
        const user = await SecureStorageService.getUserData();
        const key = `${CLIENT_FORM_DRAFT_STORAGE_PREFIX}.${user?.employeeId ?? 'current'}`;
        const draftForm = sanitizeClientAssignmentForm(clientForm);
        if (hasClientDraftData(draftForm)) {
          await SecureStorageService.setPersistentItem(key, JSON.stringify({ form: draftForm, section: clientSection } satisfies ClientFormDraft));
        } else {
          await SecureStorageService.removePersistentItem(key);
        }
      })();
    }, 350);
    return () => clearTimeout(saveTimer);
  }, [clientForm, clientSection]);

  useEffect(() => {
    if (clientMessage?.text !== CLIENT_DRAFT_RESTORED_MESSAGE) return;
    const timer = setTimeout(() => setClientMessage((current) =>
      current?.text === CLIENT_DRAFT_RESTORED_MESSAGE ? null : current), 5000);
    return () => clearTimeout(timer);
  }, [clientMessage]);

  const loadAssigned = useCallback(async (showLoader = true) => {
    if (assignedLeadsLoadInFlight.current) return;
    assignedLeadsLoadInFlight.current = true;
    if (showLoader) setLoadingAssigned(true);
    setAssignedError(null);
    try { setAssignedLeads(await loadCrmAssignedLeads(CRM_KNOWN_ASSIGNMENT_TARGETS)); hasAssignedLeadsData.current = true; }
    catch (error) { setAssignedError(messageFor(error)); }
    finally { assignedLeadsLoadInFlight.current = false; if (showLoader) setLoadingAssigned(false); }
  }, [assignmentTargets]);

  const loadAssignedClients = useCallback(async (showLoader = true, all = false, count = 100, reset = false) => {
    if (assignedClientsLoadInFlight.current) return;
    assignedClientsLoadInFlight.current = true;
    const generation = ++assignedClientsGeneration.current;
    const current = () => generation === assignedClientsGeneration.current;
    const valid = () => current() && (!all || clientQueryActive.current);
    setLoadingAssigned(true);
    setAssignedError(null);
    const mapClients = (clients: ClientProfileResponse[]) => clients.map((client): AssignedClient => ({
        ...emptyForm(),
        ...Object.fromEntries(Object.entries(client).filter(([, value]) => typeof value === 'string')),
        id: String(client.id ?? client.clientCode ?? client.mobileNumber),
        clientId: client.id, clientCode: client.clientCode, profile: client,
        salesPersonId: client.salesPersonId,
        clientName: client.clientName ?? '', mobileNumber: client.mobileNumber ?? '',
        salesPersonEmployeeCode: client.salesPersonCode ?? client.assignedSalesPersonCode ?? '',
        assignedEmployeeName: client.salesPersonName ?? client.assignedSalesPersonName,
        assignedEmployeeRole: assignedClientRole(client.assignedSalesPersonRole),
        assignedAt: client.assignedAt ?? client.assignmentDate ?? '',
        status: 'ASSIGNED',
      }));
    try {
      if (!clientPages.current || reset) {
        clientPages.current = new CrmAssignedClientPages(crmAssignmentApi.getAssignedClientsPage);
        setClientPagesComplete(false);
        if (reset) setClientPage(0);
        clientDirectory.current = crmAssignmentApi.getTargets();
      }
      void clientDirectory.current?.then(targets => { if (current()) setAssignedClientTargets(targets); })
        .catch((error: unknown) => console.error('Failed to load CRM employee directory.', error));
      await clientPages.current.load(all ? Infinity : count, valid, snapshot => {
        if (!valid()) return;
        setAssignedClients(mapClients(snapshot.clients));
        setClientTotal(snapshot.totalElements);
        setClientPagesComplete(snapshot.complete);
      });
      if (!valid()) return;
      hasAssignedClientsData.current = true;
    } catch (error) { if (valid()) setAssignedError(messageFor(error)); }
    finally {
      if (current()) {
        assignedClientsLoadInFlight.current = false;
        setLoadingAssigned(false);
      }
    }
  }, []);

  useEffect(() => { if (tab === 'assigned' && !hasAssignedLeadsData.current) void loadAssigned(); }, [loadAssigned, tab]);
  useEffect(() => { if (tab === 'assignedClients' && !hasAssignedClientsData.current) void loadAssignedClients(); }, [loadAssignedClients, tab]);
  useEffect(() => { setClientPage(0); }, [clientFilters.search, clientFilters.assignedTo]);
  useEffect(() => {
    if (tab !== 'assignedClients' || loadingAssigned || assignedError || clientPagesComplete) return;
    const globalFilter = Boolean(clientFilters.search.trim() || clientFilters.assignedTo);
    if (globalFilter) {
      const timer = setTimeout(() => { void loadAssignedClients(false, true); }, 250);
      return () => clearTimeout(timer);
    }
    const needed = (clientPage + 1) * CRM_ASSIGNED_CLIENT_PAGE_SIZE;
    if (assignedClients.length < needed) void loadAssignedClients(false, false, needed);
  }, [tab, clientFilters.search, clientFilters.assignedTo, clientPage, clientPagesComplete, assignedClients.length, loadingAssigned, assignedError, loadAssignedClients]);
  useEffect(() => {
    // Only leads come from the server; assigned clients are read from local
    // storage, so polling them would never surface anything new.
    const refreshTimer = setInterval(() => {
      if (hasAssignedLeadsData.current) void loadAssigned(false);
    }, 30 * 60_000);
    return () => clearInterval(refreshTimer);
  }, [loadAssigned]);

  const selectedTarget = useMemo(() => assignmentTargets.find((target) => target.employeeCode === form.salesPersonEmployeeCode), [assignmentTargets, form.salesPersonEmployeeCode]);
  const selectedClientTarget = useMemo(() => assignmentTargets.find((target) => target.employeeCode === clientForm.salesPersonEmployeeCode), [assignmentTargets, clientForm.salesPersonEmployeeCode]);
  const resolvedAssignedClients = useMemo(() => assignedClients.map((client) => resolveAssignedClientTarget(client, assignedClientTargets)), [assignedClients, assignedClientTargets]);
  const matchingAssignedClients = useMemo(() => resolvedAssignedClients.filter(client => matchesAssignmentFilters({
    name: client.clientName, mobile: client.panNumber, assignedTo: client.assignedEmployeeName,
  }, clientFilters)), [resolvedAssignedClients, clientFilters]);
  const currentClientRows = assignedClientPageRows(matchingAssignedClients, clientPage);
  const filteringClients = Boolean(clientFilters.search.trim() || clientFilters.assignedTo);
  const clientCount = filteringClients || clientPagesComplete ? matchingAssignedClients.length : clientTotal ?? resolvedAssignedClients.length;
  const clientRange = currentClientRows.length ? `${clientPage * 100 + 1}-${clientPage * 100 + currentClientRows.length}` : '0';
  const clientCountLabel = `Showing ${clientRange} of ${clientCount} ${filteringClients && !clientPagesComplete ? 'loaded matches' : 'assigned clients'}`;
  const canSubmit = !assigning && LEAD_REQUIRED_FIELDS.every((field) => form[field].trim());
  const uploadedDocumentCount = [clientForm.panDocumentReference, clientForm.aadhaarDocumentReference, clientForm.passportDocumentReference, clientForm.chequeDocumentReference, clientForm.signatureDocumentReference, clientForm.otherDocumentReference].filter(Boolean).length;
  const canAssignClient = !assigningClient && CLIENT_FORM_REQUIRED_FIELDS.every((field) => clientForm[field].trim()) && CLIENT_LOCATIONS.includes(clientForm.location) && CLIENT_PROFESSIONS.includes(clientForm.speciality) && Boolean(clientForm.salesPersonEmployeeCode.trim());
  const validateClientSection = (section: ClientFormSection) => {
    const sectionFields: Record<ClientFormSection, readonly (keyof CrmAssignForm)[]> = {
      basic: ['clientName', 'mobileNumber', 'location', 'clinicAddress', 'speciality', 'alternateMobileNumber', 'email', 'bestTimeToMeet'],
      personal: ['panNumber', 'dateOfBirth', 'actualDateOfBirth', 'motherName', 'placeOfBirth', 'occupation', 'residentialAddress', 'correspondenceAddress', 'city', 'state', 'pinCode'],
      source: ['clientSource', 'sourceDescription', 'applicationReceivedDate', 'applicationMode', 'clientReportDate'],
      investment: ['expectedMaxSIP', 'investwellId'], family: [],
      nominee: ['nomineeName', 'nomineeRelationship', 'nomineeDateOfBirth', 'nomineeContactNumber', 'nomineePanNumber'],
      documents: [], assignment: ['salesPersonEmployeeCode', 'assignedAt'],
    };
    const labels: Partial<Record<keyof CrmAssignForm, string>> = {
      clientName: 'Client Name', mobileNumber: 'Mobile Number', location: 'Location', clinicAddress: 'Meeting Address', speciality: 'Profession',
      alternateMobileNumber: 'Alternate Mobile Number', email: 'Email', bestTimeToMeet: 'Best Time to Meet',
      panNumber: 'PAN Number', dateOfBirth: 'Date of Birth', actualDateOfBirth: 'Actual Date of Birth', motherName: 'Mother Name',
      placeOfBirth: 'Place of Birth', occupation: 'Occupation', residentialAddress: 'Residential Address',
      correspondenceAddress: 'Correspondence Address', officeAddress: 'Office Address', city: 'City', state: 'State', pinCode: 'PIN Code',
      clientSource: 'Client Source', sourceDescription: 'Source Description', applicationReceivedDate: 'Application Received Date',
      applicationMode: 'Other Important Information', clientReportDate: 'Onboarding Date', expectedMaxSIP: 'Expected Max SIP', investwellId: 'Investwell ID',
      nomineeName: 'Nominee Name', nomineeRelationship: 'Nominee Relationship', nomineeDateOfBirth: 'Nominee Date of Birth',
      nomineeContactNumber: 'Nominee Contact Number', nomineePanNumber: 'Nominee PAN Number',
      salesPersonEmployeeCode: 'Employee Code', assignedAt: 'Assigned Date',
    };
    const missing = sectionFields[section].find((field) => CLIENT_FORM_REQUIRED_FIELDS.includes(field) && !clientForm[field].trim());
    if (missing) { setClientMessage({ type: 'error', text: `${labels[missing] ?? String(missing)} is required.` }); return false; }
    if (section === 'basic' && !CLIENT_LOCATIONS.includes(clientForm.location)) { setClientMessage({ type: 'error', text: 'Please select a location from the available options.' }); return false; }
    if (section === 'basic' && !/^[6-9]\d{9}$/.test(clientForm.mobileNumber.trim())) { setClientMessage({ type: 'error', text: 'Mobile Number must be a valid 10-digit Indian number starting with 6, 7, 8 or 9.' }); return false; }
    if (section === 'basic' && !CLIENT_PROFESSIONS.includes(clientForm.speciality)) { setClientMessage({ type: 'error', text: 'Please select a profession.' }); return false; }
    if (section === 'investment' && (!Number.isFinite(Number(clientForm.expectedMaxSIP)) || Number(clientForm.expectedMaxSIP) < 0)) { setClientMessage({ type: 'error', text: 'Expected Max SIP must be a valid non-negative amount.' }); return false; }
    if (section === 'personal' && !/^[A-Z]{5}\d{4}[A-Z]$/.test(clientForm.panNumber.trim().toUpperCase())) { setClientMessage({ type: 'error', text: 'PAN Number must use the format ABCDE1234F.' }); return false; }
    if (['personal', 'source', 'nominee', 'assignment'].includes(section)) {
      const dateFields = section === 'personal' ? ['dateOfBirth', 'actualDateOfBirth'] : section === 'source' ? ['applicationReceivedDate', 'clientReportDate'] : section === 'nominee' ? ['nomineeDateOfBirth'] : ['assignedAt'];
      const invalidDate = dateFields.filter((field) => CLIENT_FORM_REQUIRED_FIELDS.includes(field as keyof CrmAssignForm)).find((field) => clientForm[field as keyof CrmAssignForm].trim() && !/^\d{4}-\d{2}-\d{2}$/.test(clientForm[field as keyof CrmAssignForm] as string));
      if (invalidDate) { setClientMessage({ type: 'error', text: `${labels[invalidDate as keyof CrmAssignForm] ?? 'Date'} must use YYYY-MM-DD format.` }); return false; }
    }
    setClientMessage({ type: 'success', text: `${CLIENT_FORM_SECTIONS.find((item) => item.key === section)?.label ?? 'Section'} is valid and saved in this form.` });
    return true;
  };

  const saveAndValidateClientSection = () => {
    if (!validateClientSection(clientSection)) return false;
    const index = CLIENT_FORM_SECTIONS.findIndex((section) => section.key === clientSection);
    const nextSection = CLIENT_FORM_SECTIONS[index + 1];
    if (index >= 0 && nextSection) setClientSection(nextSection.key);
    return true;
  };

  const assignClient = async () => {
    if (!canAssignClient) return;
    const submissionForm = sanitizeClientAssignmentForm(clientForm);
    submissionForm.assignedAt = '';
    if (!['basic', 'personal', 'investment', 'source'].every((section) => validateClientSection(section as ClientFormSection))) return;
    if (!/^[6-9]\d{9}$/.test(submissionForm.mobileNumber.trim())) {
      setClientMessage({ type: 'error', text: 'Mobile number must contain a valid 10-digit Indian mobile number.' });
      return;
    }
    if (submissionForm.alternateMobileNumber.trim() && !/^\d{10}$/.test(submissionForm.alternateMobileNumber.trim())) {
      setClientMessage({ type: 'error', text: 'Alternate mobile number must contain a valid 10-digit number.' });
      return;
    }
    setAssigningClient(true); setClientMessage(null);
    try {
      const payload: ClientRegistrationRequest = {
        clientName: submissionForm.clientName.trim(), mobileNumber: submissionForm.mobileNumber.trim(), speciality: submissionForm.speciality.trim(),
        location: submissionForm.location.trim(), clinicAddress: submissionForm.clinicAddress.trim(), salesPersonEmployeeCode: submissionForm.salesPersonEmployeeCode.trim().toUpperCase(),
        ...(submissionForm.alternateMobileNumber.trim() ? { alternateMobileNumber: submissionForm.alternateMobileNumber.trim() } : {}),
        ...(submissionForm.email.trim() ? { email: submissionForm.email.trim() } : {}), ...(submissionForm.remarks.trim() ? { remarks: submissionForm.remarks.trim() } : {}),
        ...(submissionForm.assignedAt.trim() ? { assignmentDate: submissionForm.assignedAt.trim() } : {}), ...(submissionForm.bestTimeToMeet ? { bestTimeToMeet: submissionForm.bestTimeToMeet } : {}),
        ...(submissionForm.panNumber.trim() ? { panNumber: submissionForm.panNumber.trim().toUpperCase() } : {}), ...(submissionForm.actualDateOfBirth || submissionForm.dateOfBirth ? { dateOfBirth: submissionForm.actualDateOfBirth || submissionForm.dateOfBirth } : {}), ...(submissionForm.motherName.trim() ? { motherName: submissionForm.motherName.trim() } : {}), ...(submissionForm.placeOfBirth.trim() ? { placeOfBirth: submissionForm.placeOfBirth.trim() } : {}), ...(submissionForm.occupation.trim() ? { occupation: submissionForm.occupation.trim() } : {}),
        ...(submissionForm.familyHeadName.trim() ? { familyHeadName: submissionForm.familyHeadName.trim() } : {}), ...(submissionForm.familyDetails.trim() ? { familyDetails: submissionForm.familyDetails.trim() } : {}), ...(submissionForm.residentialAddress.trim() ? { residentialAddress: submissionForm.residentialAddress.trim() } : {}), ...(submissionForm.correspondenceAddress.trim() ? { correspondenceAddress: submissionForm.correspondenceAddress.trim() } : {}), officeAddress: submissionForm.clinicAddress.trim(),
        ...(submissionForm.city.trim() ? { city: submissionForm.city.trim() } : {}), ...(submissionForm.state.trim() ? { state: submissionForm.state.trim() } : {}), ...(submissionForm.pinCode.trim() ? { pinCode: submissionForm.pinCode.trim() } : {}), ...(submissionForm.clientSource.trim() ? { clientSource: submissionForm.clientSource.trim() } : {}), ...(submissionForm.sourceDescription.trim() ? { sourceDescription: submissionForm.sourceDescription.trim() } : {}),
        ...(submissionForm.applicationReceivedDate ? { applicationReceivedDate: submissionForm.applicationReceivedDate } : {}), ...(submissionForm.applicationMode.trim() ? { applicationMode: submissionForm.applicationMode.trim() } : {}),
        ...(submissionForm.expectedMaxSIP.trim() ? { expectedMaxSIP: Number(submissionForm.expectedMaxSIP) } : {}), ...(submissionForm.investwellId.trim() ? { investwellId: submissionForm.investwellId.trim() } : {}), ...(submissionForm.clientReportDate ? { clientReportDate: submissionForm.clientReportDate } : {}),
        ...(submissionForm.newFamilyName.trim()
          ? { newFamilyName: submissionForm.newFamilyName.trim() }
          : submissionForm.familyCode.trim() ? { familyCode: submissionForm.familyCode.trim() } : {}), ...(submissionForm.relationshipToHead ? { relationshipToHead: submissionForm.relationshipToHead as NonNullable<ClientRegistrationRequest['relationshipToHead']> } : {}), ...(submissionForm.designateAsHead ? { designateAsHead: submissionForm.designateAsHead === 'YES' } : {}),
        ...([submissionForm.nomineeName, submissionForm.nomineeRelationship, submissionForm.nomineeDateOfBirth, submissionForm.nomineeContactNumber, submissionForm.nomineePanNumber].some((value) => value.trim()) ? { nominees: [{
          nomineeName: submissionForm.nomineeName.trim() || undefined,
          relationship: submissionForm.nomineeRelationship.trim() || undefined,
          dateOfBirth: submissionForm.nomineeDateOfBirth.trim() || undefined,
          contactNumber: submissionForm.nomineeContactNumber.trim() || undefined,
          panNumber: submissionForm.nomineePanNumber.trim().toUpperCase() || undefined,
        }] } : {}),
        ...(uploadedDocumentCount ? { documents: ([
          ['PAN', submissionForm.panDocumentReference, 'PAN_CARD'], ['Aadhaar', submissionForm.aadhaarDocumentReference, 'AADHAAR_CARD'], ['Passport', submissionForm.passportDocumentReference, 'PASSPORT'], ['Cheque', submissionForm.chequeDocumentReference, 'CHEQUE'], ['Signature', submissionForm.signatureDocumentReference, 'SIGNATURE'], ['Other', submissionForm.otherDocumentReference, 'OTHER'],
        ] as const).filter(([, reference]) => Boolean(reference)).map(([documentName, documentReference, documentType]) => ({ documentName, documentType, received: true, documentReference })) } : {}),
      };
      const response = await crmAssignmentApi.registerClient(payload);
      const client: AssignedClient = { ...submissionForm, id: String(response.id ?? response.clientCode ?? `${Date.now()}-${submissionForm.mobileNumber}`), clientId: response.id, clientCode: response.clientCode, clientName: response.clientName ?? payload.clientName, mobileNumber: response.mobileNumber ?? payload.mobileNumber, location: response.location ?? payload.location, clinicAddress: response.clinicAddress ?? payload.clinicAddress, speciality: response.speciality ?? payload.speciality, salesPersonEmployeeCode: response.assignedSalesPersonCode ?? payload.salesPersonEmployeeCode, alternateMobileNumber: response.alternateMobileNumber ?? submissionForm.alternateMobileNumber, email: response.email ?? submissionForm.email, remarks: response.remarks ?? submissionForm.remarks, bestTimeToMeet: response.bestTimeToMeet ?? submissionForm.bestTimeToMeet, assignedAt: response.assignedAt ?? response.assignmentDate ?? payload.assignmentDate ?? localToday(), assignedEmployeeName: response.assignedSalesPersonName ?? selectedClientTarget?.fullName, assignedEmployeeRole: roleCode(response.assignedSalesPersonRole) as CrmAssignmentTarget['role'] || selectedClientTarget?.role, status: 'ASSIGNED' };
      const user = await SecureStorageService.getUserData();
      const storageKey = `${ASSIGNED_CLIENTS_STORAGE_PREFIX}.${user?.employeeId ?? 'current'}`;
      const stored = await SecureStorageService.getPersistentItem(storageKey);
      const next = [client, ...parseStoredAssignedClients(stored).filter((item) => item.id !== client.id)];
      await SecureStorageService.setPersistentItem(storageKey, JSON.stringify(next));
      setAssignedClients(current => [client, ...current.filter(item => item.clientCode && client.clientCode ? item.clientCode !== client.clientCode : item.id !== client.id)]);
      skipNextClientDraftSave.current = true;
      setClientForm(emptyForm());
      await SecureStorageService.removePersistentItem(`${CLIENT_FORM_DRAFT_STORAGE_PREFIX}.${user?.employeeId ?? 'current'}`);
      setClientMessage({ type: 'success', text: response.clientCode ? `${client.clientName} (${response.clientCode}) assigned successfully.` : `${client.clientName} assigned successfully.` });
    } catch (error) { setClientMessage({ type: 'error', text: messageFor(error) }); }
    finally { setAssigningClient(false); }
  };

  const assignLead = async () => {
    if (!canSubmit) return;
    if (!/^[6-9]\d{9}$/.test(form.mobileNumber.trim())) { setMessage({ type: 'error', text: 'Mobile number must contain a valid 10-digit Indian mobile number.' }); return; }
    setAssigning(true); setMessage(null);
    try {
      const payload: CrmPhysicalLeadRequest = {
        clientName: form.clientName.trim(), mobileNumber: form.mobileNumber.trim(), location: form.location.trim(),
        clinicAddress: form.clinicAddress.trim(), speciality: form.speciality.trim(),
        salesPersonEmployeeCode: form.salesPersonEmployeeCode.trim().toUpperCase(),
        ...(form.alternateMobileNumber.trim() ? { alternateMobileNumber: form.alternateMobileNumber.trim() } : {}),
        ...(form.email.trim() ? { email: form.email.trim() } : {}),
        ...(form.remarks.trim() ? { remarks: form.remarks.trim() } : {}),
        ...(form.assignedAt.trim() ? { assignmentDate: form.assignedAt.trim() } : {}),
        ...(form.bestTimeToMeet ? { bestTimeToMeet: form.bestTimeToMeet as CrmPhysicalLeadRequest['bestTimeToMeet'] } : {}),
      };
      const lead = await crmAssignmentApi.createPhysicalLead(payload);
      if (!isPcOnlyAssignedLead({ assignedEmployeeCode: form.salesPersonEmployeeCode })) {
        setAssignedLeads((current) => [{ ...lead, assignedEmployeeRole: selectedTarget?.role, leadStatus: 'ASSIGNED', assignedAt: lead.assignedAt ?? lead.assignmentDate }, ...current]);
      }
      setMessage({ type: 'success', text: lead.statusMessage ?? `${lead.clientName ?? 'Lead'} assigned successfully${lead.assignedEmployeeName ? ` to ${lead.assignedEmployeeName}` : ''}.` });
      setForm(emptyForm());
    } catch (error) { setMessage({ type: 'error', text: messageFor(error) }); }
    finally { setAssigning(false); }
  };

  const exportCrmAssignedLeads = async () => {
    if (exportInFlight.current) return;
    setLeadExportError(null);
    if (!hasAssignedLeadsData.current) { setLeadExportError('Assigned leads are not ready. Use Sync data and wait for the list to load before exporting.'); return; }
    if (Platform.OS !== 'web') { Alert.alert('Excel export', 'Excel export is currently available on the web version.'); return; }
    exportInFlight.current = true; setExportingLeads(true);
    try {
      const leads = assignedLeads.filter(lead => matchesAssignmentFilters({ name: lead.clientName, mobile: lead.mobileNumber, assignedTo: lead.assignedEmployeeName, role: lead.assignedEmployeeRole, assignedAt: lead.assignedAt }, leadFilters));
      // Export only the CRM lead data already loaded; no extra meeting permissions required.
      const { headers, rows } = buildCrmAssignedLeadExport(leads, [], [], []);
      const from = exportDatePart(leadFilters.from), to = exportDatePart(leadFilters.to);
      const range = from && to ? `${from}-to-${to}` : from ? `from-${from}` : to ? `to-${to}` : 'all-dates';
      downloadCsv(headers, rows, `assigned-leads-${exportNamePart(leadFilters.assignedTo)}-${range}`);
    } catch (error) { setLeadExportError(`Excel export failed: ${messageFor(error)}. No file was downloaded.`); }
    finally { exportInFlight.current = false; setExportingLeads(false); }
  };

  const exportCrmAssignedClients = async () => {
    if (clientExportInFlight.current) return;
    setClientExportError(null);
    if (Platform.OS !== 'web') { Alert.alert('Excel export', 'Excel export is currently available on the web version.'); return; }
    clientExportInFlight.current = true;
    setExportingClients(true);
    try {
      const clients = await crmAssignmentApi.getAssignedClients();
      const { headers, rows } = buildCrmAssignedClientExport(clients);
      downloadCsv(headers, rows, 'assigned-clients');
    } catch (error) {
      setClientExportError(`Excel export failed: ${messageFor(error)}. No file was downloaded.`);
    } finally {
      clientExportInFlight.current = false;
      setExportingClients(false);
    }
  };

  const sync = async () => {
    setRefreshing(true);
    await (tab === 'assigned' ? loadAssigned() : tab === 'assignedClients' ? loadAssignedClients(true, false, 100, true) : Promise.resolve());
    setRefreshing(false);
  };

  return <View style={styles.page}>
    <View style={styles.topBar}>
      {mobile ? <Text style={{ flex: 1, color: '#28447F', fontSize: fontTokens.body, fontWeight: '800', paddingHorizontal: 8 }}>{CRM_TABS.find(item => item.key === tab)?.label}</Text> : <View style={styles.tabs}>
        {CRM_TABS.map(item => <TabButton key={item.key} active={tab === item.key} label={item.label} icon={item.icon} dark={isDark} onPress={() => setTab(item.key)} />)}
      </View>}
      <Pressable preserveLayout disabled={refreshing || assigning} onPress={() => void sync()} style={({ pressed }) => [styles.syncButton, (refreshing || assigning) && styles.disabled, pressed && styles.pressed]}>{refreshing ? <ActivityIndicator size="small" color="#3156C8" /> : <Icon source="refresh" size={18} color="#3156C8" />}<Text style={styles.syncText}>{refreshing ? 'Syncing...' : 'Sync data'}</Text></Pressable>
    </View>
    <Surface preserveLayout style={styles.panel}>
      <View style={[styles.panelHeading, (tab === 'assigned' || tab === 'assignedClients') && styles.panelHeadingWithFilters]}>
        <View>
          <Text style={styles.panelTitle}>{tab === 'assign' ? 'Assign Leads' : tab === 'assigned' ? 'Assigned Leads' : tab === 'assignClients' ? 'Assign Clients' : 'Assigned Clients'}</Text>
          <Text style={styles.panelSubtitle}>{tab === 'assign' ? 'Create a physical lead and assign it only to an RM or SC.' : tab === 'assigned' ? `Showing ${assignedLeads.filter((lead) => matchesAssignmentFilters({ name: lead.clientName, mobile: lead.mobileNumber, assignedTo: lead.assignedEmployeeName, role: lead.assignedEmployeeRole, assignedAt: lead.assignedAt }, leadFilters)).length} of ${assignedLeads.length} assigned leads` : tab === 'assignClients' ? 'Assign an existing client to a Relationship Manager or Sales Coordinator.' : tab === 'assignedClients' ? clientCountLabel : ' '}</Text>
        </View>
        {tab === 'assigned' ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap', flex: 1, justifyContent: 'flex-end' }}>
          <AssignmentHeaderFilters items={assignedLeads.map((lead) => ({ name: lead.clientName, mobile: lead.mobileNumber, assignedTo: lead.assignedEmployeeName, role: lead.assignedEmployeeRole, assignedAt: lead.assignedAt }))} targets={assignmentTargets} filters={leadFilters} onChange={setLeadFilters} label="leads" />
          <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Export assigned leads to Excel" disabled={exportingLeads} onPress={() => void exportCrmAssignedLeads()} style={[pcHistoryStyles.assignedExportButton, exportingLeads && styles.disabled]}>{exportingLeads ? <ActivityIndicator size="small" color={palette.white} /> : <Icon source="file-excel-outline" size={18} color={palette.white} />}</Pressable>
        </View> : tab === 'assignedClients' ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <AssignmentHeaderFilters items={resolvedAssignedClients.map((client) => ({ name: client.clientName, mobile: client.panNumber, assignedTo: client.assignedEmployeeName, role: client.assignedEmployeeRole, assignedAt: client.assignedAt }))} targets={assignedClientTargets} filters={clientFilters} onChange={setClientFilters} label="clients" />
          {/* Temporarily hidden; retain the export control for future use.
          <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Export assigned clients to Excel" accessibilityHint="Downloads all assigned clients with client name, Investwell ID, and PAN number" disabled={exportingClients} onPress={() => void exportCrmAssignedClients()} style={[pcHistoryStyles.assignedExportButton, exportingClients && styles.disabled]}>{exportingClients ? <ActivityIndicator size="small" color={palette.white} /> : <Icon source="file-excel-outline" size={18} color={palette.white} />}</Pressable>
          */}
        </View> : null}
      </View>
      {tab === 'assigned' && exportingLeads ? <Text accessibilityLiveRegion="polite" style={{ paddingHorizontal: 16, paddingVertical: 8, color: '#3156C8', fontSize: fontTokens.bodySmall }}>Preparing Excel export from available CRM data?</Text> : null}
      {tab === 'assigned' && leadExportError ? <Text accessibilityRole="alert" style={{ paddingHorizontal: 16, paddingVertical: 8, color: '#B91C1C', fontSize: fontTokens.bodySmall }}>{leadExportError}</Text> : null}
      {/* Export progress and error UI remain paired with the commented-out button for future use.
      {tab === 'assignedClients' && exportingClients ? <Text accessibilityLiveRegion="polite" style={{ paddingHorizontal: 16, paddingVertical: 8, color: '#3156C8', fontSize: fontTokens.bodySmall }}>Preparing assigned clients export...</Text> : null}
      {tab === 'assignedClients' && clientExportError ? <Text accessibilityRole="alert" style={{ paddingHorizontal: 16, paddingVertical: 8, color: '#B91C1C', fontSize: fontTokens.bodySmall }}>{clientExportError}</Text> : null}
      */}
      {tab === 'assignClients' ? <ClientFormSubheader active={clientSection} dark={isDark} onChange={setClientSection} /> : null}
      {tab === 'assign' ? <AssignForm form={form} targets={assignmentTargets} selectedTarget={selectedTarget} assigning={assigning} canSubmit={canSubmit} message={message} dark={isDark} onChange={(next) => setForm((current) => ({ ...current, ...next }))} onSubmit={() => void assignLead()} /> : tab === 'assigned' ? <AssignedLeadList leads={assignedLeads} filters={leadFilters} loading={loadingAssigned} error={assignedError} onSelectLead={setSelectedLead} /> : tab === 'assignClients' ? <AssignForm form={clientForm} targets={assignmentTargets} selectedTarget={selectedClientTarget} assigning={assigningClient} canSubmit={canAssignClient} message={clientMessage} dark={isDark} kind="Client" section={clientSection} onChange={(next) => setClientForm((current) => sanitizeClientAssignmentForm({ ...current, ...next }))} onValidateSection={saveAndValidateClientSection} onSubmit={() => void assignClient()} /> : tab === 'assignedClients' ? <AssignedClientList clients={resolvedAssignedClients} filters={clientFilters} page={clientPage} onPage={setClientPage} complete={clientPagesComplete} total={clientTotal} loading={loadingAssigned} error={assignedError} onOpenClient={setSelectedClientDetails} /> : <View style={styles.blankPanel} />}
    </Surface>
    <CrmLeadDetailsModal lead={selectedLead} onClose={() => setSelectedLead(null)} />
    <CrmClientDetailsModal client={selectedClientDetails} onClose={() => setSelectedClientDetails(null)} onSaved={(saved) => {
      clientPages.current?.updateClient(saved);
      const update = (row: AssignedClient): AssignedClient => ((saved.id !== undefined && row.clientId === saved.id)
        || (saved.clientCode && row.clientCode === saved.clientCode)) ? {
          ...row, ...Object.fromEntries(Object.entries(saved).filter(([, value]) => typeof value === 'string')),
          id: row.id, clientId: row.clientId, profile: { ...row.profile, ...saved },
          clientName: saved.clientName ?? row.clientName, mobileNumber: saved.mobileNumber ?? row.mobileNumber,
          assignedAt: saved.assignmentDate ?? saved.assignedAt ?? row.assignedAt,
        } : row;
      setAssignedClients(rows => rows.map(update));
      setSelectedClientDetails(row => row ? update(row) : row);
    }} />
  </View>;
}

function TabButton({ active, label, icon, dark, onPress }: { active: boolean; label: string; icon: string; dark: boolean; onPress: () => void }) {
  const styles = useCrmStyles();
  return <Pressable preserveLayout onPress={onPress} style={({ pressed }) => [styles.tab, active && styles.tabActive, pressed && styles.pressed]}><View style={[styles.tabIcon, active && styles.tabIconActive]}><Icon source={icon} size={14} color={active ? palette.white : palette.warning} /></View><Text style={[styles.tabText, active && styles.tabTextActive, dark && styles.darkModeBlackText]}>{label}</Text></Pressable>;
}

function ClientFormSubheader({ active, dark, onChange }: { active: ClientFormSection; dark: boolean; onChange: (section: ClientFormSection) => void }) {
  const styles = useCrmStyles();
  const mobile = useWindowDimensions().width < 768;
  const progress = useRef(new Animated.Value(CLIENT_FORM_SECTIONS.findIndex((section) => section.key === active))).current;
  const [width, setWidth] = useState(0);
  const activeIndex = CLIENT_FORM_SECTIONS.findIndex((section) => section.key === active);
  useEffect(() => { Animated.timing(progress, { toValue: activeIndex, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: Platform?.OS !== 'web' }).start(); }, [activeIndex, progress]);
  const itemWidth = Math.max(0, width - 8) / CLIENT_FORM_SECTIONS.length;
  const translateX = progress.interpolate({ inputRange: CLIENT_FORM_SECTIONS.map((_, index) => index), outputRange: CLIENT_FORM_SECTIONS.map((_, index) => itemWidth * index) });
  if (mobile) return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ padding: 8, gap: 6 }}>
    {CLIENT_FORM_SECTIONS.map(section => <Pressable preserveLayout key={section.key} accessibilityRole="tab" accessibilityState={{ selected: active === section.key }} onPress={() => onChange(section.key)} style={{ paddingHorizontal: 14, paddingVertical: 12, borderRadius: 9, backgroundColor: active === section.key ? palette.violet : '#F1F5F9' }}><Text style={{ color: active === section.key ? palette.white : '#475569', fontSize: fontTokens.bodySmall, fontWeight: '700' }}>{section.label}</Text></Pressable>)}
  </ScrollView>;
  return <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={styles.clientSectionBar}>
    {width > 0 ? <Animated.View  style={[styles.clientSectionIndicator, { width: itemWidth, transform: [{ translateX }] }, { pointerEvents: "none" }]} /> : null}
    {CLIENT_FORM_SECTIONS.map((section) => <Pressable preserveLayout key={section.key} onPress={() => onChange(section.key)} style={styles.clientSectionTab}><Text numberOfLines={1} style={[styles.clientSectionText, active === section.key && styles.clientSectionTextActive, dark && styles.clientSectionTextDark]}>{section.label}</Text></Pressable>)}
  </View>;
}


function AssignForm({ form, targets, selectedTarget, assigning, canSubmit, message, dark, kind = 'Lead', section = 'basic', onChange, onValidateSection, onSubmit }: { form: CrmAssignForm; targets: readonly CrmAssignmentTarget[]; selectedTarget?: CrmAssignmentTarget; assigning: boolean; canSubmit: boolean; message: { type: 'success' | 'error'; text: string } | null; dark: boolean; kind?: 'Lead' | 'Client'; section?: ClientFormSection; onChange: (next: Partial<CrmAssignForm>) => void; onValidateSection?: () => boolean; onSubmit: () => void }) {
  const styles = useCrmStyles();
  if (kind === 'Client') form = sanitizeClientAssignmentForm(form);
  const sectionIntro = kind === 'Client' ? CLIENT_SECTION_INTRO[section] : { title: 'Lead Information', subtitle: 'Enter lead details, meeting preference, assignment date and RM/SC employee code.' };
  const fields: readonly { key: keyof CrmAssignForm; label: string; placeholder: string }[] = [
    { key: 'clientName', label: 'Client Name', placeholder: 'e.g. Dr. Rajesh Kumar' }, { key: 'mobileNumber', label: 'Mobile Number', placeholder: '10-digit mobile number' }, { key: 'location', label: 'Location', placeholder: 'City or area' }, { key: 'clinicAddress', label: kind === 'Client' ? 'Meeting Address' : 'Clinic Address', placeholder: kind === 'Client' ? 'Complete meeting address' : 'Complete clinic address' }, { key: 'speciality', label: 'Profession', placeholder: 'Profession' }, { key: 'alternateMobileNumber', label: 'Alternate Mobile Number', placeholder: '10-digit alternate number' }, { key: 'email', label: 'Email', placeholder: 'Email address' },
  ];
  const clientOnlyFields: readonly { key: keyof CrmAssignForm; label: string; placeholder: string }[] = [
    { key: 'panNumber', label: 'PAN Number', placeholder: 'ABCDE1234F' }, { key: 'dateOfBirth', label: 'Date of Birth', placeholder: 'YYYY-MM-DD' }, { key: 'actualDateOfBirth', label: 'Actual Date of Birth', placeholder: 'YYYY-MM-DD' }, { key: 'motherName', label: 'Mother Name', placeholder: 'Mother name' }, { key: 'placeOfBirth', label: 'Place of Birth', placeholder: 'Place of birth' }, { key: 'occupation', label: 'Occupation', placeholder: 'Occupation' },
    { key: 'familyHeadName', label: 'Family Head Name', placeholder: 'Family head name' }, { key: 'familyDetails', label: 'Family Details', placeholder: 'Family details' }, { key: 'residentialAddress', label: 'Residential Address', placeholder: 'Residential address' }, { key: 'correspondenceAddress', label: 'Correspondence Address', placeholder: 'Correspondence address' },
    { key: 'city', label: 'City', placeholder: 'City' }, { key: 'state', label: 'State', placeholder: 'State' }, { key: 'pinCode', label: 'PIN Code', placeholder: 'PIN code' }, { key: 'clientSource', label: 'Client Source', placeholder: 'Source' }, { key: 'sourceDescription', label: 'Source Description', placeholder: 'Source description' },
    { key: 'applicationReceivedDate', label: 'Application Received Date', placeholder: 'YYYY-MM-DD' }, { key: 'applicationMode', label: 'Other Important Information', placeholder: 'Application mode' }, { key: 'expectedMaxSIP', label: 'Expected Max SIP', placeholder: 'Amount' }, { key: 'investwellId', label: 'Investwell ID', placeholder: 'Investwell ID' }, { key: 'clientReportDate', label: 'Onboarding Date', placeholder: 'YYYY-MM-DD' },
    { key: 'familyCode', label: 'Family Code (existing)', placeholder: 'Valid existing family code' }, { key: 'newFamilyName', label: 'New Family Name', placeholder: 'New family name' },
    { key: 'nomineeName', label: 'Nominee Name', placeholder: 'Nominee name' }, { key: 'nomineeRelationship', label: 'Nominee Relationship', placeholder: 'Relationship' }, { key: 'nomineeDateOfBirth', label: 'Nominee Date of Birth', placeholder: 'YYYY-MM-DD' }, { key: 'nomineeContactNumber', label: 'Nominee Contact Number', placeholder: '10-digit mobile number' }, { key: 'nomineePanNumber', label: 'Nominee PAN Number', placeholder: 'ABCDE1234F' },
  ];
  const clientSectionKeys: Partial<Record<ClientFormSection, readonly (keyof CrmAssignForm)[]>> = {
    personal: ['panNumber', 'dateOfBirth', 'actualDateOfBirth', 'motherName', 'placeOfBirth', 'occupation', 'residentialAddress', 'correspondenceAddress', 'city', 'state', 'pinCode'],
    source: ['clientSource', 'sourceDescription', 'applicationReceivedDate', 'clientReportDate', 'applicationMode'],
    investment: ['expectedMaxSIP', 'investwellId'],
    family: ['familyDetails'],
    nominee: ['nomineeName', 'nomineeRelationship', 'nomineeDateOfBirth', 'nomineeContactNumber', 'nomineePanNumber'],
    documents: [],
  };
  const visibleTextFields = kind === 'Client'
    ? section === 'basic' ? fields : (clientSectionKeys[section] ?? []).flatMap((key) => clientOnlyFields.filter((field) => field.key === key))
    : fields;
  const isLocked = (key: keyof CrmAssignForm) => kind === 'Client' && !CLIENT_FORM_REQUIRED_FIELDS.includes(key);
  const isDocumentSection = kind === 'Client' && section === 'documents';
  const isLargeTextField = (key: keyof CrmAssignForm) => kind === 'Client' && (key === 'applicationMode' || key === 'familyDetails');
  // Asterisk only on fields that are actually required for this form kind.
  const fieldLabel = (key: keyof CrmAssignForm, label: string) => {
    const base = label.replace(/ \*$/, '');
    const required = (kind === 'Client' ? CLIENT_FORM_REQUIRED_FIELDS : LEAD_REQUIRED_FIELDS).includes(key);
    return required ? `${base} *` : base;
  };
  return <ScrollView style={kind === 'Client' ? styles.clientFormScroll : undefined} contentContainerStyle={[styles.formWrap, kind === 'Client' && styles.clientFormWrap, isDocumentSection && styles.documentFormWrap]} showsVerticalScrollIndicator={false}>
    <View style={[styles.formIntro, isDocumentSection && styles.documentFormIntro]}><View style={[styles.formIntroIcon, isDocumentSection && styles.documentFormIntroIcon]}><Icon source="account-arrow-right-outline" size={isDocumentSection ? 20 : 24} color="#3156C8" /></View><View style={styles.formIntroCopy}><Text style={[styles.formIntroTitle, isDocumentSection && styles.documentFormIntroTitle]}>{sectionIntro.title}</Text><Text style={[styles.formIntroText, isDocumentSection && styles.documentFormIntroText]}>{sectionIntro.subtitle}</Text></View></View>
    <View style={styles.grid}>{visibleTextFields.map((field) => kind === 'Client' && field.key === 'location' ? <Field key={field.key} label={fieldLabel(field.key, field.label)}><Select value={CLIENT_LOCATIONS.includes(form.location) ? form.location : ''} onChange={(location) => onChange({ location })}><Picker.Item label="Select location" value="" />{CLIENT_LOCATIONS.map((location) => <Picker.Item key={location} label={location} value={location} />)}</Select></Field> : kind === 'Client' && field.key === 'speciality' ? <Field key={field.key} label={fieldLabel(field.key, field.label)}><Select value={CLIENT_PROFESSIONS.includes(form.speciality) ? form.speciality : ''} onChange={(speciality) => onChange({ speciality })}><Picker.Item label="Select profession" value="" />{CLIENT_PROFESSIONS.map((value) => <Picker.Item key={value} label={value} value={value} />)}</Select></Field> : field.key === 'clientSource' ? <Field key={field.key} label="Client Source *"><Select value={form.clientSource} onChange={(clientSource) => onChange({ clientSource })}><Picker.Item label="Select client source" value="" />{['Reference', 'Program', 'Cold Call', 'Canopy', 'Event', 'Walk In', 'Online Platforms'].map((value) => <Picker.Item key={value} label={value} value={value} />)}</Select></Field> : <Field key={field.key} label={fieldLabel(field.key, field.label)} wide={isLargeTextField(field.key)}>{DATE_FORM_FIELDS.has(field.key) ? <DateField disabled={isLocked(field.key)} value={form[field.key]} placeholder={field.placeholder} onChange={(value) => onChange({ [field.key]: value })} /> : <TextInput preserveLayout autoComplete={isLocked(field.key) ? 'off' : undefined} importantForAutofill={isLocked(field.key) ? 'no' : 'auto'} editable={!isLocked(field.key)} value={form[field.key]} onChangeText={(text) => onChange({ [field.key]: field.key === 'mobileNumber' || field.key === 'nomineeContactNumber' ? text.replace(/\D/g, '').slice(0, 10) : text })} placeholder={field.placeholder} placeholderTextColor="#A1A9B7" keyboardType={field.key === 'mobileNumber' || ['expectedMaxSIP', 'nomineeContactNumber'].includes(field.key) ? 'numeric' : 'default'} multiline={isLargeTextField(field.key)} textAlignVertical={isLargeTextField(field.key) ? 'top' : 'auto'} style={[styles.input, isLocked(field.key) && styles.lockedInput, isLargeTextField(field.key) && styles.largeTextInput]} />}</Field>)}
      {(kind !== 'Client' || section === 'basic') ? <Field label={kind === 'Client' ? 'Best Time to Meet *' : 'Best Time to Meet'}><Select value={form.bestTimeToMeet} onChange={(bestTimeToMeet) => onChange({ bestTimeToMeet })}><Picker.Item label="Select best time" value="" />{kind === 'Client' ? <>{['By Appointment', '1st half of the day', '2nd half of the day', 'Only on weekend'].map((value) => <Picker.Item key={value} label={value} value={value} />)}</> : <><Picker.Item label="9:00 AM - 12:00 PM" value="NINE_TO_TWELVE" /><Picker.Item label="12:00 PM - 3:00 PM" value="TWELVE_TO_THREE" /><Picker.Item label="3:00 PM - 6:00 PM" value="THREE_TO_SIX" /><Picker.Item label="6:00 PM - 9:00 PM" value="SIX_TO_NINE" /></>}</Select></Field> : null}
      {(kind !== 'Client' || section === 'assignment') ? <><Field label="Employee Code *"><Select value={form.salesPersonEmployeeCode} onChange={(salesPersonEmployeeCode) => onChange({ salesPersonEmployeeCode })} disabled={assigning}><Picker.Item label="Select RM or SC employee" value="" />{targets.map((target) => <Picker.Item key={target.employeeCode} label={`${roleLabel(target.role)} - ${target.employeeCode}${target.fullName === target.employeeCode ? '' : ` - ${target.fullName}`}`} value={target.employeeCode} />)}</Select>{selectedTarget ? <Text style={styles.selectedTarget}>{roleName(selectedTarget.role)}: {selectedTarget.fullName}</Text> : null}</Field><Field label={'Assigned Date'}><DateField disabled={kind === 'Client'} value={form.assignedAt} placeholder="YYYY-MM-DD" onChange={(assignedAt) => onChange({ assignedAt })} /></Field></> : null}
      {kind === 'Client' && section === 'documents' ? <><View style={styles.documentUploadGrid}>{([['PAN', 'panDocumentReference', 'panDocumentName', 'PAN_CARD'], ['Aadhaar', 'aadhaarDocumentReference', 'aadhaarDocumentName', 'AADHAAR_CARD'], ['Passport', 'passportDocumentReference', 'passportDocumentName', 'PASSPORT'], ['Cheque', 'chequeDocumentReference', 'chequeDocumentName', 'CHEQUE'], ['Signature', 'signatureDocumentReference', 'signatureDocumentName', 'SIGNATURE'], ['Other', 'otherDocumentReference', 'otherDocumentName', 'OTHER']] as const).map(([label, referenceKey, nameKey, documentType]) => <DocumentUploadField disabled key={referenceKey} label={label} documentReference={form[referenceKey]} documentName={form[nameKey]} documentType={documentType} onUploaded={(documentReference, documentName) => onChange({ [referenceKey]: documentReference, [nameKey]: documentName })} onCancel={() => onChange({ [referenceKey]: '', [nameKey]: '' })} />)}</View><Text style={styles.completionHint}>Document uploads are currently disabled.</Text></> : null}
      {kind !== 'Client' ? <View style={styles.actionField}><Pressable preserveLayout disabled={!canSubmit} onPress={onSubmit} style={({ pressed }) => [styles.assignButton, !canSubmit && (dark ? styles.darkDisabledButton : styles.disabled), pressed && styles.pressed]}>{assigning ? <ActivityIndicator size="small" color={palette.white} /> : <Icon source="account-check-outline" size={18} color={palette.white} />}<Text style={[styles.assignButtonText, dark && styles.darkModeBlackText]}>{assigning ? 'Assigning...' : 'Assign Lead'}</Text></Pressable></View> : null}
    </View>
    {message ? <View style={[styles.feedback, message.type === 'success' ? styles.feedbackSuccess : styles.feedbackError]}><Icon source={message.type === 'success' ? 'check-circle-outline' : 'alert-circle-outline'} size={16} color={message.type === 'success' ? '#15803D' : '#B91C1C'} /><Text style={[styles.feedbackText, message.type === 'error' && styles.feedbackErrorText]}>{message.text}</Text></View> : null}
    {kind === 'Client' ? <View style={styles.clientFormFooter}>
      {section === 'source' ? <View style={styles.clientFooterControl}>
        <Pressable preserveLayout disabled={!canSubmit} onPress={onSubmit} style={({ pressed }) => [styles.assignButton, !canSubmit && (dark ? { borderWidth: 1, borderColor: '#808080', backgroundColor: '#808080', opacity: 1 } : styles.disabled), pressed && styles.pressed]}>{assigning ? <ActivityIndicator size="small" color={palette.white} /> : <Icon source="account-check-outline" size={18} color={palette.white} />}<Text style={[styles.assignButtonText, dark && styles.darkModeBlackText]}>{assigning ? 'Assigning...' : 'Assign Client'}</Text></Pressable>
      </View> : null}
      <View style={styles.clientFooterControl}>
        <Pressable preserveLayout onPress={onValidateSection} style={({ pressed }) => [styles.validateButton, pressed && styles.pressed]}><Icon source="content-save-check-outline" size={18} color="#3156C8" /><Text style={styles.validateButtonText}>Save & Validate</Text></Pressable>
      </View>
    </View> : null}
  </ScrollView>;
}

function Field({ label, children, wide = false }: { label: string; children: React.ReactNode; wide?: boolean }) {
  const styles = useCrmStyles(); return <View style={[styles.field, wide && styles.fullWidthField]}><Text style={styles.label}>{label}</Text>{children}</View>; }
function Select({ value, onChange, disabled, children }: { value: string; onChange: (value: string) => void; disabled?: boolean; children: React.ReactNode }) { return <View style={styles.selectShell}><Picker selectedValue={value} onValueChange={(value) => onChange(String(value))} enabled={!disabled} style={styles.select}>{children}</Picker></View>; }
function DocumentUploadField({ disabled = false, label, documentReference, documentName, documentType, onUploaded, onCancel }: { disabled?: boolean; label: string; documentReference: string; documentName: string; documentType: ClientDocumentType; onUploaded: (documentReference: string, documentName: string) => void; onCancel: () => void }) {
  const styles = useCrmStyles();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chooseAndUpload = async () => {
    if (disabled) return;
    setError(null);
    const result = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'], copyToCacheDirectory: true, multiple: false });
    if (result.canceled || !result.assets?.[0]) return;
    const file = result.assets[0];
    if (!/\.(jpe?g|png|pdf)$/i.test(file.name)) { setError('Only JPG, JPEG, PNG or PDF files are allowed.'); return; }
    if ((file.size ?? 0) > 10 * 1024 * 1024) { setError('File must be 10 MB or smaller.'); return; }
    setUploading(true);
    try {
      const uploaded = await crmAssignmentApi.uploadClientDocument({ uri: file.uri, name: file.name || `${label}-document`, mimeType: file.mimeType, file: file.file }, documentType);
      if (!uploaded.documentReference) throw new Error('The server did not return a document reference.');
      onUploaded(uploaded.documentReference, uploaded.fileName || file.name || label);
    } catch (uploadError) { setError(messageFor(uploadError)); }
    finally { setUploading(false); }
  };
  return <View style={[styles.documentUploadCard, documentReference && styles.documentUploadCardComplete, disabled && styles.lockedInput]}><View style={styles.documentUploadTop}><View style={styles.documentTypeIcon}><Icon source={documentReference ? 'file-check-outline' : 'file-upload-outline'} size={18} color={documentReference ? '#047857' : '#475569'} /></View><View style={styles.documentUploadCopy}><Text style={styles.documentUploadLabel}>{label}</Text><Text numberOfLines={1} style={styles.documentUploadStatus}>{documentReference ? documentName || 'Uploaded successfully' : 'PDF, JPG or PNG'}</Text></View>{documentReference ? <View style={styles.documentUploadedRow}><View style={styles.documentStatusPill}><Icon source="check" size={12} color="#047857" /><Text style={styles.documentStatusPillText}>Uploaded</Text></View><View style={styles.documentUploadActions}><Pressable preserveLayout disabled={disabled} onPress={() => void chooseAndUpload()} style={({ pressed }) => [styles.documentReplaceAction, pressed && styles.pressed]}><Icon source="swap-horizontal" size={12} color={palette.primary} /><Text style={styles.documentReplaceText}>Replace</Text></Pressable><Pressable preserveLayout disabled={disabled} onPress={onCancel} accessibilityLabel={`Cancel ${label} document`} style={({ pressed }) => [styles.documentCancelAction, pressed && styles.pressed]}><Icon source="close" size={13} color="#B91C1C" /></Pressable></View></View> : <Pressable preserveLayout disabled={disabled || uploading} onPress={() => void chooseAndUpload()} style={({ pressed }) => [styles.documentUploadButton, (disabled || uploading) && styles.disabled, pressed && styles.pressed]}>{uploading ? <ActivityIndicator size="small" color="#3156C8" /> : <Icon source="upload" size={14} color="#3156C8" />}<Text style={styles.documentUploadButtonText}>{uploading ? 'Uploading' : 'Upload'}</Text></Pressable>}</View>{documentReference ? <Text style={styles.documentUploadedText}>Saved securely • Ready to attach</Text> : null}{error ? <Text style={styles.documentUploadError}>{error}</Text> : null}</View>;
}
function DateField({ value, placeholder, onChange, disabled = false }: { value: string; placeholder: string; onChange: (value: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  return <><Pressable preserveLayout disabled={disabled} accessibilityRole="button" accessibilityLabel={`Choose date${value ? `, selected ${value}` : ''}`} onPress={() => setOpen(true)} style={[styles.dateField, disabled && styles.lockedInput]}><Icon source="calendar-month-outline" size={19} color="#3156C8" /><Text style={[styles.dateFieldText, !value && styles.dateFieldPlaceholder]}>{value || placeholder}</Text><Icon source="chevron-down" size={18} color={palette.muted} /></Pressable><Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)}><Pressable preserveLayout style={styles.calendarBackdrop} onPress={() => setOpen(false)}><Pressable preserveLayout style={styles.calendarCard} onPress={(event) => event.stopPropagation()}><View style={styles.datePickerHeader}><Text style={styles.calendarTitle}>CHOOSE DATE</Text>{value ? <Pressable preserveLayout onPress={() => { onChange(''); setOpen(false); }}><Text style={styles.dateClearText}>Clear</Text></Pressable> : null}</View><WheelDatePicker value={value} onSelect={onChange} onDone={() => setOpen(false)} /></Pressable></Pressable></Modal></>;
}
function WheelDatePicker({ value, onSelect, onDone }: { value: string; onSelect: (value: string) => void; onDone: () => void }) {
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split('-').map(Number) : null;
  const today = new Date();
  const [year, setYear] = useState(parsed?.[0] ?? today.getFullYear());
  const [month, setMonth] = useState(parsed?.[1] ?? today.getMonth() + 1);
  const [day, setDay] = useState(parsed?.[2] ?? today.getDate());
  const maxDay = new Date(year, month, 0).getDate();
  const selectedDay = Math.min(day, maxDay);
  useEffect(() => { if (day !== selectedDay) setDay(selectedDay); }, [day, selectedDay]);
  const selectDate = () => onSelect(`${year}-${String(month).padStart(2, '0')}-${String(selectedDay).padStart(2, '0')}`);
  const years = [...new Set([year, ...Array.from({ length: 121 }, (_, index) => today.getFullYear() - index)])].sort((a, b) => b - a);
  const months = Array.from({ length: 12 }, (_, index) => index + 1);
  const days = Array.from({ length: maxDay }, (_, index) => index + 1);
  const monthName = (monthNumber: number) => new Date(2000, monthNumber - 1, 1).toLocaleString('en-IN', { month: 'short' });
  const datePreview = `${String(selectedDay).padStart(2, '0')} ${new Date(year, month - 1, selectedDay).toLocaleString('en-IN', { month: 'long' })} ${year}`;
  const [dateInput, setDateInput] = useState<string | null>(null);
  const invalidInput = dateInput !== null && !parsePastedDate(dateInput);
  const updateDateInput = (text: string) => {
    setDateInput(text);
    const date = parsePastedDate(text);
    if (date) { setYear(date.year); setMonth(date.month); setDay(date.day); }
  };
  const chooseWheelValue = (setter: (value: number) => void) => (value: number) => {
    setDateInput(null); setter(value);
  };
  return <View style={styles.wheelPicker}><View style={styles.wheelPreview}><Icon source="calendar-check-outline" size={17} color={palette.textBody} /><TextInput preserveLayout accessibilityLabel="Type or paste date" value={dateInput ?? datePreview} onChangeText={updateDateInput} onBlur={() => { if (!invalidInput) setDateInput(null); }} placeholder="DD/MM/YYYY" style={[styles.wheelPreviewText, styles.wheelDateInput]} /></View><Text style={styles.wheelHint}>Type/paste a date or select below. Numeric dates use DD/MM/YYYY.</Text>{invalidInput ? <Text style={styles.documentUploadError}>Enter a valid date, e.g. 28/10/2026 or 28 October 2026.</Text> : null}<View style={styles.wheelColumns}><WheelColumn label="YEAR" values={years} selected={year} display={(item) => String(item)} onSelect={chooseWheelValue(setYear)} /><WheelColumn label="MONTH" values={months} selected={month} display={monthName} onSelect={chooseWheelValue(setMonth)} /><WheelColumn label="DATE" values={days} selected={selectedDay} display={(item) => String(item)} onSelect={chooseWheelValue(setDay)} /></View><Pressable preserveLayout disabled={Boolean(invalidInput)} onPress={() => { selectDate(); onDone(); }} style={[styles.wheelDoneButton, invalidInput && styles.disabled]}><Icon source="check" size={17} color={palette.white} /><Text style={styles.wheelDoneText}>Apply date</Text></Pressable></View>;
}
function WheelColumn({ label, values, selected, display, onSelect }: { label: string; values: readonly number[]; selected: number; display: (value: number) => string; onSelect: (value: number) => void }) {
  const scrollRef = useRef<ScrollView>(null);
  const scrollToSelection = () => {
    const index = values.indexOf(selected);
    if (index >= 0) scrollRef.current?.scrollTo({ y: Math.max(0, index * 27 - 45), animated: false });
  };
  useEffect(scrollToSelection, [selected, values.length]);
  return <View style={styles.wheelColumn}><Text style={styles.wheelLabel}>{label}</Text><ScrollView ref={scrollRef} onContentSizeChange={scrollToSelection} nestedScrollEnabled style={styles.wheelScroll} showsVerticalScrollIndicator contentContainerStyle={styles.wheelList}>{values.map((item) => <Pressable preserveLayout key={item} onPress={() => onSelect(item)} style={[styles.wheelOption, item === selected && styles.wheelOptionSelected]}><Text style={[styles.wheelOptionText, item === selected && styles.wheelOptionTextSelected]}>{display(item)}</Text></Pressable>)}</ScrollView></View>;
}

function AssignedLeadList({ leads, filters, loading, error, onSelectLead }: { leads: LeadResponse[]; filters: AssignmentFilters; loading: boolean; error: string | null; onSelectLead: (lead: LeadResponse) => void }) {
  const styles = useCrmStyles();
  const visibleLeads = leads.filter((lead) => matchesAssignmentFilters({ name: lead.clientName, mobile: lead.mobileNumber, assignedTo: lead.assignedEmployeeName, role: lead.assignedEmployeeRole, assignedAt: lead.assignedAt }, filters));
  if (loading) return <View style={styles.state}><ActivityIndicator color="#3156C8" /><Text style={styles.stateText}>Loading assigned leads...</Text></View>;
  if (error) return <View style={styles.state}><Icon source="alert-circle-outline" size={34} color="#B91C1C" /><Text style={styles.stateText}>{error}</Text></View>;
  if (!leads.length) return <View style={styles.state}><Icon source="clipboard-text-outline" size={34} color={palette.subtle} /><Text style={styles.stateTitle}>No leads assigned by CRM yet</Text><Text style={styles.stateText}>CRM assignments to RM and SC will appear here.</Text></View>;
  return <ScrollView contentContainerStyle={styles.cards} showsVerticalScrollIndicator={false}>{visibleLeads.length ? visibleLeads.map((lead) => <Pressable preserveLayout key={lead.leadId ?? lead.leadCode} accessibilityRole="button" accessibilityLabel={`Open ${show(lead.clientName)} details`} onPress={() => onSelectLead(lead)} style={({ pressed }) => [styles.card, pressed && styles.pressed]}><View style={styles.cardTop}><View style={styles.cardCopy}><Text numberOfLines={1} style={styles.cardName}>{show(lead.clientName)}</Text><Text style={styles.cardMobile}>{roleCode(lead.assignedEmployeeRole) === 'RELATIONSHIP_MANAGER' ? 'RM' : 'SC'} · {show(lead.mobileNumber)}</Text></View><View style={styles.rolePill}><Text numberOfLines={1} style={styles.rolePillText}>{show(lead.leadStatus?.replace(/_/g, ' '))}</Text></View></View><View style={styles.cardDivider} /><View style={styles.cardDetails}><Info label="ASSIGNED TO" value={lead.assignedEmployeeName} /><Info label="ASSIGNED DATE" value={lead.assignedAt} /></View></Pressable>) : <NoFilteredResults />}</ScrollView>;
}

function AssignedClientList({ clients, filters, loading, error, onOpenClient, page, onPage, complete, total }: { clients: AssignedClient[]; filters: AssignmentFilters; loading: boolean; error: string | null; onOpenClient: (client: AssignedClient) => void; page: number; onPage: (page: number) => void; complete: boolean; total?: number }) {
  const mobile = useWindowDimensions().width < 768;
  const visibleClients = clients.filter((client) => matchesAssignmentFilters({ name: client.clientName, mobile: client.mobileNumber, panNumber: client.panNumber, assignedTo: client.assignedEmployeeName, role: client.assignedEmployeeRole, assignedAt: client.assignedAt }, filters));
  const pageClients = assignedClientPageRows(visibleClients, page);
  const globalFilter = Boolean(filters.search.trim() || filters.assignedTo);
  const hasCachedNext = visibleClients.length > (page + 1) * 100;
  const canNext = hasCachedNext || (!complete && !globalFilter && !loading);
  const pageCount = Math.max(1, Math.ceil((globalFilter || complete ? visibleClients.length : total ?? clients.length) / 100));
  if (loading && !pageClients.length) return <View style={styles.state}><ActivityIndicator color="#3156C8" /><Text style={styles.stateText}>Loading assigned clients...</Text></View>;
  if (error && !visibleClients.length) return <View style={styles.state}><Icon source="alert-circle-outline" size={34} color="#B91C1C" /><Text style={styles.stateText}>{error}</Text></View>;
  if (!clients.length) return <View style={styles.state}><Icon source="account-multiple-outline" size={34} color={palette.subtle} /><Text style={styles.stateTitle}>No clients assigned by CRM yet</Text><Text style={styles.stateText}>Clients assigned from the Assign Clients tab will appear here.</Text></View>;
  if (!visibleClients.length) return <NoFilteredResults />;
  return <View style={{ flex: 1, minHeight: 0 }}>
    {error ? <Text accessibilityRole="alert" style={{ color: '#B91C1C', padding: 8 }}>{error}</Text> : null}
    {mobile ? <FlatList style={{ flex: 1 }} data={pageClients} keyExtractor={client => client.id}
      contentContainerStyle={{ padding: 12, gap: 10 }} initialNumToRender={15} maxToRenderPerBatch={15} windowSize={7}
      renderItem={({ item: client }) => <Pressable preserveLayout accessibilityRole="button" accessibilityLabel={`Open ${show(client.clientName)} details`} onPress={() => onOpenClient(client)} style={[styles.card, { width: '100%', minWidth: 0, flexBasis: 'auto', padding: 14 }]}>
        <Text style={[styles.cardName, { fontSize: 15 }]}>{show(client.clientName)}</Text><View style={styles.cardDivider} />
        <View style={[styles.cardDetails, { gap: 14 }]}><Info label="ASSIGNED TO" value={client.assignedEmployeeName} /></View>
      </Pressable>} /> : (
    <ScrollView horizontal style={clientTableStyles.scroll} contentContainerStyle={{ minWidth: '100%', flexGrow: 1 }}>
    <View style={clientTableStyles.table}>
      <View style={[clientTableStyles.row, clientTableStyles.heading]}>
        {['Client name', 'PAN number', 'Assigned to', 'Other Info', 'Location', ''].map((label, index) => <Text key={index} numberOfLines={1} style={[clientTableStyles.cell, clientTableStyles.headingText, index === 0 && clientTableStyles.nameColumn, index === 3 && clientTableStyles.informationColumn, index === 5 && clientTableStyles.actionColumn]}>{label}</Text>)}
      </View>
      <FlatList style={{ flex: 1 }} data={pageClients} keyExtractor={client => client.id}
        initialNumToRender={20} maxToRenderPerBatch={20} windowSize={7}
        renderItem={({ item: client, index }) => <View style={[clientTableStyles.row, index % 2 === 0 ? clientTableStyles.lavender : clientTableStyles.mint]}>
          <Text numberOfLines={2} style={[clientTableStyles.cell, clientTableStyles.nameColumn, clientTableStyles.name]}>{show(client.clientName)}</Text>
          <Text numberOfLines={1} style={clientTableStyles.cell}>{show(client.panNumber)}</Text>
          <Text numberOfLines={2} style={clientTableStyles.cell}>{show(client.assignedEmployeeName)}</Text>
          <View style={[clientTableStyles.cell, clientTableStyles.informationColumn]}>
            <View style={clientTableStyles.informationBox}><Text numberOfLines={2} style={clientTableStyles.informationText}>{show(client.applicationMode)}</Text></View>
          </View>
          <Text numberOfLines={2} style={clientTableStyles.cell}>{show(client.location)}</Text>
          <View style={[clientTableStyles.cell, clientTableStyles.actionColumn]}><Pressable preserveLayout accessibilityRole="button" accessibilityLabel={`Open ${show(client.clientName)} details`} onPress={() => onOpenClient(client)} style={({ pressed }) => [clientTableStyles.details, pressed && styles.pressed]}><Text style={clientTableStyles.detailsText}>Details</Text><Icon source="chevron-right" size={16} color="#3156C8" /></Pressable></View>
        </View>}
      />
    </View>
    </ScrollView>)}
    <View style={clientPagingStyles.bar}>
      <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Previous 100 clients" disabled={page === 0}
        onPress={() => onPage(page - 1)} style={[clientPagingStyles.button, page === 0 && styles.disabled]}>
        <Icon source="chevron-left" size={17} color="#3156C8" /><Text style={clientPagingStyles.buttonText}>Previous</Text>
      </Pressable>
      <Text style={clientPagingStyles.label}>Page {page + 1}{complete || (!globalFilter && total !== undefined) ? ` of ${pageCount}` : ''}</Text>
      <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Next 100 clients" disabled={!canNext}
        onPress={() => onPage(page + 1)} style={[clientPagingStyles.button, !canNext && styles.disabled]}>
        <Text style={clientPagingStyles.buttonText}>Next</Text><Icon source="chevron-right" size={17} color="#3156C8" />
      </Pressable>
    </View>
  </View>;
}

function AssignmentHeaderFilters({ items, targets, filters, onChange, label }: { items: AssignmentFilterItem[]; targets: readonly CrmAssignmentTarget[]; filters: AssignmentFilters; onChange: (filters: AssignmentFilters) => void; label: string }) {
  const styles = useCrmStyles();
  // Older local assignments can retain a differently cased/spelled display
  // name for the same employee. Keep one option per normalized employee name.
  const assignedTo = [...new Map([...targets.map((target) => target.fullName), ...items.map((item) => item.assignedTo)]
    .filter((name): name is string => Boolean(name?.trim()))
    .map((name) => [name.trim().toLocaleLowerCase('en-IN'), name.trim()] as const)).values()];
  // Show both valid CRM assignment roles even when the loaded cards currently
  // happen to belong to only one role.
  const roles = ['RELATIONSHIP_MANAGER', 'SALES_COORDINATOR'];
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [dateTarget, setDateTarget] = useState<'from' | 'to'>('from');
  const update = (next: Partial<AssignmentFilters>) => onChange({ ...filters, ...next });
  const hasFilters = Boolean(filters.search || filters.assignedTo || filters.role || filters.from || filters.to);
  useEffect(() => {
    if (label === 'clients' && (filters.role || filters.from || filters.to)) onChange({ ...filters, role: '', from: '', to: '' });
  }, [label, filters.role, filters.from, filters.to, onChange]);
  const rangeLabel = filters.from || filters.to ? `${filters.from || '...'} to ${filters.to || '...'}` : 'All assigned dates';
  return <><View style={styles.headerFilters}><SearchField value={filters.search} onChangeText={(search) => update({ search })} placeholder={label === 'clients' ? 'Search client name, mobile or PAN' : `Search ${label.slice(0, -1)} name or mobile`} placeholderTextColor="#CBD9FF" inputStyle={styles.headerSearch} />{label !== 'clients' ? <Pressable preserveLayout onPress={() => { setDateTarget('from'); setCalendarOpen(true); }} style={styles.headerDatePicker}><Icon source="calendar-month-outline" size={15} color="#BFD1FF" /><Text numberOfLines={1} style={styles.headerDateText}>{rangeLabel}</Text>{filters.from || filters.to ? <Pressable preserveLayout onPress={() => update({ from: '', to: '' })}><Icon source="close-circle" size={15} color="#BFD1FF" /></Pressable> : <Icon source="chevron-down" size={15} color="#BFD1FF" />}</Pressable> : null}{label === 'clients' ? <CrmAssignedToDropdown value={filters.assignedTo} options={assignedTo} onChange={assignedTo => update({ assignedTo })} /> : <View style={styles.headerPickerShell}><Picker selectedValue={filters.assignedTo} onValueChange={(assignedTo) => update({ assignedTo: String(assignedTo) })} style={styles.headerPicker}><Picker.Item label="All assigned to" value="" />{assignedTo.map((name) => <Picker.Item key={name} label={name} value={name} />)}</Picker></View>}{label !== 'clients' ? <View style={styles.headerPickerShell}><Picker selectedValue={filters.role} onValueChange={(role) => update({ role: String(role) })} style={styles.headerPicker}><Picker.Item label="All roles" value="" />{roles.map((role) => <Picker.Item key={role} label={role === 'RELATIONSHIP_MANAGER' ? 'Relationship Manager' : 'Sales Coordinator'} value={role} />)}</Picker></View> : null}{hasFilters ? <Pressable preserveLayout onPress={() => onChange(emptyAssignmentFilters())} style={styles.clearFilters}><Text style={styles.clearFiltersText}>Clear</Text></Pressable> : null}</View><Modal transparent visible={calendarOpen} animationType="fade" onRequestClose={() => setCalendarOpen(false)}><Pressable preserveLayout style={styles.calendarBackdrop} onPress={() => setCalendarOpen(false)}><Pressable preserveLayout style={styles.calendarCard} onPress={(event) => event.stopPropagation()}><Text style={styles.calendarTitle}>ASSIGNED DATE RANGE</Text><View style={styles.calendarActions}><Pressable preserveLayout onPress={() => setDateTarget('from')} style={[styles.calendarAction, dateTarget === 'from' && styles.calendarActionActive]}><Text style={styles.calendarActionText}>From: {filters.from || 'Choose date'}</Text></Pressable><Pressable preserveLayout onPress={() => setDateTarget('to')} style={[styles.calendarAction, dateTarget === 'to' && styles.calendarActionActive]}><Text style={styles.calendarActionText}>To: {filters.to || 'Choose date'}</Text></Pressable></View><InlineCalendar value={filters[dateTarget]} onSelect={(value) => update({ [dateTarget]: value })} /></Pressable></Pressable></Modal></>;
}

function InlineCalendar({ value, onSelect }: { value: string; onSelect: (value: string) => void }) {
  const initial = value ? new Date(`${value}T12:00:00`) : new Date();
  const [month, setMonth] = useState(() => new Date(initial.getFullYear(), initial.getMonth(), 1));
  const days = Array.from({ length: new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate() }, (_, index) => index + 1);
  const empty = Array.from({ length: (month.getDay() + 6) % 7 });
  const iso = (day: number) => `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return <View style={styles.inlineCalendar}><View style={styles.inlineCalendarHeader}><Pressable preserveLayout onPress={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))}><Icon source="chevron-left" size={18} color="#3156C8" /></Pressable><Text style={styles.inlineCalendarMonth}>{month.toLocaleString('en-IN', { month: 'long', year: 'numeric' })}</Text><Pressable preserveLayout onPress={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))}><Icon source="chevron-right" size={18} color="#3156C8" /></Pressable></View><View style={styles.inlineCalendarGrid}>{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, index) => <Text key={`${day}${index}`} style={styles.inlineCalendarWeekday}>{day}</Text>)}{empty.map((_, index) => <View key={`empty-${index}`} style={styles.inlineCalendarDay} />)}{days.map((day) => <Pressable preserveLayout key={day} onPress={() => onSelect(iso(day))} style={[styles.inlineCalendarDay, value === iso(day) && styles.inlineCalendarDaySelected]}><Text style={[styles.inlineCalendarDayText, value === iso(day) && styles.inlineCalendarDayTextSelected]}>{day}</Text></Pressable>)}</View></View>;
}

function NoFilteredResults() { return <View style={styles.emptyFiltered}><Icon source="filter-off-outline" size={28} color={palette.subtle} /><Text style={styles.stateText}>No assignments match these filters.</Text></View>; }

function Info({ label, value, dark = false }: { label: string; value?: string | null; dark?: boolean }) { return <View style={styles.info}><Text style={[styles.infoLabel, dark && styles.detailLabelDark]}>{label}</Text><Text style={[styles.infoValue, dark && styles.detailValueDark]}>{show(value)}</Text></View>; }

function CrmClientDetailsModal({ client, onClose, onSaved }: { client: AssignedClient | null; onClose: () => void; onSaved: (profile: ClientProfileResponse) => void }) {
  if (!client) return null;
  const profile: ClientProfileResponse = {
    ...client.profile,
    id: client.clientId, clientCode: client.clientCode,
    clientName: client.clientName, mobileNumber: client.mobileNumber,
    email: client.email, alternateMobileNumber: client.alternateMobileNumber,
    panNumber: client.panNumber, location: client.location, clinicAddress: client.clinicAddress,
    speciality: client.speciality, bestTimeToMeet: client.bestTimeToMeet,
    remarks: client.remarks, assignmentDate: client.assignedAt,
    assignedSalesPersonCode: client.salesPersonEmployeeCode,
    assignedSalesPersonName: client.assignedEmployeeName,
  };
  return <CrmClientDetailsDialog key={client.clientCode ?? client.id} client={profile} onClose={onClose} onSaved={onSaved} />;
}

function CrmLeadDetailsModal({ lead, onClose }: { lead: LeadResponse | null; onClose: () => void }) {
  const compact = useWindowDimensions().width < 760;
  const [detail, setDetail] = useState<LeadResponse | null>(null);
  const [meetings, setMeetings] = useState<MeetingResponse[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    setDetail(lead); setMeetings([]); setError(null);
    if (!lead) { setLoading(false); return; }
    setLoading(true);
    const identifier = lead.uniqueLeadId ?? (lead.leadId != null ? String(lead.leadId) : '');
    void (async () => {
      try {
        if (!identifier) throw new Error('Lead identifier is unavailable; meeting history cannot be loaded.');
        const [details, history] = await Promise.all([
          lead.uniqueLeadId ? leadApi.getLeadDetails(lead.uniqueLeadId) : Promise.resolve(null),
          meetingApi.getHistory(identifier),
        ]);
        if (!active) return;
        if (details?.data) setDetail({ ...lead, ...details.data });
        const unique = new Map((history.data ?? []).map(meeting => [meeting.meetingCode ?? String(meeting.id), meeting]));
        const records = await Promise.all([...unique.values()].map(async meeting => {
          if (!meeting.meetingCode) return meeting;
          const response = await meetingApi.getMeeting(meeting.meetingCode);
          return { ...meeting, ...response.data };
        }));
        if (active) setMeetings(records.sort((a, b) => String(b.meetingDate ?? b.createdAt ?? '').localeCompare(String(a.meetingDate ?? a.createdAt ?? ''))));
      } catch (error) { if (active) setError(messageFor(error)); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [lead]);
  if (!lead) return null;
  return <Modal transparent visible animationType="fade" onRequestClose={onClose}>
    <View style={[pcHistoryStyles.backdrop, compact && { padding: 10 }]}>
      <Surface preserveLayout nativeID="blueant-workflow-modal" style={pcHistoryStyles.modal}>
        <View style={[pcHistoryStyles.modalHeader, compact && { paddingRight: 52 }]}>
          <View style={pcHistoryStyles.modalHeaderCopy}>
            <View style={pcHistoryStyles.modalEyebrowRow}><View style={pcHistoryStyles.modalEyebrowDot} /><Text style={pcHistoryStyles.modalEyebrow}>LEAD HISTORY</Text></View>
            <Text numberOfLines={1} style={pcHistoryStyles.modalTitle}>{show(lead.clientName)}</Text>
          </View>
          <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Close lead details" onPress={onClose} style={[pcHistoryStyles.close, compact && { position: 'absolute', top: 10, right: 10 }]}><Icon source="close" size={22} color={palette.textBody} /></Pressable>
        </View>
        <ScrollView contentContainerStyle={[pcHistoryStyles.modalBody, compact && { padding: 10, gap: 9 }]} showsVerticalScrollIndicator>
          <LeadHistoryContent lead={detail ?? lead} meetings={meetings} loading={loading} progress={loading ? 0 : 100} error={error} />
        </ScrollView>
      </Surface>
    </View>
  </Modal>;
}

function DetailSection({ title, fields, dark = false }: { title: string; fields: readonly (readonly (string | undefined | null)[])[]; dark?: boolean }) {
  return <View style={[styles.detailSection, dark && styles.detailSectionDark]}><Text style={[styles.detailSectionTitle, dark && styles.detailSectionTitleDark]}>{title}</Text><View style={styles.detailGrid}>{fields.map(([label, value], index) => <View key={`${label ?? 'field'}-${index}`} style={[styles.detailCell, dark && styles.detailCellDark]}><Text style={[styles.detailLabel, dark && styles.detailLabelDark]}>{String(label ?? '-')}</Text><Text style={[styles.detailValue, dark && styles.detailValueDark]}>{show(value)}</Text></View>)}</View></View>;
}

const styles = StyleSheet.create({
  wheelDateInput: { flex: 1, minWidth: 0, textAlign: 'center', paddingHorizontal: 8, paddingVertical: 4 },
  lockedInput: { backgroundColor: '#EDF0F5', opacity: 0.6 },
  clientFormScroll: { flex: 1 },
  clientFormWrap: { flexGrow: 1 },
  fullWidthField: { flexBasis: '100%', width: '100%', flexShrink: 0 },
  largeTextInput: { minHeight: 120, paddingTop: 12, paddingBottom: 12 },
  clientFormFooter: { marginTop: 'auto', paddingTop: 24, maxWidth: 980, alignSelf: 'center', width: '100%', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 12 },
  clientFooterControl: { width: 220, maxWidth: '100%' },
  modalBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16, backgroundColor: 'rgba(15,23,42,.65)' },
  modalCard: { width: '100%', maxWidth: 760, maxHeight: '86%', overflow: 'hidden', borderRadius: 20, backgroundColor: palette.white },
  modalCardDark: { borderWidth: 1, borderColor: '#263652', backgroundColor: palette.text },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: palette.border, backgroundColor: palette.background },
  modalHeaderDark: { borderBottomColor: '#263652', backgroundColor: '#16233A' },
  modalEyebrow: { color: palette.violet, fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  modalTitle: { marginTop: 3, color: palette.text, fontSize: 19, fontWeight: '900' },
  modalTitleDark: { color: palette.background },
  modalHeaderActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  modalClose: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: palette.border },
  familyHeaderButton: { minHeight: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 10, borderRadius: 7, backgroundColor: '#3156C8' },
  familyHeaderButtonText: { color: palette.white, fontSize: 9, fontWeight: '900' },
  modalMutedTextDark: { color: palette.borderStrong },
  modalContent: { gap: 12, padding: 16 },
  detailSection: { gap: 8, padding: 11, borderWidth: 1, borderColor: '#DCE5F3', borderRadius: 12, backgroundColor: '#F7F9FE' },
  detailSectionDark: { borderColor: '#263652', backgroundColor: '#16233A' },
  detailSectionTitle: { color: '#1E3A8A', fontSize: fontTokens.bodySmall, fontWeight: '900' },
  detailSectionTitleDark: { color: '#BFDBFE' },
  detailGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  detailCell: { minWidth: 0, maxWidth: '100%', flexBasis: 220, flexGrow: 1, flexShrink: 1, paddingHorizontal: 9, paddingVertical: 7, borderWidth: 1, borderColor: '#E1E8F3', borderRadius: 9, backgroundColor: palette.white },
  detailCellDark: { borderColor: palette.textBody, backgroundColor: '#0B1220' },
  detailLabel: { color: palette.muted, fontSize: 8, fontWeight: '900', textTransform: 'uppercase' },
  detailLabelDark: { color: palette.subtle },
  detailValue: { marginTop: 3, color: '#172033', fontSize: fontTokens.caption, fontWeight: '800' },
  detailValueDark: { color: '#F1F5F9' },
  page: { flex: 1, minHeight: 0, gap: 8, paddingHorizontal: 18, paddingVertical: 10, backgroundColor: '#F7F8FA' }, topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: 4, borderWidth: 1, borderColor: '#D8E1F0', borderRadius: 12, backgroundColor: palette.white }, tabs: { minWidth: 260, flex: 1, flexDirection: 'row', gap: 5, padding: 3, borderRadius: 9, backgroundColor: '#F5F7FC' }, tab: { minHeight: 28, flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 7, borderWidth: 1, borderColor: '#FDE68A', borderRadius: 7, backgroundColor: palette.warningSoft }, tabActive: { borderColor: '#D97706', backgroundColor: '#D97706' }, tabIcon: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center', borderRadius: 5, backgroundColor: '#FEF3C7' }, tabIconActive: { backgroundColor: 'rgba(255,255,255,0.18)' }, tabText: { color: palette.warning, fontSize: 9, fontWeight: '800' }, tabTextActive: { color: palette.white, fontWeight: '900' }, darkModeBlackText: { color: '#000000' }, syncButton: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36, paddingHorizontal: 10, borderWidth: 1, borderColor: '#A7DFD7', borderRadius: 8, backgroundColor: '#ECFDF8' }, syncText: { color: '#3156C8', fontSize: fontTokens.caption, fontWeight: '900' }, panel: { flex: 1, minWidth: 0, minHeight: 0, overflow: 'hidden', borderWidth: 1, borderColor: '#DDE3EC', borderRadius: 11, backgroundColor: palette.white }, panelHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 16, paddingVertical: 11, borderLeftWidth: 4, borderLeftColor: '#38BDF8', backgroundColor: '#22356F' }, panelTitle: { color: palette.white, fontSize: fontTokens.bodyMedium, fontWeight: '800' }, panelSubtitle: { marginTop: 3, color: '#CBD9FF', fontSize: 9, fontWeight: '500' }, blankPanel: { flex: 1, minHeight: 260, backgroundColor: palette.white },
  panelHeadingWithFilters: { paddingVertical: 9 }, clientSectionBar: { position: 'relative', flexDirection: 'row', minHeight: 48, padding: 5, borderBottomWidth: 1, borderBottomColor: '#DCE5FA', backgroundColor: '#F8FAFF' }, clientSectionIndicator: { position: 'absolute', top: 5, bottom: 5, left: 5, borderRadius: 9, backgroundColor: palette.violet, elevation: 2, ...platformShadow({ shadowColor: '#312E81', shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } }) }, clientSectionTab: { zIndex: 1, minWidth: 0, flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }, clientSectionText: { color: palette.textBody, fontSize: fontTokens.caption, fontWeight: '900', textAlign: 'center' }, clientSectionTextActive: { color: palette.white }, clientSectionTextDark: { color: '#000000' }, headerFilters: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8 }, headerSearch: { width: 210, minHeight: 38, paddingHorizontal: 11, borderWidth: 1, borderColor: '#7692CE', borderRadius: 8, color: palette.white, fontSize: fontTokens.caption, fontWeight: '700', backgroundColor: '#40568D' }, headerDatePicker: { width: 190, minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, borderRadius: 8, backgroundColor: palette.white }, headerDateText: { flex: 1, color: '#28447F', fontSize: fontTokens.caption, fontWeight: '900' }, headerPickerShell: { width: 165, height: 38, overflow: 'hidden', borderRadius: 8, backgroundColor: palette.white }, headerPicker: { height: 38, color: '#28447F', fontSize: fontTokens.caption, fontWeight: '800' }, calendarBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16, backgroundColor: 'rgba(15,23,42,.5)' }, calendarCard: { width: '100%', maxWidth: 380, gap: 13, padding: 18, borderRadius: 14, backgroundColor: palette.white }, calendarTitle: { color: '#1E3A8A', fontSize: fontTokens.bodySmall, fontWeight: '900' }, calendarActions: { flexDirection: 'row', gap: 8 }, calendarAction: { flex: 1, padding: 10, borderWidth: 1, borderColor: '#C7D2FE', borderRadius: 8, backgroundColor: palette.background }, calendarActionActive: { borderColor: '#3156C8', backgroundColor: '#E8EEFF' }, calendarActionText: { color: '#28447F', fontSize: 9, fontWeight: '800' },
  inlineCalendar: { gap: 8 }, inlineCalendarHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 }, inlineCalendarMonth: { color: '#1E3A8A', fontSize: fontTokens.bodySmall, fontWeight: '900' }, inlineCalendarGrid: { flexDirection: 'row', flexWrap: 'wrap' }, inlineCalendarWeekday: { width: '14.285%', paddingVertical: 5, color: palette.muted, fontSize: 9, fontWeight: '900', textAlign: 'center' }, inlineCalendarDay: { width: '14.285%', height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 7 }, inlineCalendarDaySelected: { backgroundColor: '#3156C8' }, inlineCalendarDayText: { color: palette.textBody, fontSize: fontTokens.caption, fontWeight: '800' }, inlineCalendarDayTextSelected: { color: palette.white }, dateField: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderWidth: 1, borderColor: '#D9DFE9', borderRadius: 9, backgroundColor: palette.white }, dateFieldText: { flex: 1, color: '#172033', fontSize: fontTokens.small, fontWeight: '700' }, dateFieldPlaceholder: { color: '#A1A9B7' }, datePickerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, dateClearText: { color: '#B91C1C', fontSize: fontTokens.caption, fontWeight: '900' }, wheelPicker: { gap: 8 }, wheelPreview: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingVertical: 8, borderWidth: 1, borderColor: palette.border, borderRadius: 9, backgroundColor: palette.background }, wheelPreviewText: { color: '#1E293B', fontSize: fontTokens.bodySmall, fontWeight: '900' }, wheelHint: { color: palette.subtle, fontSize: 9, fontWeight: '700', textAlign: 'center' }, wheelColumns: { flexDirection: 'row', gap: 7, padding: 4, borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 11, backgroundColor: palette.background }, wheelColumn: { flex: 1, overflow: 'hidden', borderRadius: 8, backgroundColor: palette.white }, wheelLabel: { paddingTop: 6, paddingBottom: 4, color: palette.subtle, fontSize: 8, fontWeight: '900', letterSpacing: .7, textAlign: 'center', backgroundColor: palette.white }, wheelScroll: { height: 126 }, wheelList: { paddingVertical: 3 }, wheelOption: { height: 25, alignItems: 'center', justifyContent: 'center', marginHorizontal: 3, marginVertical: 1, borderRadius: 5 }, wheelOptionSelected: { backgroundColor: '#E9EDF3', borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#D5DAE2' }, wheelOptionText: { color: '#A0A8B5', fontSize: fontTokens.caption, fontWeight: '700' }, wheelOptionTextSelected: { color: '#172033', fontSize: fontTokens.small, fontWeight: '900' }, wheelDoneButton: { minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 9, backgroundColor: '#1E293B' }, wheelDoneText: { color: palette.white, fontSize: fontTokens.small, fontWeight: '900' },
  formWrap: { padding: 22, paddingBottom: 36 }, documentFormWrap: { paddingTop: 16, paddingBottom: 22 }, formIntro: { flexDirection: 'row', alignItems: 'center', gap: 11, maxWidth: 980, alignSelf: 'center', width: '100%', paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: '#E7EAF0' }, documentFormIntro: { gap: 9, paddingBottom: 10 }, formIntroIcon: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#E8EFFF' }, documentFormIntroIcon: { width: 42, height: 42, borderRadius: 11 }, formIntroTitle: { color: theme.colors.text, fontSize: 17, fontWeight: '900' }, documentFormIntroTitle: { fontSize: 15 }, formIntroText: { marginTop: 4, color: '#718096', fontSize: fontTokens.small, fontWeight: '600' }, documentFormIntroText: { marginTop: 2, fontSize: fontTokens.caption }, grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, maxWidth: 980, alignSelf: 'center', width: '100%', marginTop: 14 }, field: { flexBasis: 220, flexGrow: 0, flexShrink: 1 }, actionField: { flexBasis: 220, flexGrow: 0, flexShrink: 1, gap: 8, justifyContent: 'flex-end' }, assignmentActionField: { flexBasis: 456, flexDirection: 'row', alignItems: 'flex-start', gap: 8 }, assignmentActionControl: { width: 224 }, label: { marginBottom: 6, color: '#475569', fontSize: fontTokens.caption, fontWeight: '900' }, input: { minHeight: 44, paddingHorizontal: 12, borderWidth: 1, borderColor: '#D9DFE9', borderRadius: 9, color: '#172033', fontSize: fontTokens.small, fontWeight: '700', backgroundColor: palette.white }, selectShell: { overflow: 'hidden', minHeight: 44, borderWidth: 1, borderColor: '#D9DFE9', borderRadius: 9, backgroundColor: palette.white }, select: { minHeight: 44, color: '#172033', fontSize: fontTokens.small, fontWeight: '700' }, selectedTarget: { marginTop: 6, color: '#047857', fontSize: 9, fontWeight: '800' }, documentUploadGrid: { flexBasis: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: 9 }, documentUploadCard: { minWidth: 250, flexBasis: '49.4%', flexGrow: 0, paddingHorizontal: 10, paddingVertical: 9, gap: 3, borderWidth: 1, borderColor: '#E1E7EF', borderRadius: 10, backgroundColor: palette.white }, documentUploadCardComplete: { borderWidth: 1.5, borderColor: '#86EFAC', backgroundColor: '#F0FDF4', ...platformShadow({ shadowColor: palette.success, shadowOpacity: .06, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } }) }, documentUploadTop: { flexDirection: 'row', alignItems: 'center', gap: 8 }, documentTypeIcon: { width: 29, height: 29, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: '#F1F5F9' }, documentUploadCopy: { flex: 1, minWidth: 0 }, documentUploadLabel: { color: '#1E293B', fontSize: fontTokens.caption, fontWeight: '900' }, documentUploadStatus: { marginTop: 1, color: '#7B879A', fontSize: 8, fontWeight: '700' }, documentUploadButton: { minWidth: 76, minHeight: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 8, borderWidth: 1, borderColor: '#B8C7F4', borderRadius: 6, backgroundColor: '#F5F7FF' }, documentUploadButtonText: { color: '#3156C8', fontSize: 9, fontWeight: '900' }, documentUploadedRow: { flexDirection: 'row', alignItems: 'center', gap: 5 }, documentStatusPill: { minHeight: 23, flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, borderRadius: 99, backgroundColor: '#DCFCE7' }, documentStatusPillText: { color: '#047857', fontSize: 8, fontWeight: '900' }, documentUploadActions: { flexDirection: 'row', alignItems: 'center', gap: 5 }, documentReplaceAction: { minHeight:25, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 7, borderWidth: 1, borderColor: '#BFDBFE', borderRadius: 7, backgroundColor: palette.white }, documentUploadedText: { marginLeft: 37, color: '#047857', fontSize: 8, fontWeight: '800' }, documentReplaceText: { color: palette.primary, fontSize: 8, fontWeight: '900' }, documentCancelAction: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: palette.dangerBright, borderRadius: 8, backgroundColor: '#FEE2E2', elevation: 2, ...platformShadow({ shadowColor: palette.danger, shadowOpacity: .14, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } }) }, documentUploadError: { color: '#B91C1C', fontSize: 8, fontWeight: '700' }, validateButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderWidth: 1, borderColor: '#A5B4FC', borderRadius: 8, backgroundColor: palette.violetSoft }, validateButtonText: { color: '#3156C8', fontSize: fontTokens.caption, fontWeight: '900' }, assignButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 9, backgroundColor: palette.violet }, darkDisabledButton: { backgroundColor: palette.violet }, assignButtonText: { color: palette.white, fontSize: fontTokens.small, fontWeight: '900' }, completionHint: { flexBasis: '100%', marginTop: 2, color: palette.warning, fontSize: 8, fontWeight: '800' }, feedback: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: 980, alignSelf: 'center', width: '100%', marginTop: 14, padding: 11, borderRadius: 9 }, feedbackSuccess: { backgroundColor: palette.successSoft }, feedbackError: { backgroundColor: '#FEF2F2' }, feedbackText: { flex: 1, color: '#15803D', fontSize: fontTokens.small, fontWeight: '700' }, feedbackErrorText: { color: '#B91C1C' },
  formIntroCopy: { flex: 1, minWidth: 0 },
  state: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 9, minHeight: 280, padding: 25 }, stateTitle: { color: theme.colors.text, fontSize: 15, fontWeight: '900' }, stateText: { maxWidth: 400, color: palette.muted, fontSize: fontTokens.bodySmall, fontWeight: '600', textAlign: 'center' }, cards: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 12, paddingBottom: 28 }, card: { minWidth: 280, flexBasis: '31.9%', flexGrow: 0, flexShrink: 1, padding: 11, borderWidth: 1, borderTopWidth: 2, borderTopColor: '#D97706', borderLeftWidth: 4, borderLeftColor: '#D97706', borderColor: '#DCE3ED', borderRadius: 12, backgroundColor: palette.white }, cardTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }, cardCopy: { minWidth: 0, flex: 1 }, cardName: { color: theme.colors.text, fontSize: fontTokens.body, fontWeight: '900' }, cardMobile: { marginTop: 3, color: '#71809A', fontSize: 9, fontWeight: '700' }, rolePill: { maxWidth: '48%', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 99, backgroundColor: '#FFF7E8' }, rolePillText: { color: '#A95A08', fontSize: 8, fontWeight: '900' }, cardDivider: { height: 1, marginVertical: 10, backgroundColor: '#E8EDF4' }, cardDetails: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, info: { minWidth: 88, flexGrow: 1 }, infoLabel: { color: palette.muted, fontSize: 8, fontWeight: '900' }, infoValue: { marginTop: 3, color: '#42536F', fontSize: 9, fontWeight: '800' },
  familyLoading: { minHeight: 180, alignItems: 'center', justifyContent: 'center', gap: 9 }, familySummary: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 10, borderWidth: 1, borderColor: '#DDE7F8', borderRadius: 10, backgroundColor: '#F7F9FF' }, familySummaryDark: { borderColor: palette.textBody, backgroundColor: '#0B1220' }, familyForm: { gap: 8, padding: 11, borderWidth: 1, borderColor: '#DCE5F3', borderRadius: 12, backgroundColor: '#F7F9FE' }, familyFormDark: { borderColor: '#263652', backgroundColor: '#16233A' }, familyInputDark: { borderColor: palette.textBody, color: palette.background, backgroundColor: '#0B1220' }, familySelectShellDark: { borderColor: palette.textBody, backgroundColor: '#0B1220' }, familySelectDark: { color: palette.background, backgroundColor: '#0B1220' }, familyHint: { color: palette.muted, fontSize: 9, fontWeight: '700' }, familyAction: { minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: '#3156C8' }, familyActionText: { color: palette.white, fontSize: fontTokens.caption, fontWeight: '900' }, familyError: { padding: 10, borderRadius: 8, color: '#B91C1C', fontSize: fontTokens.caption, fontWeight: '800', backgroundColor: '#FEF2F2' },
  clearFilters: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 7, backgroundColor: '#FEE2E2' }, clearFiltersText: { color: '#B91C1C', fontSize: 9, fontWeight: '900' }, emptyFiltered: { width: '100%', minHeight: 180, alignItems: 'center', justifyContent: 'center', gap: 8 }, disabled: { opacity: 0.55 }, pressed: { opacity: 0.82 },
});

// Scoped to CRM Assigned Clients; other assignment lists keep their existing layouts.
const clientTableStyles = StyleSheet.create({
  scroll: { flex: 1 },
  table: { flex: 1, minWidth: 1050 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 34, borderBottomWidth: 1, borderBottomColor: '#E2E8F0', paddingHorizontal: 12 },
  heading: { minHeight: 48, backgroundColor: '#EEF3FF' },
  cell: { flex: 1, minWidth: 0, paddingHorizontal: 8, paddingVertical: 5, fontSize: fontTokens.body, color: '#23365E' },
  headingText: { fontSize: fontTokens.small, fontWeight: '800', textTransform: 'uppercase', color: '#43609B', letterSpacing: 0.5 },
  nameColumn: { flex: 1.5 },
  informationColumn: { flex: 1.2, maxWidth: 240 },
  informationBox: { width: '100%', paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: '#DCE4F1', borderRadius: 7, backgroundColor: '#FFFFFF' },
  informationText: { color: '#334155', fontSize: fontTokens.bodySmall, lineHeight: 16 },
  actionColumn: { flex: 0.8 },
  name: { fontSize: fontTokens.small, fontWeight: '800', color: '#10294F' },
  lavender: { backgroundColor: '#FFFFFF' },
  mint: { backgroundColor: '#F6F8FC' },
  details: { minHeight: 26, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderWidth: 1, borderColor: '#C9D5F2', borderRadius: 9, backgroundColor: '#F3F6FF', paddingHorizontal: 10 },
  detailsText: { color: '#3156C8', fontSize: fontTokens.bodySmall, fontWeight: '800' },
});

const clientPagingStyles = StyleSheet.create({
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 4, paddingHorizontal: 12, paddingVertical: 4, backgroundColor: '#F8FAFF', borderTopWidth: 1, borderTopColor: '#DFE6F5' },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 26, paddingHorizontal: 8, borderRadius: 6, borderWidth: 1, borderColor: '#D6E0F5', backgroundColor: palette.white },
  buttonText: { fontSize: fontTokens.small, color: '#3156C8', fontWeight: '700' },
  label: { fontSize: fontTokens.small, color: palette.muted, fontWeight: '600' },
});

function useCrmStyles(): { [K in keyof typeof styles]: import('react-native').ViewStyle & import('react-native').TextStyle } {
  const mobile = useWindowDimensions().width < 768;
  if (!mobile) return styles;
  return {
    ...styles,
    page: { ...styles.page, paddingHorizontal: 8, paddingVertical: 8 },
    topBar: { ...styles.topBar, alignItems: 'center', gap: 4 },
    tabs: { ...styles.tabs, flex: 0, minWidth: 0 },
    tab: { ...styles.tab, flex: 0, minHeight: 44, paddingHorizontal: 12 },
    tabText: { ...styles.tabText, fontSize: fontTokens.bodySmall },
    syncButton: { ...styles.syncButton, minHeight: 44, paddingHorizontal: 8 },
    panelHeading: { ...styles.panelHeading, flexDirection: 'column', alignItems: 'stretch', paddingHorizontal: 12 },
    panelHeadingWithFilters: { ...styles.panelHeadingWithFilters, flexDirection: 'column', alignItems: 'stretch' },
    panelTitle: { ...styles.panelTitle, fontSize: 17 },
    panelSubtitle: { ...styles.panelSubtitle, fontSize: fontTokens.small },
    headerFilters: { ...styles.headerFilters, width: '100%', flex: 0, flexGrow: 1, justifyContent: 'flex-start' },
    headerSearch: { ...styles.headerSearch, width: '100%', minWidth: 0, minHeight: 44, fontSize: fontTokens.bodySmall },
    headerDatePicker: { ...styles.headerDatePicker, width: '100%', minHeight: 44 },
    headerPickerShell: { ...styles.headerPickerShell, width: '100%', height: 44 },
    headerPicker: { ...styles.headerPicker, height: 44, fontSize: fontTokens.bodySmall },
    formWrap: { ...styles.formWrap, padding: 14, paddingBottom: 24 },
    formIntro: { ...styles.formIntro, alignItems: 'flex-start' },
    grid: { ...styles.grid, gap: 14 },
    field: { ...styles.field, flexBasis: '100%', width: '100%', minWidth: 0 },
    actionField: { ...styles.actionField, flexBasis: '100%', width: '100%' },
    input: { ...styles.input, fontSize: fontTokens.bodyMedium, minHeight: 46 },
    select: { ...styles.select, fontSize: fontTokens.bodyMedium, minHeight: 46 },
    label: { ...styles.label, fontSize: fontTokens.bodySmall },
    clientFooterControl: { ...styles.clientFooterControl, width: '100%' },
    clientFormFooter: { ...styles.clientFormFooter, paddingTop: 18 },
    card: { ...styles.card, minWidth: 0, flexBasis: '100%', width: '100%', padding: 14 },
    cardName: { ...styles.cardName, fontSize: 15 },
    cardMobile: { ...styles.cardMobile, fontSize: fontTokens.small },
    documentUploadCard: { ...styles.documentUploadCard, minWidth: 0, flexBasis: '100%', width: '100%' },
    documentUploadTop: { ...styles.documentUploadTop, flexWrap: 'wrap' },
  };
}
