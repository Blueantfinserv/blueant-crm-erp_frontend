import { PcPopupHeader } from './salesCoordinator/components/PcPopupHeader';
import { MobileMeetingHeader } from './salesCoordinator/components/MobileMeetingHeader';
import { PcAmbientLight } from './salesCoordinator/components/PcAmbientLight';
import { Surface } from '../components/ui/Surface';
import { palette, fontTokens } from '../theme/designTokens';
import { leadDraftPayload, clientDraftPayload, restoreLeadDraft, restoreClientDraft } from './salesCoordinator/verificationDraft';
import { loadVerifiedLeadDetails, normalizeLeadMeetingFields, normalizeVerifiedLeadRecord } from './salesCoordinator/verifiedLeadSearch';
import { createServerVerifiedMeetingPager } from './salesCoordinator/serverVerifiedMeetingPager';
import { buildCoordinatorTasks, coordinatorTaskStatus } from './salesCoordinator/coordinatorTasks';
import { crmAssignmentApi } from '../api/crmAssignment';
import { loadAssignedLeadHistoryExport } from './salesCoordinator/assignedLeadHistoryExport';
import { PasswordProtectedExportButton,VerifiedMeetingsExportButton } from './salesCoordinator/components/VerifiedMeetingsExportButton';
import { memo,useCallback,useEffect,useMemo,useRef,useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Platform, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { Button as Pressable } from '../components/ui/Button';
import { SearchField } from '../components/ui/SearchField';
import { Icon } from 'react-native-paper';
import { TopNavigation } from '../layout/TopNavigation';
import type { AuthUser } from '../types/auth';
import { clientMeetingApi } from '../api/clientMeeting';
import { leadApi } from '../api/lead';
import { meetingApi } from '../api/meeting';
import { leadService } from '../services/LeadService';
import { meetingService } from '../services/MeetingService';
import { SecureStorageService } from '../services/SecureStorageService';
import { subscribeClientMeetingChanges } from '../utils/clientMeetingChanges';
import { useAppTheme } from '../theme/ThemeProvider';
import type { ClientMeetingVerificationResponse, CrmAssignmentTarget } from '../types/crm';
import type { AssignLeadRequest,LeadResponse } from '../types/lead';
import type { MeetingResponse,MeetingVerificationRequest } from '../types/meeting';
import { createMeetingVerificationForm,mergeMissingMeetingVerificationForm } from './meetingVerificationForm';
import { AssignedLeadCards,AssignLeadForm,HeaderLeadFilters } from './salesCoordinator/components/AssignedLeads';
import { AutoRefreshBadge,Pagination,State,TaskToolbar } from './salesCoordinator/components/CoordinatorControls';
import { LeadHistoryContent } from './salesCoordinator/components/LeadHistory';
import { ClientVerificationDetails,Details,VerificationDetails } from './salesCoordinator/components/MeetingDetails';
import { Cards,MeetingTableHeader } from './salesCoordinator/components/MeetingTable';
import { ClientVerificationFields,LeadVerificationPopup } from './salesCoordinator/components/VerificationForms';
import { clientBusinessDefinition,FIELDS,NOT_CONDUCTED_FIELDS,PAGE_SIZE,SALES_PERSONS,TABS } from './salesCoordinator/coordinatorConstants';
import { searchedClientVerificationRecord,loadVerifiedClientSearchRecords,assignedSalesPersonForMobile,priorClientVerification,clientMeetingAsCoordinatorRecord,hydrateCoordinatorClientMeeting,loadClientVerificationAutofill,loadLeadVerificationAutofill,loadCoordinatorAssignedLeads,loadPendingClientMeetings } from './salesCoordinator/coordinatorData';
import { downloadCsv,exportDatePart,exportNamePart } from './salesCoordinator/coordinatorExport';
import { resolveVerifiedSummaryExportFields,VERIFIED_SUMMARY_EXPORT_HEADERS,verifiedSummaryExportRows } from './salesCoordinator/verifiedSummaryExport';
import { filterMeetingRecords } from './salesCoordinator/coordinatorFilters';
import { clientBusinessTypes,clientInvestmentTotal,emptyAssignForm,emptyClientVerificationForm,emptyForm } from './salesCoordinator/coordinatorForms';
import type { AssignedDateRange,ClientVerificationForm,MeetingColumnFilter,Tab } from './salesCoordinator/coordinatorTypes';
import { matchesCoordinatorAssignment,clientMeetingTime,isAlreadyAssignedError,isNotConductedMeeting,isValidAmount,isVerificationFieldVisible,localToday,matchesAssignedDate,matchesSearch,timeText } from './salesCoordinator/coordinatorUtils';
import { mergeVerifiedMeetings,saveStoredVerifiedClientMeetings } from './salesCoordinator/verifiedMeetingStorage';
import { popupStyles,styles } from './salesCoordinatorStyles';

type DeferredLoadingTab = 'tasks' | 'assignedLeads';
const brandAsset = require('../../assets/blueAnt.png');

const VerifiedMeetingSearchControls = memo(function VerifiedMeetingSearchControls({
  value, compact, busy, disabled, onSearch, onTyping, onExport,
}: {
  value: string;
  compact: boolean;
  busy: boolean;
  disabled: boolean;
  onSearch: (value: string) => void;
  onTyping: () => void;
  onExport: () => void;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    if (draft === value || !draft.trim()) return;
    const timer = setTimeout(() => onSearch(draft), 280);
    return () => clearTimeout(timer);
  }, [draft, onSearch, value]);
  const changeDraft = (next: string) => {
    onTyping();
    setDraft(next);
    if (!next.trim()) onSearch('');
  };
  return <View style={[styles.verifiedSearchControls, compact && styles.verifiedSearchControlsCompact]}>
    <SearchField value={draft} onChangeText={changeDraft} onSubmitEditing={() => onSearch(draft)} returnKeyType="search" autoCapitalize="none" autoCorrect={false} placeholder="Search lead name or number" placeholderTextColor="#CBD9FF" inputStyle={[styles.headerSearch, styles.verifiedSearchInput, compact && styles.headerSearchCompact, compact && { flex: 1, width: undefined, minWidth: 0 }]} />
    <VerifiedMeetingsExportButton compact={compact} busy={busy} disabled={disabled || draft !== value} onExport={onExport} />
  </View>;
});

export function SalesCoordinatorScreen({ permissions, activeTab, onTabChange, currentDate, user, onLogout }: {
  permissions?: readonly string[] | null;
  activeTab?: Tab;
  onTabChange?: (tab: Tab) => void;
  currentDate?: string;
  user?: AuthUser | null;
  onLogout?: () => void;
}) {
  const { isDark } = useAppTheme();
  const { width: windowWidth } = useWindowDimensions();
  const compact = windowWidth < 760;
  const showSidebar = windowWidth >= 1200;
  const workspaceDate = currentDate ?? new Intl.DateTimeFormat('en-US', {
    weekday: 'long', month: 'short', day: 'numeric', year: 'numeric',
  }).format(new Date());
  const pageSize = compact ? 10 : PAGE_SIZE;
  const [mobileMeetingPage, setMobileMeetingPage] = useState(0);
  const [localTab, setLocalTab] = useState<Tab>('today');
  const tab = activeTab ?? localTab;
  const [todaySearch, setTodaySearch] = useState('');
  const coordinatorMenu = showSidebar ? undefined : [
    ...TABS.map((item) => ({ key: item.key, label: item.label, active: item.key === tab })),
    { key: 'profile', label: 'My Profile', active: false },
  ];
  const activeTabRef = useRef(tab);
  activeTabRef.current = tab;
  const setTab = (value: Tab) => { setLocalTab(value); onTabChange?.(value); };
  const [pending, setPending] = useState<MeetingResponse[]>([]);
  const pendingSources = useRef<{ leads: MeetingResponse[] | null; clients: MeetingResponse[] | null; partialClients: MeetingResponse[] }>({ leads: null, clients: null, partialClients: [] });
  const [verified, setVerified] = useState<MeetingResponse[]>([]);
  const [verifiedEmployeeTargets, setVerifiedEmployeeTargets] = useState<CrmAssignmentTarget[]>([]);
  const [verifiedEmployeeDirectoryError, setVerifiedEmployeeDirectoryError] = useState<string | null>(null);
  const employeeDirectoryScope = SecureStorageService.getSessionScope();
  const [verifiedTotal, setVerifiedTotal] = useState(0);
  const verifiedRequestKey = useRef('');
  const verifiedView = useRef({ page: 0, search: '', filters: {} as MeetingColumnFilter });
  const verifiedEmployeeDirectory = useRef<{
    scope: string; source?: typeof crmAssignmentApi.getVerificationTargets; targets?: CrmAssignmentTarget[]; request?: Promise<CrmAssignmentTarget[]>;
  }>({ scope: '' });
  const loadVerifiedEmployeeDirectory = useCallback((onTargets?: (targets: CrmAssignmentTarget[]) => void): Promise<CrmAssignmentTarget[]> => {
    const scope = SecureStorageService.getSessionScope();
    // Also discard a directory retained by Fast Refresh from the old CRM host.
    if (verifiedEmployeeDirectory.current.scope !== scope || verifiedEmployeeDirectory.current.source !== crmAssignmentApi.getVerificationTargets)
      verifiedEmployeeDirectory.current = { scope, source: crmAssignmentApi.getVerificationTargets };
    const entry = verifiedEmployeeDirectory.current;
    if (entry.targets) { onTargets?.(entry.targets); return Promise.resolve(entry.targets); }
    if (entry.request) return entry.request;
    const check = () => {
      if (scope !== SecureStorageService.getSessionScope() || entry !== verifiedEmployeeDirectory.current)
        throw Object.assign(new Error('Employee directory request cancelled.'), { name: 'AbortError' });
    };
    const request = crmAssignmentApi.getVerificationTargets(targets => { check(); onTargets?.(targets); }).then(targets => {
      check(); entry.targets = targets; return targets;
    }).finally(() => { if (entry.request === request) entry.request = undefined; });
    entry.request = request;
    return request;
  }, []);
  useEffect(() => {
    setVerifiedEmployeeTargets([]);
    setVerifiedEmployeeDirectoryError(null);
  }, [employeeDirectoryScope]);
  useEffect(() => {
    if (tab !== 'today' && tab !== 'responses') return;
    let active = true;
    const appendTargets = (targets: CrmAssignmentTarget[]) => {
      if (!active) return;
      setVerifiedEmployeeTargets(current => {
        const merged = new Map(current.map(target => [target.employeeCode, target]));
        targets.forEach(target => merged.set(target.employeeCode, target));
        return [...merged.values()];
      });
    };
    setVerifiedEmployeeDirectoryError(null);
    void loadVerifiedEmployeeDirectory(appendTargets).then(appendTargets).catch(error => {
      if (active && !(error instanceof Error && error.name === 'AbortError')) {
        setVerifiedEmployeeDirectoryError(error instanceof Error ? error.message : 'Assigned employee names could not be loaded.');
      }
    });
    return () => { active = false; };
  }, [loadVerifiedEmployeeDirectory, tab]);
  const verifiedPager = useMemo(() => createServerVerifiedMeetingPager({
    prospects: async (body, page, size, signal, sort) => {
      const response = await meetingApi.search(body, page, size, signal, sort);
      if (!response.data || !Array.isArray(response.data.content)) throw new Error('Verified lead page is unavailable.');
      return response.data;
    },
    clients: (body, page, size, signal, sort) => clientMeetingApi.searchVerifications(body, page, size, signal, sort),
    mapProspect: record => ({ ...normalizeVerifiedLeadRecord(record), verificationStatus: record.verificationStatus ?? 'VERIFIED' }),
    mapClients: (entries, signal) => loadVerifiedClientSearchRecords(entries, signal),
    directory: async () => {
      const targets = await loadVerifiedEmployeeDirectory();
      const names = new Set(targets.map(target => target.fullName.trim().toLowerCase()));
      return [...targets, ...SALES_PERSONS.filter(employee => !names.has(employee.name.toLowerCase()))
        .map(employee => ({ employeeCode: employee.code, fullName: employee.name }))];
    },
    scope: () => SecureStorageService.getSessionScope(),
    onClear: () => {
      verifiedEmployeeDirectory.current = { scope: SecureStorageService.getSessionScope() };
    },
  }), []);
  const invalidateVerifiedSnapshot = useCallback(() => {
    verifiedPager.clear();
  }, [verifiedPager]);
  const verifiedMeetingsRef = useRef<MeetingResponse[]>([]);
  const loadVerifiedAssignedEmployeeNames = useCallback(async (onDirectoryNames?: (names: string[]) => void) => {
    const directory = loadVerifiedEmployeeDirectory(targets => {
      const names = targets.map(target => target.fullName.trim()).filter(Boolean);
      onDirectoryNames?.(names);
    });
    const targets = await directory;
    const names = targets.map(target => target.fullName.trim()).filter(Boolean);
    return [...new Set([...names, ...verifiedMeetingsRef.current
      .map(record => (record.employeeName ?? record.assignedEmployeeName)?.trim())
      .filter((name): name is string => Boolean(name))])];
  }, []);
  const [meetings, setMeetings] = useState<MeetingResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [pendingLoading, setPendingLoading] = useState(true);
  const [pendingLoadingProgress, setPendingLoadingProgress] = useState(0);
  const [pendingLoadError, setPendingLoadError] = useState<string | null>(null);
  const [verifiedLoading, setVerifiedLoading] = useState(true);
  const [verifiedSearching, setVerifiedSearching] = useState(false);
  const [verifiedLoadingProgress, setVerifiedLoadingProgress] = useState(0);
  const [verifiedLoadError, setVerifiedLoadError] = useState<string | null>(null);
  const [tabLoading, setTabLoading] = useState<Partial<Record<DeferredLoadingTab, boolean>>>({});
  const [tabLoadingProgress, setTabLoadingProgress] = useState<Record<DeferredLoadingTab, number>>({ tasks: 0, assignedLeads: 0 });
  const [tabLoadingError, setTabLoadingError] = useState<Partial<Record<DeferredLoadingTab, string | null>>>({});
  const tabLoadInFlight = useRef(new Set<DeferredLoadingTab>());
  const [refreshing, setRefreshing] = useState(false);
  const nextRefreshAt = useRef(Date.now() + 60_000);
  const nextVerifiedRefreshAt = useRef(Date.now() + 5 * 60_000);
  const nextTaskRefreshAt = useRef(Date.now() + 60 * 60_000);
  const nextAssignedLeadsRefreshAt = useRef(Date.now() + 30 * 60_000);
  const [refreshErrors, setRefreshErrors] = useState<Partial<Record<Tab, string | null>>>({});
  const refreshError = refreshErrors[tab];
  const setRefreshError = (source: Tab, message: string | null) => setRefreshErrors(current => ({ ...current, [source]: message }));
  const loadInFlight = useRef(false);
  const pendingRefreshInFlight = useRef(false);
  const verifiedRefreshInFlight = useRef(false);
  const taskRefreshInFlight = useRef(false);
  const assignedLeadsRefreshInFlight = useRef(false);
  const dataGeneration = useRef(0);
  const hasLoaded = useRef(false);
  const hasVerifiedData = useRef(false);
  const mounted = useRef(true);
  const backgroundControllers = useRef(new Set<AbortController>());
  const pendingController = useRef<AbortController | null>(null);
  const verifiedController = useRef<AbortController | null>(null);
  const selectionController = useRef<AbortController | null>(null);
  const pendingRun = useRef<Promise<MeetingResponse[] | null> | null>(null);
  const verifiedRun = useRef<Promise<MeetingResponse[] | null> | null>(null);
  const verifiedRefreshQueued = useRef(false);
  const [openingMeeting, setOpeningMeeting] = useState(false);
  const [openingError, setOpeningError] = useState<string | null>(null);
  const [autofillWarning, setAutofillWarning] = useState<string | null>(null);

  const hasTaskData = useRef(false);
  const hasAssignedLeadsData = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<MeetingResponse | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [clientForm, setClientForm] = useState<ClientVerificationForm>(() => emptyClientVerificationForm());
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const [taskSearch, setTaskSearch] = useState('');
  const [taskPage, setTaskPage] = useState(0);
  const [todayColumnFilters, setTodayColumnFilters] = useState<MeetingColumnFilter>({});
  const [responseColumnFilters, setResponseColumnFilters] = useState<MeetingColumnFilter>({});
  const [taskColumnFilters, setTaskColumnFilters] = useState<MeetingColumnFilter>({});
  const [debouncedResponseSearch, setDebouncedResponseSearch] = useState('');
  const [verifiedSearchReset, setVerifiedSearchReset] = useState(0);
  verifiedView.current = { page: mobileMeetingPage, search: debouncedResponseSearch, filters: responseColumnFilters };
  const cancelVerifiedSearch = useCallback(() => {
    verifiedController.current?.abort();
  }, []);
  const applyVerifiedSearch = useCallback((value: string) => {
    setMobileMeetingPage(0);
    setDebouncedResponseSearch(value);
  }, []);
  const [assignedSearch, setAssignedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'TODAY' | 'PENDING'>('ALL');
  const [assignForm, setAssignForm] = useState(emptyAssignForm);
  const [assigning, setAssigning] = useState(false);
  const [assignMessage, setAssignMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [assignedLeads, setAssignedLeads] = useState<LeadResponse[]>([]);
  const [assignedLeadsPage, setAssignedLeadsPage] = useState(0);
  const [coordinatorFilter, setCoordinatorFilter] = useState('');
  const [assignedSalesPersonFilter, setAssignedSalesPersonFilter] = useState('');
  const [assignedDateRange, setAssignedDateRange] = useState<AssignedDateRange>({ from: '', to: '' });
  const [historyLead, setHistoryLead] = useState<LeadResponse | null>(null);
  const [historyMeetings, setHistoryMeetings] = useState<MeetingResponse[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyLoadingProgress, setHistoryLoadingProgress] = useState(0);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const historyGeneration = useRef(0);

  const commitVerifiedMeetings = (records: MeetingResponse[]) => {
    verifiedMeetingsRef.current = records;
    setVerified(records);
  };
  const [exportingAssignedLeads, setExportingAssignedLeads] = useState(false);
  const assignedExportInFlight = useRef(false);
  const [assignedExportProgress, setAssignedExportProgress] = useState('');
  const [assignedExportError, setAssignedExportError] = useState<string | null>(null);
  const [verifiedExportError, setVerifiedExportError] = useState<string | null>(null);
  const [exportingVerified, setExportingVerified] = useState(false);
  const verifiedExportInFlight = useRef(false);
  const [verifiedExportProgress, setVerifiedExportProgress] = useState('');
  const exportVerifiedMeetings = async () => {
    if (verifiedExportInFlight.current) return;
    if (Platform.OS !== 'web') { Alert.alert('Excel export', 'Excel export is currently available on the web version.'); return; }
    verifiedExportInFlight.current = true;
    const exportScope = SecureStorageService.getSessionScope();
    const controller = new AbortController(); backgroundControllers.current.add(controller);
    setExportingVerified(true);
    setVerifiedExportError(null);
    try {
      const view = verifiedView.current;
      const records = await verifiedPager.exportMatches({ search: view.search, clientFilters: { ...view.filters } },
        controller.signal, setVerifiedExportProgress);
      if (exportScope !== SecureStorageService.getSessionScope()) throw new Error('Authentication session changed. Please retry the export.');
      const exportRecords = await resolveVerifiedSummaryExportFields(records, {
        meeting: (code, signal) => clientMeetingApi.getMeeting(code, signal),
        prospectMeeting: async (code, signal) => (await meetingApi.getMeeting(code, signal)).data,
        profile: (code, signal) => clientMeetingApi.getProfile(code, signal),
        scope: () => SecureStorageService.getSessionScope(),
      }, controller.signal, setVerifiedExportProgress);
      if (controller.signal.aborted || !mounted.current) return;
      if (exportScope !== SecureStorageService.getSessionScope()) throw new Error('Authentication session changed. Please retry the export.');
      downloadCsv(VERIFIED_SUMMARY_EXPORT_HEADERS, verifiedSummaryExportRows(exportRecords), `verified-meetings-${localToday()}`);
    } catch (cause) {
      const cancelled = controller.signal.aborted;
      controller.abort();
      if (mounted.current && !cancelled) setVerifiedExportError(`Export not downloaded: ${cause instanceof Error ? cause.message : 'Verified meetings could not be loaded.'}`);
    } finally {
      backgroundControllers.current.delete(controller);
      verifiedExportInFlight.current = false;
      if (mounted.current) { setExportingVerified(false); setVerifiedExportProgress(''); }
    }
  };
  const verifiedExportHandler = useRef(exportVerifiedMeetings);
  verifiedExportHandler.current = exportVerifiedMeetings;
  const startVerifiedExport = useCallback(() => { void verifiedExportHandler.current(); }, []);

  const salesPersonNamesByCode = useMemo(() => {
    const values = new Map<string, string>(SALES_PERSONS.map((employee) => [employee.code.toUpperCase(), employee.name]));
    meetings.forEach((meeting) => {
      const code = meeting.employeeCode?.trim().toUpperCase();
      const name = meeting.assignedEmployeeFullName?.trim() || meeting.assignedEmployeeName?.trim() || meeting.employeeName?.trim();
      if (code && name && !values.has(code)) values.set(code, name);
    });
    assignedLeads.forEach((lead) => {
      const code = lead.assignedEmployeeCode?.trim().toUpperCase();
      const name = lead.assignedEmployeeName?.trim();
      if (code && name && !values.has(code)) values.set(code, name);
    });
    verifiedEmployeeTargets.forEach(target => values.set(target.employeeCode.trim().toUpperCase(), target.fullName.trim()));
    return values;
  }, [assignedLeads, meetings, verifiedEmployeeTargets]);

  const exportAssignedLeads = async () => {
    if (assignedExportInFlight.current) return;
    if (Platform.OS !== 'web') { Alert.alert('Excel export', 'Excel export is currently available on the web version.'); return; }
    assignedExportInFlight.current = true;
    const controller = new AbortController(); backgroundControllers.current.add(controller);
    setExportingAssignedLeads(true);
    setAssignedExportError(null);
    setAssignedExportProgress('Preparing export...');
    try {
      const exported = await loadAssignedLeadHistoryExport(visibleAssignedLeads, {
        getHistory: (id, signal) => meetingApi.getHistory(id, signal),
        getMeeting: (code, signal) => meetingApi.getMeeting(code, signal),
        scope: () => SecureStorageService.getSessionScope(),
      }, controller.signal,
        (done, total) => setAssignedExportProgress(`Loading meeting history ${done}/${total}`));
      const from = exportDatePart(assignedDateRange.from);
      const to = exportDatePart(assignedDateRange.to);
      const dateRangeName = from && to ? `${from}-to-${to}` : from ? `from-${from}` : to ? `to-${to}` : 'all-dates';
      if (controller.signal.aborted || !mounted.current) return;
      downloadCsv(exported.headers, exported.rows, `assigned-leads-${exportNamePart(assignedSalesPersonFilter)}-${dateRangeName}`);
    } catch (e) { if (mounted.current && !controller.signal.aborted) setAssignedExportError(e instanceof Error ? e.message : 'Assigned lead export failed.'); }
    finally { backgroundControllers.current.delete(controller); assignedExportInFlight.current = false; if (mounted.current) { setExportingAssignedLeads(false); setAssignedExportProgress(''); } }
  };

  const refreshPendingMeetings = useCallback((initial = false): Promise<MeetingResponse[] | null> => {
    if (pendingRun.current) return pendingRun.current;
    if (submittingRef.current) return Promise.resolve(null);
    const controller = new AbortController(); pendingController.current = controller;
    pendingRefreshInFlight.current = true;
    const current = () => mounted.current && pendingController.current === controller && !controller.signal.aborted;
    const previous = pendingSources.current;
    const hadRows = hasLoaded.current || Boolean(previous.leads?.length || previous.clients?.length || previous.partialClients.length);
    if (initial) { setPendingLoading(!hadRows); setPendingLoadingProgress(0); setPendingLoadError(null); }
    const rows = () => [...(pendingSources.current.leads ?? []), ...(pendingSources.current.clients ?? pendingSources.current.partialClients)];
    const publish = () => {
      if (!current()) return;
      const records = rows();
      if (records.length) { setPending(records); setPendingLoading(false); setPendingLoadError(null); }
    };
    const request = (async () => {
      try {
        const leadRequest = Promise.resolve().then(() => meetingService.getVerificationMeetings('PENDING', controller.signal)).then(records => {
          const normalized = records.map(normalizeLeadMeetingFields);
          if (current()) { pendingSources.current.leads = normalized; publish(); }
          return normalized;
        });
        const clientRequest = Promise.resolve().then(() => loadPendingClientMeetings(progress => {
          if (current()) setPendingLoadingProgress(Math.min(90, Math.floor(progress * 90)));
        }, controller.signal, records => {
          if (!current() || pendingSources.current.clients !== null) return;
          pendingSources.current.partialClients = mergeVerifiedMeetings(pendingSources.current.partialClients, records);
          publish();
        })).then(records => {
          if (current()) { pendingSources.current.clients = records; pendingSources.current.partialClients = []; publish(); }
          return records;
        });
        // A slower/failed source must not hide rows already ready from the other source.
        const results = await Promise.allSettled([leadRequest, clientRequest]);
        if (!current()) return null;
        const failure = results.find((result): result is PromiseRejectedResult => result.status === 'rejected');
        if (failure) {
          const message = failure.reason instanceof Error ? failure.reason.message : 'Pending meetings could not be loaded.';
          if (!rows().length && !hasLoaded.current) setPendingLoadError(message); else setRefreshError('today', message);
          setPendingLoading(false); return null;
        }
        const records = rows(); setPending(records); hasLoaded.current = true;
        setError(null); setPendingLoadError(null); setRefreshError('today', null);
        setPendingLoadingProgress(100); setPendingLoading(false); return records;
      } catch (cause) {
        if (current()) {
          const message = cause instanceof Error ? cause.message : 'Pending meetings could not be loaded.';
          if (!rows().length && !hasLoaded.current) setPendingLoadError(message); else setRefreshError('today', message);
          setPendingLoading(false);
        }
        controller.abort(); return null;
      } finally {
        if (pendingController.current === controller) {
          pendingRefreshInFlight.current = false; pendingRun.current = null;
          nextRefreshAt.current = Date.now() + 60_000;
        }
      }
    })();
    pendingRun.current = request; return request;
  }, []);
  const refreshVerifiedMeetings = useCallback((initial = false, forceRefresh = false): Promise<MeetingResponse[] | null> => {
    const view = verifiedView.current;
    const key = JSON.stringify(view);
    if (verifiedRun.current && verifiedRequestKey.current === key && verifiedController.current && !verifiedController.current.signal.aborted) {
      if (forceRefresh) verifiedRefreshQueued.current = true;
      return verifiedRun.current;
    }
    if (submittingRef.current) return Promise.resolve(null);
    verifiedRefreshQueued.current = false;
    if (forceRefresh) invalidateVerifiedSnapshot();
    verifiedController.current?.abort();
    const controller = new AbortController();
    verifiedController.current = controller; verifiedRequestKey.current = key;
    verifiedRefreshInFlight.current = true;
    const current = () => mounted.current && verifiedController.current === controller && !controller.signal.aborted;
    const hadRows = hasVerifiedData.current || verifiedMeetingsRef.current.length > 0;
    setVerifiedSearching(true);
    if (initial) { setVerifiedLoading(!hadRows); setVerifiedLoadingProgress(0); setVerifiedLoadError(null); }
    let hasPublished = false;
    const publish = (result: { records: MeetingResponse[]; total: number }) => {
      if (!initial || !current()) return;
      commitVerifiedMeetings(result.records); setVerifiedTotal(result.total);
      hasPublished = result.records.length > 0;
      setVerifiedLoading(false); setVerifiedLoadError(null);
    };
    const request = (async () => {
      try {
        const result = await verifiedPager.getPage(view.page, controller.signal, publish,
          { search: view.search, clientFilters: view.filters });
        if (!current()) return null;
        const lastPage = Math.max(0, result.totalPages - 1);
        if (view.page > lastPage) { setMobileMeetingPage(lastPage); return null; }
        commitVerifiedMeetings(result.records); setVerifiedTotal(result.total); hasVerifiedData.current = true;
        setVerifiedLoadError(null); setRefreshError('responses', null);
        setVerifiedLoadingProgress(100); setVerifiedLoading(false);
        return result.records;
      } catch (cause) {
        if (current()) {
          const message = cause instanceof Error ? cause.message : 'Verified meetings could not be loaded.';
          if (initial && !hasPublished && !hadRows) setVerifiedLoadError(message); else setRefreshError('responses', message);
          setVerifiedLoading(false);
        }
        controller.abort(); return null;
      } finally {
        if (verifiedController.current === controller) {
          const refreshAgain = verifiedRefreshQueued.current;
          verifiedRefreshQueued.current = false;
          verifiedRefreshInFlight.current = false; verifiedRun.current = null;
          setVerifiedSearching(false);
          nextVerifiedRefreshAt.current = Date.now() + 5 * 60_000;
          if (refreshAgain) {
            setTimeout(() => {
              if (mounted.current && activeTabRef.current === 'responses' && verifiedRequestKey.current === key) {
                void refreshVerifiedMeetings(true, true);
              }
            }, 0);
          }
        }
      }
    })();
    verifiedRun.current = request; return request;
  }, [invalidateVerifiedSnapshot]);
  const refreshTaskMeetings = useCallback(async (fromLoad = false) => {
    if (!hasTaskData.current || (loadInFlight.current && !fromLoad) || taskRefreshInFlight.current || tabLoadInFlight.current.has('tasks') || submittingRef.current) return;
    taskRefreshInFlight.current = true;
    const controller = new AbortController(); backgroundControllers.current.add(controller);
    try { const records = await meetingService.getAllMeetingRecords(controller.signal); if (mounted.current && !controller.signal.aborted) { setMeetings(records); setRefreshError('tasks', null); } }
    catch (e) { if (mounted.current && !controller.signal.aborted) setRefreshError('tasks', e instanceof Error ? e.message : 'Sales person tasks could not be refreshed.'); }
    finally { backgroundControllers.current.delete(controller); taskRefreshInFlight.current = false; nextTaskRefreshAt.current = Date.now() + 60 * 60_000; }
  }, []);
  const refreshAssignedLeads = useCallback(async (fromLoad = false) => {
    if (!hasAssignedLeadsData.current || (loadInFlight.current && !fromLoad) || assignedLeadsRefreshInFlight.current || tabLoadInFlight.current.has('assignedLeads') || submittingRef.current) return;
    assignedLeadsRefreshInFlight.current = true;
    const controller = new AbortController(); backgroundControllers.current.add(controller);
    try { const records = await loadCoordinatorAssignedLeads(undefined, controller.signal); if (mounted.current && !controller.signal.aborted) { setAssignedLeads(records); setRefreshError('assignedLeads', null); } }
    catch (e) { if (mounted.current && !controller.signal.aborted) setRefreshError('assignedLeads', e instanceof Error ? e.message : 'Assigned leads could not be refreshed.'); }
    finally { backgroundControllers.current.delete(controller); assignedLeadsRefreshInFlight.current = false; nextAssignedLeadsRefreshAt.current = Date.now() + 30 * 60_000; }
  }, []);

  const load = useCallback(async (manual = false) => {
    if (loadInFlight.current || submittingRef.current) return;
    loadInFlight.current = true;
    setRefreshing(true);
    try {
      if (manual && activeTabRef.current === 'responses' && verifiedRun.current) {
        clientMeetingApi.clearCoordinatorCache();
        await refreshVerifiedMeetings(!hasVerifiedData.current, true);
        return;
      }
      if (manual) { clientMeetingApi.clearCoordinatorCache(); invalidateVerifiedSnapshot(); }
      const target = activeTabRef.current;
      if (target === 'responses') await refreshVerifiedMeetings(!hasVerifiedData.current);
      else if (target === 'tasks') await refreshTaskMeetings(true);
      else if (target === 'assignedLeads') await refreshAssignedLeads(true);
      else await refreshPendingMeetings(!hasLoaded.current);
    } finally {
      loadInFlight.current = false;
      if (mounted.current) { setLoading(false); setRefreshing(false); }
    }
  }, [invalidateVerifiedSnapshot, refreshPendingMeetings, refreshVerifiedMeetings, refreshTaskMeetings, refreshAssignedLeads]);
  useEffect(() => {
    mounted.current = true;
    void load();
    const todayTimer = setInterval(() => { if (Date.now() >= nextRefreshAt.current) void refreshPendingMeetings(!hasLoaded.current); }, 1000);
    const verifiedTimer = setInterval(() => { if (activeTabRef.current === 'responses' && Date.now() >= nextVerifiedRefreshAt.current) void refreshVerifiedMeetings(!hasVerifiedData.current, true); }, 1000);
    const taskTimer = setInterval(() => void refreshTaskMeetings(), 60 * 60_000);
    const assignedTimer = setInterval(() => void refreshAssignedLeads(), 30 * 60_000);
    return () => {
      mounted.current = false;
      verifiedPager.clear();
      clearInterval(todayTimer); clearInterval(verifiedTimer); clearInterval(taskTimer); clearInterval(assignedTimer);
      pendingController.current?.abort(); verifiedController.current?.abort(); selectionController.current?.abort();
      pendingController.current = null; verifiedController.current = null; selectionController.current = null;
      pendingRun.current = null; verifiedRun.current = null; verifiedRefreshQueued.current = false;
      backgroundControllers.current.forEach(controller => controller.abort()); backgroundControllers.current.clear();
      dataGeneration.current += 1;
    };
  }, [load, refreshAssignedLeads, refreshPendingMeetings, refreshTaskMeetings, refreshVerifiedMeetings]);
  useEffect(() => subscribeClientMeetingChanges(() => {
    if (activeTabRef.current === 'responses' && !submittingRef.current) void refreshVerifiedMeetings(true, true);
    else { hasVerifiedData.current = false; invalidateVerifiedSnapshot(); }
  }), [invalidateVerifiedSnapshot, refreshVerifiedMeetings]);
  useEffect(() => SecureStorageService.subscribeSessionChanges(() => {
    pendingController.current?.abort();
    verifiedController.current?.abort();
    selectionController.current?.abort();
    backgroundControllers.current.forEach(controller => controller.abort()); backgroundControllers.current.clear();
    verifiedController.current = null; verifiedRun.current = null; verifiedRequestKey.current = '';
    verifiedRefreshQueued.current = false;
    verifiedRefreshInFlight.current = false;
    hasVerifiedData.current = false; verifiedMeetingsRef.current = [];
    setVerified([]); setVerifiedTotal(0); setVerifiedLoading(true); setVerifiedSearching(false);
    invalidateVerifiedSnapshot();
    if (activeTabRef.current === 'responses') void refreshVerifiedMeetings(true);
  }), [invalidateVerifiedSnapshot, refreshVerifiedMeetings]);
  useEffect(() => {
    if (tab === 'today' && !hasLoaded.current) void refreshPendingMeetings(true);
    if (tab === 'responses' && (!hasVerifiedData.current || Date.now() >= nextVerifiedRefreshAt.current)) {
      void refreshVerifiedMeetings(!hasVerifiedData.current, hasVerifiedData.current);
    }
    return () => {
      if (tab === 'responses' && verifiedRun.current) {
        verifiedController.current?.abort(); verifiedController.current = null;
        verifiedRun.current = null; verifiedRefreshInFlight.current = false;
      }
    };
  }, [tab, refreshPendingMeetings, refreshVerifiedMeetings]);
  useEffect(() => {
    const generation = dataGeneration.current;
    const startTabLoad = (target: DeferredLoadingTab) => {
      const alreadyLoaded = target === 'tasks' ? hasTaskData.current : hasAssignedLeadsData.current;
      if (alreadyLoaded || tabLoadInFlight.current.has(target)) return;
      tabLoadInFlight.current.add(target);
      const controller = new AbortController(); backgroundControllers.current.add(controller);
      const operationProgress = target === 'tasks' ? [0, 0] : [0];
      let progressActive = true;
      let succeeded = false;
      setTabLoading((current) => ({ ...current, [target]: true }));
      setTabLoadingProgress((current) => ({ ...current, [target]: 0 }));
      setTabLoadingError((current) => ({ ...current, [target]: null }));
      const updateProgress = (index: number, progress: number) => {
        if (!progressActive || generation !== dataGeneration.current) return;
        operationProgress[index] = Math.max(operationProgress[index], Math.min(1, Math.max(0, progress)));
        const completedFraction = operationProgress.reduce((total, value) => total + value, 0) / operationProgress.length;
        setTabLoadingProgress((current) => ({ ...current, [target]: Math.floor(completedFraction * 100) }));
      };
      void (async () => {
        try {
          if (target === 'tasks') {
            const [taskMeetings, leads] = await Promise.all([
              meetingService.getAllMeetingRecords(controller.signal).then((result) => { updateProgress(0, 1); return result; }),
              hasAssignedLeadsData.current
                ? Promise.resolve(assignedLeads).then((result) => { updateProgress(1, 1); return result; })
                : loadCoordinatorAssignedLeads((progress) => updateProgress(1, progress), controller.signal, 500),
            ]);
            if (generation !== dataGeneration.current) return;
            setMeetings(taskMeetings);
            if (!hasAssignedLeadsData.current) {
              setAssignedLeads(leads);
              hasAssignedLeadsData.current = true;
            }
            hasTaskData.current = true;
          } else {
            const leads = await loadCoordinatorAssignedLeads((progress) => updateProgress(0, progress), controller.signal);
            if (generation !== dataGeneration.current) return;
            setAssignedLeads(leads);
            hasAssignedLeadsData.current = true;
          }
          succeeded = true;
        } catch (e) {
          if (generation === dataGeneration.current) {
            setTabLoadingError((current) => ({
              ...current,
              [target]: e instanceof Error ? e.message : target === 'tasks' ? 'Sales person tasks could not be loaded.' : 'Assigned leads could not be loaded.',
            }));
          }
        } finally {
          progressActive = false; backgroundControllers.current.delete(controller);
          tabLoadInFlight.current.delete(target);
          // Deferred data is already committed (or an error is set); no animation gate.
          if (generation === dataGeneration.current) {
            setTabLoading((current) => ({ ...current, [target]: false }));
          }
        }
      })();
    };
    if (tab === 'tasks') startTabLoad('tasks');
    if (tab === 'assignedLeads') startTabLoad('assignedLeads');
  }, [assignedLeads, tab]);

  useEffect(() => {
    if (tab === 'responses') void refreshVerifiedMeetings(true);
  }, [tab, mobileMeetingPage, debouncedResponseSearch, responseColumnFilters, refreshVerifiedMeetings]);

  const taskStatus = (m: MeetingResponse) => coordinatorTaskStatus(m, localToday());
  const taskRecords = useMemo(() => tab === 'tasks' ? buildCoordinatorTasks(assignedLeads, meetings, pending, verified) : [],
    [assignedLeads, meetings, pending, tab, verified]);
  const filteredTasks = useMemo(() => {
    if (tab !== 'tasks') return [];
    const query = taskSearch.trim().toLowerCase();
    const matchingTasks = taskRecords.filter((m) => {
      const searchMatch = !query || String(m.clientName ?? '').toLowerCase().includes(query) || String(m.mobileNumber ?? '').toLowerCase().includes(query);
      return searchMatch && (statusFilter === 'ALL' || taskStatus(m) === statusFilter);
    });
    return filterMeetingRecords(matchingTasks, taskColumnFilters, salesPersonNamesByCode);
  }, [salesPersonNamesByCode, statusFilter, tab, taskColumnFilters, taskRecords, taskSearch]);
  const pagedTasks = useMemo(() => filteredTasks.slice(taskPage * pageSize, (taskPage + 1) * pageSize), [filteredTasks, taskPage, pageSize]);
  const visibleTodayMeetings = useMemo(() => filterMeetingRecords(pending, todayColumnFilters, salesPersonNamesByCode)
    .filter((meeting) => matchesSearch(meeting.clientName, todaySearch)),
  [pending, salesPersonNamesByCode, todayColumnFilters, todaySearch]);
  const visibleVerifiedMeetings = verified; // The pager commits complete query results; keep prior rows visible while the next query resolves.
  const visibleAssignedLeads = useMemo(() => assignedLeads.filter((lead) => (
    (matchesSearch(lead.clientName, assignedSearch) || matchesSearch(lead.mobileNumber, assignedSearch))
    && matchesCoordinatorAssignment(coordinatorFilter, lead)
    && (!assignedSalesPersonFilter || lead.assignedEmployeeName === assignedSalesPersonFilter)
    && matchesAssignedDate(lead.assignedAt, assignedDateRange)
  )), [assignedDateRange, assignedLeads, assignedSalesPersonFilter, assignedSearch, coordinatorFilter]);
  const pagedAssignedLeads = useMemo(() => visibleAssignedLeads.slice(assignedLeadsPage * pageSize, (assignedLeadsPage + 1) * pageSize), [assignedLeadsPage, visibleAssignedLeads, pageSize]);
  useEffect(() => { setTaskPage(0); }, [taskSearch, statusFilter, taskColumnFilters]);
  useEffect(() => { setAssignedLeadsPage(0); }, [assignedSearch, coordinatorFilter, assignedSalesPersonFilter, assignedDateRange]);
  useEffect(() => { setTaskPage((page) => Math.min(page, Math.max(0, Math.ceil(filteredTasks.length / pageSize) - 1))); }, [filteredTasks.length, pageSize]);
  useEffect(() => { setAssignedLeadsPage((page) => Math.min(page, Math.max(0, Math.ceil(visibleAssignedLeads.length / pageSize) - 1))); }, [visibleAssignedLeads.length, pageSize]);

  const assignLead = async () => {
    const values = Object.values(assignForm).map((value) => value.trim());
    if (values.some((value) => !value)) { setAssignMessage({ type: 'error', text: 'Please complete all fields, including the employee code.' }); return; }
    if (!/^\d{10}$/.test(assignForm.mobileNumber.trim())) { setAssignMessage({ type: 'error', text: 'Mobile number must contain exactly 10 digits.' }); return; }
    setAssigning(true); setAssignMessage(null);
    try {
      const { assignedAt, bestTimeForMeeting, ...leadValues } = assignForm;
      const lead = await leadService.assignLead({ ...leadValues, clientName: assignForm.clientName.trim(), mobileNumber: assignForm.mobileNumber.trim(), location: assignForm.location.trim(), clinicAddress: assignForm.clinicAddress.trim(), speciality: assignForm.speciality.trim(), bestTimeToMeet: bestTimeForMeeting as AssignLeadRequest['bestTimeToMeet'], salesPersonEmployeeCode: assignForm.salesPersonEmployeeCode.trim().toUpperCase(), assignmentDate: assignedAt });
      setAssignForm(emptyAssignForm());
      setAssignMessage({ type: 'success', text: `${lead.clientName ?? 'Lead'} assigned successfully${lead.assignedEmployeeName ? ` to ${lead.assignedEmployeeName}` : ''}.` });
    } catch (e) {
      let text = e instanceof Error ? e.message : 'Lead assignment failed.';
      if (isAlreadyAssignedError(e)) {
        try {
          const salesPersonName = await assignedSalesPersonForMobile(assignForm.mobileNumber);
          text = salesPersonName ? `This lead is assigned to ${salesPersonName}.` : 'This mobile number already belongs to an existing lead.';
        } catch {
          // The original backend message remains visible if the optional name lookup is unavailable.
        }
      }
      setAssignMessage({ type: 'error', text });
    }
    finally { setAssigning(false); }
  };
  const getPriorClientVerification = priorClientVerification;
  const closeVerification = () => {
    selectionController.current?.abort(); selectionController.current = null;
    setSelected(null); setOpeningMeeting(false); setOpeningError(null); setAutofillWarning(null);
  };
  const openVerify = useCallback(async (meeting: MeetingResponse) => {
    selectionController.current?.abort();
    const controller = new AbortController();
    selectionController.current = controller;
    const current = () => mounted.current && selectionController.current === controller && !controller.signal.aborted;
    setSelected(meeting); setOpeningMeeting(true); setOpeningError(null); setAutofillWarning(null); setSubmitError(null);
    try {
      const hydrated = activeTabRef.current === 'responses' && !meeting.isClientMeeting
        ? await loadVerifiedLeadDetails(meeting, async (code, signal) => (await meetingApi.getMeeting(code, signal)).data, controller.signal)
        : await hydrateCoordinatorClientMeeting(meeting, controller.signal, undefined, activeTabRef.current === 'responses' ? 'verified-popup' : 'popup');
      if (!current()) return;
      if (activeTabRef.current === 'responses') { setSelected(hydrated); return; }
      if (hydrated.isClientMeeting) {
        const existing = getPriorClientVerification(hydrated, verifiedMeetingsRef.current);
        const initialForm = emptyClientVerificationForm(hydrated);
        if (existing?.blueantAppUsed) {
          initialForm.blueantAppUsed = existing.blueantAppUsed;
          initialForm.blueantAppLocked = true;
        }
        const draft = await clientMeetingApi.getVerificationDraft(hydrated.meetingCode!, controller.signal);
        if (!current()) return;
        const activeDraft = draft.hasDraft && draft.draftState === 'ACTIVE' ? draft.draftData : undefined;
        setClientForm(activeDraft ? restoreClientDraft(initialForm, activeDraft) : initialForm); setSelected(hydrated);
        void loadClientVerificationAutofill(hydrated, controller.signal).then(records => {
          if (!current()) return;
          const prior = getPriorClientVerification(hydrated, records);
          if (prior?.blueantAppUsed) {
            setClientForm(currentForm => currentForm.blueantAppUsed
              ? currentForm
              : { ...currentForm, blueantAppUsed: prior.blueantAppUsed!, blueantAppLocked: true });
          }
        }).catch(cause => {
          if (current() && !(cause instanceof Error && cause.name === 'AbortError')) {
            setAutofillWarning('Previous meeting answers could not be loaded. You can still complete verification.');
          }
        });
      } else {
        const records = verifiedMeetingsRef.current;
        const draft = await meetingApi.getVerificationDraft(hydrated.meetingCode!, controller.signal);
        if (!current()) return;
        const activeDraft = draft.hasDraft && draft.draftState === 'ACTIVE' ? draft.draftData : undefined;
        const initialForm = createMeetingVerificationForm(hydrated, records);
        setForm(activeDraft ? restoreLeadDraft(initialForm, activeDraft) : initialForm); setSelected(hydrated);
        void loadLeadVerificationAutofill(hydrated, controller.signal).then(previousRecords => {
          if (!current() || !previousRecords.length) return;
          const autofilled = createMeetingVerificationForm(hydrated, mergeVerifiedMeetings(records, previousRecords));
          setForm(currentForm => mergeMissingMeetingVerificationForm(currentForm, autofilled));
        }).catch(cause => {
          if (current() && !(cause instanceof Error && cause.name === 'AbortError')) {
            setAutofillWarning('Previous meeting answers could not be loaded. You can still complete verification.');
          }
        });
        return;
      }
    } catch (cause) {
      if (current()) setOpeningError(cause instanceof Error ? cause.message : 'Meeting details and autofill could not be loaded.');
    } finally { if (current()) setOpeningMeeting(false); }
  }, [getPriorClientVerification]);
  const abortMeetingLoads = () => {
    pendingController.current?.abort(); verifiedController.current?.abort();
    invalidateVerifiedSnapshot(); hasVerifiedData.current = false;
    pendingController.current = null; verifiedController.current = null;
    pendingRun.current = null; verifiedRun.current = null;
    pendingRefreshInFlight.current = false; verifiedRefreshInFlight.current = false;
    nextRefreshAt.current = Date.now() + 60_000;
    nextVerifiedRefreshAt.current = Date.now() + 5 * 60_000;
  };
  const removePendingMeeting = (code: string) => {
    const source = pendingSources.current;
    source.leads = source.leads?.filter(row => row.meetingCode !== code) ?? null;
    source.clients = source.clients?.filter(row => row.meetingCode !== code) ?? null;
    source.partialClients = source.partialClients.filter(row => row.meetingCode !== code);
    setPending(items => items.filter(row => row.meetingCode !== code));
  };
  const verifyClientMeeting = async (meeting: MeetingResponse & { meetingCode: string }) => {
    const isNotConducted = isNotConductedMeeting(meeting);
    const date = isNotConducted ? clientForm.meetingDate : clientForm.newMeetingDate;
    const business = !isNotConducted && clientForm.businessGenerated === 'YES';
    if (!date) { setSubmitError('Please choose the meeting date.'); return; }
    if (!isNotConducted && !clientForm.meetingTime) { setSubmitError('Please choose the meeting time.'); return; }
    if (!isNotConducted && !clientForm.blueantAppUsed) { setSubmitError('Please select whether the BlueAnt app was used.'); return; }
    if (!isNotConducted && clientForm.aloneWith === 'SOMEONE' && (!clientForm.personName.trim() || !clientForm.position)) { setSubmitError('Please enter the person name and select their designation.'); return; }
    if (!isNotConducted && !clientForm.businessGenerated) { setSubmitError('Please select whether business was generated.'); return; }
    if (business && !clientForm.businessItems.length) { setSubmitError('Select at least one business category.'); return; }
    const invalidBusinessItem = business && clientForm.businessItems.find((item) => {
      const requiresAmount = clientBusinessDefinition(item.businessType).requiresAmount;
      return requiresAmount && !isValidAmount(item.amount);
    });
    if (invalidBusinessItem) { setSubmitError(`Enter a valid amount (0 or more) for ${clientBusinessDefinition(invalidBusinessItem.businessType).label}.`); return; }
    abortMeetingLoads();
    submittingRef.current = true; setSubmitting(true); setSubmitError(null); dataGeneration.current += 1;
    try {
      const remarks = clientForm.remarks.trim() || undefined;
      const businessTypes = clientBusinessTypes(clientForm);
      const investmentAmount = clientForm.businessGenerated === 'YES' ? clientInvestmentTotal(clientForm) : undefined;
      const businessItems = clientForm.businessGenerated === 'YES' ? clientForm.businessItems.map((item) => ({
        businessType: item.businessType,
        displayName: clientBusinessDefinition(item.businessType).label,
        amount: clientBusinessDefinition(item.businessType).requiresAmount && item.amount.trim() ? Number(item.amount) : null,
      })) : undefined;
      const verifiedClientMeeting = await clientMeetingApi.verify(meeting.meetingCode, isNotConducted ? { meetingDate: clientForm.meetingDate, remarks } : {
        newMeetingDate: clientForm.newMeetingDate,
        meetingTime: clientForm.meetingTime, blueantAppUsed: clientForm.blueantAppUsed.trim() || undefined,
        aloneWith: clientForm.aloneWith,
        ...(clientForm.aloneWith === 'SOMEONE' ? { personName: clientForm.personName.trim(), position: clientForm.position.replace(/_/g, ' ') } : {}),
        businessGenerated: clientForm.businessGenerated || undefined, businessItems, remarks,
      });
      // The verification endpoint returns the PC answers but may omit the original client/profile
      // fields. Keep the values already loaded for the pending meeting so the verified list and
      // response modal remain useful after submission.
      const currentUser = await SecureStorageService.getUserData();
      const verifiedClientRecord: MeetingResponse = {
        ...clientMeetingAsCoordinatorRecord(verifiedClientMeeting),
        verifiedBy: verifiedClientMeeting.verifiedBy || currentUser?.employeeId || currentUser?.fullName,
        meetingVerificationDate: verifiedClientMeeting.verifiedAt || new Date().toISOString(),
        clientName: verifiedClientMeeting.clientName ?? meeting.clientName,
        mobileNumber: verifiedClientMeeting.mobileNumber ?? meeting.mobileNumber,
        panNumber: verifiedClientMeeting.panNumber?.trim() || meeting.panNumber,
        alternateMobileNumber: meeting.alternateMobileNumber,
        email: meeting.email,
        speciality: meeting.speciality,
        location: meeting.location,
        clinicAddress: meeting.clinicAddress,
        employeeCode: verifiedClientMeeting.assignedEmployeeCode ?? meeting.employeeCode,
        employeeName: verifiedClientMeeting.assignedEmployeeName ?? meeting.employeeName,
        employeeRole: meeting.employeeRole,
        meetingMode: (verifiedClientMeeting.meetingMode ?? meeting.meetingMode) as MeetingResponse['meetingMode'],
        nextMeetingDate: verifiedClientMeeting.nextPlanDate ?? meeting.nextMeetingDate,
        meetingDate: clientForm.newMeetingDate,
        meetingTime: clientMeetingTime(clientForm.meetingTime),
        meetingTiming: isNotConducted ? '' : clientForm.meetingTime,
        verificationMeetingDate: isNotConducted ? clientForm.meetingDate : clientForm.newMeetingDate,
        aloneWith: clientForm.aloneWith,
        personName: clientForm.aloneWith === 'SOMEONE' ? clientForm.personName.trim() : undefined,
        position: clientForm.aloneWith === 'SOMEONE' ? clientForm.position.replace(/_/g, ' ') : undefined,
        blueantAppUsed: clientForm.blueantAppUsed,
        businessGenerated: clientForm.businessGenerated,
        businessTypes,
        businessItems,
        investmentType: undefined,
        investmentAmount,
        // Keep the RM/SC meeting note and the PC verification answer separate.
        // The verification API currently returns its response in `remarks`.
        remarks: meeting.remarks ?? meeting.meetingRemarks,
        meetingRemarks: meeting.meetingRemarks ?? meeting.remarks,
        verificationRemarks: [verifiedClientMeeting.verificationRemarks, verifiedClientMeeting.remarks, remarks].find(value => Boolean(value?.trim())),
        verificationStatus: 'VERIFIED',
      };
      removePendingMeeting(meeting.meetingCode);
      const locallyVerifiedClients = verifiedMeetingsRef.current.filter(item => item.isClientMeeting);
      await saveStoredVerifiedClientMeetings(mergeVerifiedMeetings(locallyVerifiedClients, [verifiedClientRecord]), currentUser?.employeeId).catch(() => undefined);
      commitVerifiedMeetings(mergeVerifiedMeetings(verifiedMeetingsRef.current, [verifiedClientRecord]));
      closeVerification();
    } catch (e) { setSubmitError(e instanceof Error ? e.message : 'Client meeting verification failed.'); }
    finally {
      submittingRef.current = false; setSubmitting(false);
      if (mounted.current && !hasLoaded.current) void refreshPendingMeetings(true);
      if (mounted.current && activeTabRef.current === 'responses' && !hasVerifiedData.current) void refreshVerifiedMeetings(true);
    }
  };
  const holdVerification = async () => {
    if (!selected?.meetingCode || submittingRef.current) return;
    submittingRef.current = true; setSubmitting(true); setSubmitError(null);
    try {
      if (selected.isClientMeeting) await clientMeetingApi.saveVerificationDraft(selected.meetingCode, clientDraftPayload(clientForm));
      else await meetingApi.saveVerificationDraft(selected.meetingCode, leadDraftPayload(form));
      closeVerification();
      Alert.alert('On Hold', 'Verification answers saved. Reopen this pending meeting to continue.');
    } catch (e) { setSubmitError(e instanceof Error ? e.message : 'Unable to save Hold. Please retry.'); }
    finally { submittingRef.current = false; setSubmitting(false); }
  };
  const rejectVerification = async (reason: string) => {
    if (!selected?.meetingCode || submittingRef.current) throw new Error('Meeting is unavailable or a submission is in progress.');
    if (!reason.trim()) throw new Error('Please enter a reason.');
    const meeting = selected;
    abortMeetingLoads();
    submittingRef.current = true; setSubmitting(true); setSubmitError(null);
    dataGeneration.current += 1;
    try {
      if (meeting.isClientMeeting) await clientMeetingApi.reject(meeting.meetingCode!, reason);
      else await meetingApi.reject(meeting.meetingCode!, reason);
      removePendingMeeting(meeting.meetingCode!);
      closeVerification();
    } finally {
      submittingRef.current = false; setSubmitting(false);
      if (mounted.current && !hasLoaded.current) void refreshPendingMeetings(true);
    }
  };
  const verify = async () => {
    if (!selected?.meetingCode || submittingRef.current) return;
    if (selected.isClientMeeting) { await verifyClientMeeting({ ...selected, meetingCode: selected.meetingCode }); return; }
    const notConducted = isNotConductedMeeting(selected);
    if (!form.meetingDate) { setSubmitError('Please choose the meeting date.'); return; }
    if (!form.meetingTiming) { setSubmitError('Please choose the meeting time.'); return; }
    if (!/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(form.meetingTiming)) { setSubmitError('Meeting Time must use HH:mm:ss format.'); return; }
    if (!notConducted && !form.meetingWith) { setSubmitError('Please choose who joined the meeting.'); return; }
    if (!notConducted && form.meetingWith === 'SOMEONE_ELSE' && (!form.personName.trim() || !form.position.trim())) { setSubmitError('Please enter the person name and position.'); return; }
    const visibleValues = Object.fromEntries(
      (notConducted ? NOT_CONDUCTED_FIELDS : FIELDS)
        .filter((field) => isVerificationFieldVisible(field.key, form.meetingWith))
        .map((field) => [field.key, form[field.key].trim()]).filter(([, fieldValue]) => Boolean(fieldValue)),
    ) as MeetingVerificationRequest;
    const payload: MeetingVerificationRequest = notConducted ? visibleValues : { ...visibleValues, aloneWith: form.meetingWith === 'SELF' ? 'SELF' : 'SOMEONE', meetingWith: form.meetingWith };
    abortMeetingLoads();
    submittingRef.current = true; setSubmitting(true); setSubmitError(null);
    dataGeneration.current += 1;
    try {
      await meetingService.verifyMeeting(selected.meetingCode, payload);
      removePendingMeeting(selected.meetingCode);
      closeVerification();
      hasVerifiedData.current = false;
      if (activeTabRef.current === 'responses') void refreshVerifiedMeetings();
    } catch (e) { setSubmitError(e instanceof Error ? e.message : 'Meeting verification failed.'); }
    finally {
      submittingRef.current = false; setSubmitting(false);
      if (mounted.current && !hasLoaded.current) void refreshPendingMeetings(true);
      if (mounted.current && activeTabRef.current === 'responses' && !hasVerifiedData.current) void refreshVerifiedMeetings(true);
    }
  };

  const openLeadHistory = async (lead: LeadResponse) => {
    const generation = ++historyGeneration.current;
    let succeeded = false;
    setHistoryLead(lead); setHistoryMeetings([]); setHistoryError(null); setHistoryLoadingProgress(0); setHistoryLoading(true);
    const leadIdentifier = lead.uniqueLeadId ?? (lead.leadId !== undefined ? String(lead.leadId) : '');
    const sameLead = (meeting: MeetingResponse) => (lead.leadId !== undefined && meeting.leadId === lead.leadId) || (Boolean(lead.leadCode) && meeting.leadCode === lead.leadCode);
    const localMeetings = meetings.filter(sameLead);
    const verifiedMeetings = verified.filter(sameLead);
    const coreRequestCount = Number(Boolean(lead.uniqueLeadId)) + Number(Boolean(leadIdentifier));
    let completedCoreRequests = 0;
    const reportHistoryProgress = (progress: number) => {
      if (generation === historyGeneration.current) {
        setHistoryLoadingProgress((current) => Math.max(current, Math.min(100, Math.floor(progress))));
      }
    };
    const completeCoreRequest = <T,>(result: T) => {
      completedCoreRequests += 1;
      reportHistoryProgress(coreRequestCount ? completedCoreRequests / coreRequestCount * 50 : 50);
      return result;
    };
    if (!coreRequestCount) reportHistoryProgress(50);
    try {
      const [detailResult, historyResult] = await Promise.all([
        lead.uniqueLeadId ? leadApi.getLeadDetails(lead.uniqueLeadId).then(completeCoreRequest) : Promise.resolve(null),
        leadIdentifier ? meetingApi.getHistory(leadIdentifier).then(completeCoreRequest) : Promise.resolve(null),
      ]);
      const byCode = new Map<string, MeetingResponse>();
      [...(historyResult?.data ?? []), ...localMeetings, ...verifiedMeetings].forEach((meeting) => { const key = meeting.meetingCode ?? String(meeting.id ?? ''); if (key) byCode.set(key, { ...byCode.get(key), ...meeting }); });
      const historyRecords = [...byCode.values()];
      const detailRequestCount = historyRecords.filter((meeting) => Boolean(meeting.meetingCode)).length;
      let completedDetailRequests = 0;
      const detailedMeetings = await Promise.all(historyRecords.map((meeting) => meeting.meetingCode
        ? meetingApi.getMeeting(meeting.meetingCode).then((result) => {
          completedDetailRequests += 1;
          reportHistoryProgress(50 + (detailRequestCount ? completedDetailRequests / detailRequestCount * 50 : 50));
          return result.data ?? meeting;
        })
        : Promise.resolve(meeting)));
      if (!detailRequestCount) reportHistoryProgress(100);
      if (generation !== historyGeneration.current) return;
      setHistoryLoadingProgress(100);
      setHistoryLead(detailResult?.data ? { ...lead, ...detailResult.data } : lead);
      setHistoryMeetings(detailedMeetings.sort((a, b) => String(b.meetingDate ?? b.createdAt ?? '').localeCompare(String(a.meetingDate ?? a.createdAt ?? ''))));
      succeeded = true;
    } catch (e) {
      if (generation !== historyGeneration.current) return;
      setHistoryError(e instanceof Error ? e.message : 'Lead history could not be loaded.');
      setHistoryMeetings(localMeetings);
    } finally {
      if (generation === historyGeneration.current && !succeeded) setHistoryLoading(false);
    }
  };

  const syncBlock = <View style={[styles.syncControls, compact && styles.syncControlsCompact, (tab !== 'assignedLeads' || isDark) && styles.pcSyncControls, tab === 'assignedLeads' && styles.assignedSyncControls, compact && (tab === 'today' || tab === 'responses') && styles.mobileInlineSync, compact && tab === 'today' && styles.mobileReferenceSync, compact && tab === 'today' && isDark && styles.pcDarkInput]}><Pressable preserveLayout disabled={refreshing || submitting} onPress={() => void load(true)} style={({ pressed }) => [styles.syncButton, (tab !== 'assignedLeads' || isDark) && styles.pcSyncButton, compact && tab === 'today' && styles.mobileReferenceSyncButton, tab === 'assignedLeads' && styles.assignedSyncButton, (refreshing || submitting) && styles.disabled, pressed && styles.pressed]}><Icon source="refresh" size={tab !== 'assignedLeads' ? 15 : 13} color={compact && tab === 'today' ? isDark ? '#FFFFFF' : '#203858' : tab !== 'assignedLeads' || isDark ? palette.white : '#3156C8'} /><Text style={[styles.refreshText, tab === 'assignedLeads' && styles.assignedSyncText, (tab !== 'assignedLeads' || isDark) && styles.pcSyncText, compact && tab === 'today' && styles.mobileReferenceSyncText, compact && tab === 'today' && isDark && styles.pcDarkText]}>Sync data</Text></Pressable><AutoRefreshBadge countOnly={compact} compact={compact || tab === 'assignedLeads'} glass={tab !== 'today' && (tab !== 'assignedLeads' || isDark)} tab={tab} refreshing={refreshing} submitting={submitting} nextRefreshAt={nextRefreshAt} nextVerifiedRefreshAt={nextVerifiedRefreshAt} nextTaskRefreshAt={nextTaskRefreshAt} nextAssignedLeadsRefreshAt={nextAssignedLeadsRefreshAt} /></View>;
  const subtitle = tab === 'today' ? `Showing ${visibleTodayMeetings.length} of ${pending.length} meetings`
    : tab === 'responses' ? `Showing ${visibleVerifiedMeetings.length} of ${verifiedTotal} verified meetings | 100 per page`
    : tab === 'tasks' ? `Showing ${filteredTasks.length} of ${taskRecords.length} active tasks`
    : tab === 'assignedLeads' ? `Showing ${visibleAssignedLeads.length} of ${assignedLeads.length} assigned leads`
    : 'Create a physical lead and assign it to a sales person';
  const mobileMeetings = tab === 'responses' ? visibleVerifiedMeetings : visibleTodayMeetings;
  const meetingPageSize = tab === 'responses' ? 100 : compact ? 10 : 25;
  const mobileMeetingPages = Math.max(1, Math.ceil((tab === 'responses' ? verifiedTotal : mobileMeetings.length) / meetingPageSize));
  const safeMobilePage = Math.min(mobileMeetingPage, mobileMeetingPages - 1);
  useEffect(() => { setMobileMeetingPage(0); }, [tab, debouncedResponseSearch, responseColumnFilters, todayColumnFilters, todaySearch]);
  const mobilePageItems = tab === 'responses' ? visibleVerifiedMeetings : mobileMeetings.slice(safeMobilePage * meetingPageSize, (safeMobilePage + 1) * meetingPageSize);
  const hasAssignedFilters = Boolean(assignedSearch || coordinatorFilter || assignedSalesPersonFilter || assignedDateRange.from || assignedDateRange.to);
  const clearAssignedFilters = () => { setAssignedSearch(''); setCoordinatorFilter(''); setAssignedSalesPersonFilter(''); setAssignedDateRange({ from: '', to: '' }); };
  const clearMeetingFilters = () => {
    if (tab === 'today') {
      setTodaySearch(''); setTodayColumnFilters({}); setMobileMeetingPage(0);
    } else if (tab === 'responses') {
      cancelVerifiedSearch(); applyVerifiedSearch(''); setResponseColumnFilters({});
      // Remount the local draft control so a pending debounce cannot restore the old search.
      setVerifiedSearchReset(value => value + 1);
    } else if (tab === 'tasks') {
      setTaskSearch(''); setStatusFilter('ALL'); setTaskColumnFilters({}); setTaskPage(0);
    }
  };
  const contentLoading = tab === 'assign' || tab === 'assignedLeads' ? false : tab === 'today' ? pendingLoading : tab === 'responses' ? verifiedLoading : loading;
  const contentLoadingProgress = tab === 'today' ? pendingLoadingProgress : tab === 'responses' ? verifiedLoadingProgress : loadingProgress;
  const contentError = tab === 'assign' || tab === 'assignedLeads' ? null : tab === 'today' ? pendingLoadError : tab === 'responses' ? verifiedLoadError : error;
  const verifiedListBusy = tab === 'responses' && !verifiedLoading && !contentError && verifiedSearching;

  return <View nativeID="blueant-pc-root" style={[styles.pcRoot, isDark && styles.pcRootDark]}>
    {showSidebar ? <View style={styles.pcSidebar}>
      <PcAmbientLight variant="sidebar" style={styles.pcSidebarGlow} />
      <View style={styles.pcSidebarBrand}>
        <Image nativeID="blueant-pc-sidebar-logo" source={brandAsset} style={styles.pcSidebarLogo} resizeMode="contain" />
      </View>
      <View style={styles.pcSidebarDivider} />
      <View style={styles.pcSidebarNav}>
        {TABS.map((item) => {
          const active = item.key === tab;
          return <Pressable
            preserveLayout
            key={item.key}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => setTab(item.key)}
            style={[styles.pcSidebarItem, active && styles.pcSidebarItemActive]}
          >
            <Icon source={item.icon} size={19} color={isDark || active ? '#FFFFFF' : '#B7C7E4'} />
            <Text style={[styles.pcSidebarItemText, isDark && styles.pcDarkText, active && styles.pcSidebarItemTextActive]}>{item.label}</Text>
          </Pressable>;
        })}
      </View>
    </View> : null}
    <View style={styles.pcMain}>
      <TopNavigation
        currentDate={workspaceDate}
        tabs={[]}
        activeTab="dashboard"
        onTabPress={() => undefined}
        user={user}
        onLogout={onLogout}
        hideNavigation
        salesPersonMenu={coordinatorMenu}
        onSalesPersonMenuSelect={(key) => {
          const selectedTab = TABS.find((item) => item.key === key);
          if (selectedTab) setTab(selectedTab.key);
        }}
        workspaceActionsOnly
      />
      <View style={[styles.pcMainBody, compact && styles.pcMainBodyCompact]}>
        {refreshError ? <Text style={styles.error}>{tab === 'responses' ? refreshError : 'Sync failed. Retrying automatically.'}</Text> : null}
        {compact && tab === 'today' ? <MobileMeetingHeader subtitle={subtitle} search={todaySearch} onSearch={setTodaySearch} sync={syncBlock} roleFilter={todayColumnFilters.employeeRole} onRoleFilter={value => setTodayColumnFilters(current => ({ ...current, employeeRole: value }))} filter={todayColumnFilters.meetingConducted} onFilter={value => setTodayColumnFilters(current => ({ ...current, meetingConducted: value }))} /> : <View style={[styles.contentHeading, styles.pcPageHeader, compact && styles.pcPageHeaderCompact]}>
          <PcAmbientLight variant="header" style={styles.pcPageHeaderGlow} />
          <View style={[styles.contentHeadingRow, styles.pcPageHeaderRow, compact && styles.contentHeadingRowCompact, compact && { gap: 8 }, compact && (tab === 'today' || tab === 'responses') && styles.mobileSearchSyncRow, tab === 'assignedLeads' && windowWidth >= 1400 && styles.pcAssignedHeaderRow]}>
            <View style={[styles.pcPageHeadingCopy, compact && (tab === 'today' || tab === 'responses') && styles.mobileFullWidthHeading]}>
              <Text style={[styles.contentTitle, compact && { fontSize: fontTokens.bodyLarge, lineHeight: 20 }]}>{TABS.find((item) => item.key === tab)?.label}</Text>
              <Text style={[styles.contentSubtitle, isDark && styles.pcDarkText, compact && { fontSize: fontTokens.small, lineHeight: 15 }]}>{subtitle}</Text>
            </View>
            {tab === 'today' ? <SearchField
              value={todaySearch}
              onChangeText={setTodaySearch}
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="Search client name"
              placeholderTextColor="#CBD9FF"
              inputStyle={[styles.headerSearch, styles.pcPageSearch, compact && styles.headerSearchCompact, compact && styles.mobileInlineSearch]}
            /> : null}
            {tab === 'responses' ? <VerifiedMeetingSearchControls key={verifiedSearchReset}
              value={debouncedResponseSearch}
              compact={compact}
              busy={exportingVerified}
              disabled={exportingVerified || verifiedSearching || verifiedRefreshInFlight.current || !hasVerifiedData.current || contentLoading || Boolean(contentError) || !visibleVerifiedMeetings.length}
              onSearch={applyVerifiedSearch}
              onTyping={cancelVerifiedSearch}
              onExport={startVerifiedExport}
            /> : null}
            {tab === 'tasks' && !tabLoading.tasks && !tabLoadingError.tasks ? <TaskToolbar search={taskSearch} onSearch={setTaskSearch} status={statusFilter} onStatus={setStatusFilter} /> : null}
            {tab === 'assignedLeads' ? <View style={[styles.assignedHeaderActions, compact && styles.assignedHeaderActionsCompact]}>
              <HeaderLeadFilters leads={assignedLeads} coordinatorFilter={coordinatorFilter} setCoordinatorFilter={setCoordinatorFilter} salesPersonFilter={assignedSalesPersonFilter} setSalesPersonFilter={setAssignedSalesPersonFilter} dateRange={assignedDateRange} setDateRange={setAssignedDateRange} search={assignedSearch} setSearch={setAssignedSearch} />
              {!compact ? <PasswordProtectedExportButton kind="assigned" compact={compact} disabled={exportingAssignedLeads} busy={exportingAssignedLeads} onExport={() => void exportAssignedLeads()} /> : null}
              {hasAssignedFilters ? <Pressable preserveLayout accessibilityLabel="Clear assigned lead filters" onPress={clearAssignedFilters} style={styles.assignedClearButton}><Text style={styles.assignedClearText}>Clear</Text></Pressable> : null}
            </View> : null}
            {syncBlock}
          </View>
        </View>}
        <View style={[styles.contentPanel, isDark && styles.contentPanelDark, compact && styles.mobileCardsPanel]}>
      {tab === 'responses' && verifiedExportError ? <Text accessibilityRole="alert" style={styles.error}>{verifiedExportError}</Text> : null}
      {tab === 'responses' && exportingVerified ? <Text accessibilityLiveRegion="polite" style={styles.stateText}>{verifiedExportProgress}</Text> : null}
      {tab === 'assignedLeads' && exportingAssignedLeads ? <Text accessibilityLiveRegion="polite" style={styles.stateText}>{assignedExportProgress}</Text> : null}
      {tab === 'assignedLeads' && assignedExportError ? <Text accessibilityRole="alert" style={styles.error}>{assignedExportError}</Text> : null}
      {(tab === 'today' || tab === 'responses') && verifiedEmployeeDirectoryError ? <Text accessibilityRole="alert" style={styles.error}>Full assigned employee names could not load: {verifiedEmployeeDirectoryError}</Text> : null}
      {!compact && !contentLoading && !contentError && tab === 'today' ? <MeetingTableHeader hideMeetingDate records={pending} employeeNamesByCode={salesPersonNamesByCode} filters={todayColumnFilters} onClear={clearMeetingFilters} onFiltersChange={setTodayColumnFilters} /> : null}
      <View nativeID={tab === 'assign' ? 'pc-assignment-viewport' : undefined} style={styles.verifiedResultsViewport}>
      {tab === 'tasks' ? <ScrollView style={styles.resultsScroll} contentContainerStyle={styles.resultsContent} showsVerticalScrollIndicator stickyHeaderIndices={[0]}>
        <View style={[styles.taskStickyHeader, isDark && styles.stickyHeaderDark]}>{!compact && !tabLoading.tasks && !tabLoadingError.tasks ? <MeetingTableHeader taskOnly records={taskRecords} employeeNamesByCode={salesPersonNamesByCode} filters={taskColumnFilters} onClear={clearMeetingFilters} onFiltersChange={setTaskColumnFilters} /> : null}</View>
        <View>
          {permissions?.length ? <Text style={styles.permission}>API access uses the permission codes returned in this authenticated session.</Text> : null}
          {tabLoading.tasks ? <State key={tab} loading simple progress={tabLoadingProgress.tasks ?? 0} message="Loading sales person tasks..." /> : tabLoadingError.tasks ? <State message={tabLoadingError.tasks} /> : null}
          {!tabLoading.tasks && !tabLoadingError.tasks ? <><Cards taskOnly items={pagedTasks} empty="No meeting tasks match these filters." />{!compact ? <Pagination page={taskPage} total={filteredTasks.length} onPageChange={setTaskPage} /> : null}</> : null}
        </View>
      </ScrollView> : <ScrollView style={styles.resultsScroll} contentContainerStyle={styles.resultsContent} showsVerticalScrollIndicator={tab === 'responses'} stickyHeaderIndices={tab === 'responses' ? [0] : undefined}>
        <View style={tab === 'responses' ? [styles.verifiedStickyHeader, isDark && styles.stickyHeaderDark] : undefined}>{!compact && !contentLoading && !contentError && tab === 'responses' ? <MeetingTableHeader verified records={verified} employeeNamesByCode={salesPersonNamesByCode} filters={responseColumnFilters} onClear={clearMeetingFilters} loadAssignedEmployeeNames={loadVerifiedAssignedEmployeeNames} onFiltersChange={value => { setMobileMeetingPage(0); setResponseColumnFilters(value); }} /> : null}</View>
        {permissions?.length ? <Text style={styles.permission}>API access uses the permission codes returned in this authenticated session.</Text> : null}
        {contentLoading ? <State key={tab} loading simple={tab === 'today' || tab === 'responses'} progress={contentLoadingProgress} percentageStep={tab === 'today' || tab === 'responses' ? 10 : 1} message="" onProgressComplete={tab === 'today' ? () => { setPendingLoading(false); setRefreshing(false); } : tab === 'responses' ? () => { setVerifiedLoading(false); setRefreshing(false); } : () => { setLoading(false); setRefreshing(false); }} /> : tab === 'assignedLeads' && tabLoading.assignedLeads ? <State key={tab} loading simple message="Loading assigned leads..." /> : contentError ? <State message={contentError} /> : tab === 'assignedLeads' && tabLoadingError.assignedLeads ? <State message={tabLoadingError.assignedLeads} /> : null}
        {!contentLoading && !contentError && tab === 'today' ? <Cards hideMeetingDate employeeNamesByCode={salesPersonNamesByCode} items={compact ? mobilePageItems : visibleTodayMeetings} empty={pendingRefreshInFlight.current && !hasLoaded.current ? 'Loading remaining pending meetings...' : 'No meetings are pending Process Coordinator verification.'} action="Verify Details" onOpen={openVerify} /> : null}
        {!contentLoading && !contentError && tab === 'responses' ? <View  accessibilityElementsHidden={verifiedListBusy} style={[verifiedListBusy ? styles.verifiedRowsLoading : undefined, { pointerEvents: verifiedListBusy ? 'none' : 'auto' }]}><Cards employeeNamesByCode={salesPersonNamesByCode} items={mobilePageItems} empty="No meetings have been verified by the Sales Coordinator yet." action="Details" onOpen={openVerify} verified /></View> : null}
        {!contentLoading && !contentError && tab === 'assign' ? <AssignLeadForm compact={compact} form={assignForm} setForm={setAssignForm} assigning={assigning} message={assignMessage} salesPersonNamesByCode={salesPersonNamesByCode} onSubmit={() => void assignLead()} /> : null}
        {!contentLoading && !tabLoading.assignedLeads && !tabLoadingError.assignedLeads && !contentError && tab === 'assignedLeads' ? <><AssignedLeadCards leads={pagedAssignedLeads} onOpen={openLeadHistory} />{!compact ? <Pagination page={assignedLeadsPage} total={visibleAssignedLeads.length} onPageChange={setAssignedLeadsPage} /> : null}</> : null}
      </ScrollView>}
      {verifiedListBusy ? <View style={[styles.verifiedListOverlay, isDark && styles.verifiedListOverlayDark, !compact && { top: 44 }]} accessibilityLiveRegion="polite"><View style={[styles.verifiedListLoader, isDark && styles.verifiedListLoaderDark]}><ActivityIndicator accessibilityLabel="Loading verified meetings" size="large" color={isDark ? '#FFFFFF' : '#3156C8'} /></View></View> : null}
      </View>
      {!compact && tab === 'responses' && !contentLoading && !contentError ? <Pagination pageSize={100} page={safeMobilePage} total={verifiedTotal} onPageChange={setMobileMeetingPage} /> : null}
      {compact && !loading && !error && tab !== 'assign' ? <Pagination compact pageSize={tab === 'responses' ? 100 : 10} page={tab === 'tasks' ? taskPage : tab === 'assignedLeads' ? assignedLeadsPage : safeMobilePage} total={tab === 'tasks' ? filteredTasks.length : tab === 'assignedLeads' ? visibleAssignedLeads.length : tab === 'responses' ? verifiedTotal : mobileMeetings.length} onPageChange={tab === 'tasks' ? setTaskPage : tab === 'assignedLeads' ? setAssignedLeadsPage : setMobileMeetingPage} /> : null}
    </View>
      </View>
    </View>
    <Modal transparent visible={Boolean(selected)} animationType="fade" onRequestClose={closeVerification}><View style={[styles.backdrop, compact && { padding: 10 }]}><Surface preserveLayout nativeID="blueant-pc-workflow-modal" style={[styles.modal, selected && tab !== 'responses' && popupStyles.modalFloating, selected?.isClientMeeting && tab !== 'responses' && { maxWidth: 1440, width: Math.max(0, windowWidth - (compact ? 20 : 60)), backgroundColor: '#F9FAFF' }, selected && tab !== 'responses' && !selected.isClientMeeting && [popupStyles.modal, { width: Math.min(1100, Math.max(0, windowWidth - 48)) }]]}>
      {selected && (openingMeeting || openingError) ? <><View style={styles.modalHeader}><Text style={styles.modalTitle}>{selected.clientName ?? selected.meetingCode}</Text><Pressable preserveLayout accessibilityLabel="Close meeting verification" onPress={closeVerification}><Icon source="close" size={22} color={palette.textBody} /></Pressable></View><State loading={openingMeeting} progress={openingMeeting ? 30 : 0} message={openingError ?? 'Loading meeting details...'} />{openingError ? <Pressable preserveLayout onPress={() => void openVerify(selected)} style={styles.submit}><Text style={styles.submitText}>Retry</Text></Pressable> : null}</> : selected?.isClientMeeting && tab !== 'responses' ? <ClientVerificationFields meeting={selected} form={clientForm} setForm={setClientForm} submitError={submitError} autofillWarning={autofillWarning} submitting={submitting} onSubmit={() => void verify()} onReject={rejectVerification} onHold={() => void holdVerification()} onClose={closeVerification} /> : selected && tab !== 'responses' && !selected.isClientMeeting ? (
        <LeadVerificationPopup meeting={selected} form={form} setForm={setForm} submitError={submitError} autofillWarning={autofillWarning} submitting={submitting} onSubmit={() => void verify()} onReject={rejectVerification} onHold={() => void holdVerification()} onClose={closeVerification} />
      ) : <>
      <PcPopupHeader title={selected?.clientName ?? selected?.meetingCode ?? 'Meeting details'} eyebrow="VERIFIED RESPONSE" icon="check-decagram-outline" onClose={closeVerification} closeLabel="Close verified meeting details" />
      <ScrollView nativeID="blueant-pc-response-body" contentContainerStyle={[styles.modalBody, { position: 'relative' }, compact && { padding: 10, gap: 9 }]}>
        <PcAmbientLight variant="sidebar" style={styles.responseBodyGlow} />
        {selected ? <Details meeting={selected} visitOnly={isNotConductedMeeting(selected)} hideMeetingDate={tab === 'today'} /> : null}
        {tab === 'responses' && selected ? selected.isClientMeeting ? <ClientVerificationDetails meeting={selected} /> : <VerificationDetails meeting={selected} />
          : selected?.isClientMeeting ? <ClientVerificationFields meeting={selected} form={clientForm} setForm={setClientForm} submitError={submitError} autofillWarning={autofillWarning} submitting={submitting} onSubmit={() => void verify()} />
          : null}
      </ScrollView>
      </>}
    </Surface></View></Modal>
    <Modal transparent visible={Boolean(historyLead)} animationType="fade" onRequestClose={() => setHistoryLead(null)}><View style={[styles.backdrop, compact && { padding: 10 }]}><Surface preserveLayout nativeID="blueant-pc-workflow-modal" style={styles.modal}>
      <PcPopupHeader title={historyLead?.clientName ?? 'Lead details'} eyebrow="LEAD HISTORY" icon="account-clock-outline" onClose={() => setHistoryLead(null)} closeLabel="Close assigned lead details" />
      <ScrollView nativeID="blueant-pc-lead-history-body" contentContainerStyle={[styles.modalBody, compact && { padding: 10, gap: 9 }]}>{historyLead ? <LeadHistoryContent lead={historyLead} meetings={historyMeetings} loading={historyLoading} progress={historyLoadingProgress} error={historyError} onProgressComplete={() => setHistoryLoading(false)} /> : null}</ScrollView>
    </Surface></View></Modal>
  </View>;
}
