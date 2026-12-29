import { RmTeamClientDetailScreen } from './src/screens/RmTeamClientDetailScreen';
import { RmTeamTotalListScreen } from './src/screens/RmTeamTotalListScreen';
import { platformShadow } from './src/theme/shadow';
import { Button as Pressable } from './src/components/ui/Button';
import { BusinessGeneratedListScreen } from './src/screens/dashboard/BusinessGeneratedListScreen';
import type { BusinessEntry, BusinessPeriod } from './src/screens/dashboard/businessGenerated';
import type { Tab as CoordinatorTab } from './src/screens/salesCoordinator/coordinatorTypes';
import { TABS as COORDINATOR_TABS } from './src/screens/salesCoordinator/coordinatorConstants';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Modal, Platform, SafeAreaView, StatusBar, StyleSheet, useWindowDimensions, View } from 'react-native';
import { MD3DarkTheme, MD3LightTheme, PaperProvider } from 'react-native-paper';
import { en, registerTranslation } from 'react-native-paper-dates';
import { AuthProvider } from './src/context/AuthProvider';
import { useAuth } from './src/context/AuthContext';
import { SplashScreen } from './src/screens/auth/SplashScreen';
import { LoginScreen } from './src/screens/auth/LoginScreen';
import { theme } from './src/theme/theme';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { SalesTeamLeaderDashboard } from './src/screens/SalesTeamLeaderDashboard';
import { SalesTeamProspectsScreen } from './src/screens/SalesTeamProspectsScreen';
import { SalesTeamMeetingsScreen } from './src/screens/SalesTeamMeetingsScreen';
import { SalesTeamMeetingCountScreen } from './src/screens/SalesTeamMeetingCountScreen';
import { SalesTeamJoinedLeadsScreen } from './src/screens/SalesTeamJoinedLeadsScreen';
import type { TeamMeetingPeriod } from './src/screens/salesTeam/meetingPeriods';
import { SalesCoordinatorScreen } from './src/screens/SalesCoordinatorScreen';
import { CrmOnboardingScreen, CRM_TABS, type CrmTab } from './src/screens/CrmOnboardingScreen';
import { AssignedLeadsScreen } from './src/screens/AssignedLeadsScreen';
import { LegalDocsScreen, type LegalPageKind } from './src/components/LegalPage';
import { LoginFormValues } from './src/utils/authValidation';
import { getRoleNavigationConfig } from './src/navigation/navigationConfig';
import { getRoleExperience, isSalesWorkspaceExperience } from './src/navigation/roleExperience';
import { LeadScreen } from './src/modules/leads/LeadScreen';
import { LeadDetailsScreen } from './src/modules/leads/details/LeadDetailsScreen';
import { AddFollowupScreen } from './src/modules/leads/followup/FollowupScreen';
import { followupItems as defaultFollowupItems, type FollowupItem } from './src/modules/leads/details/leadDetailsData';
import { TeamMappingScreen } from './src/modules/teamMapping/TeamMappingScreen';
import { UsersRolesScreen } from './src/modules/usersRoles/UsersRolesScreen';
import { ReportsScreen } from './src/modules/reports/ReportsScreen';
import type { NavigationRoute } from './src/navigation/navigationConfig';
import { AppShell as ErpShell } from './src/layout/AppShell';
import type { ModuleItem, ModuleKey, TopTabItem, TopTabKey } from './src/layout/navigationTypes';
import { ComingSoon } from './src/components/ComingSoon';
import { DashboardListScreen } from './src/modules/salesManager/dashboard/components/DashboardListScreen';
import { dashboardListsData, meetingStatusListCard, otherMeetingListCard } from './src/modules/salesManager/dashboard/mock/dashboardListsData';
import { OtherMeetingsListScreen } from './src/screens/dashboard/OtherMeetingsListScreen';
import { ClientContactCycleListScreen } from './src/screens/dashboard/ClientContactCycleListScreen';
import { ClientConductedMeetingListScreen } from './src/screens/dashboard/ClientConductedMeetingListScreen';
import { ClientMeetingStatusListScreen } from './src/screens/dashboard/ClientMeetingStatusListScreen';
import { meetingNumberListData } from './src/modules/salesManager/dashboard/mock/meetingNumberListData';
import type { DashboardListCard, DashboardListSelection } from './src/modules/salesManager/dashboard/types/dashboard';
import { SalesManagerTasksScreen } from './src/modules/salesManager/tasks/SalesManagerTasksScreen';
import { ClientWorkFollowScreen } from './src/screens/ClientWorkFollowScreen';
import { ClientMeetingScheduleForm } from './src/components/ClientMeetingScheduleForm';
import LeadWorkflowForm from './src/modules/salesManager/forms/LeadWorkflowForm';
import { getTaskLeadIdentifier, type SalesTask } from './src/modules/salesManager/tasks/types/tasks';
import { SalesManagerLeadDetailScreen } from './src/modules/salesManager/tasks/SalesManagerLeadDetailScreen';
import { leadService } from './src/services/LeadService';
import { leadSearchService } from './src/services/LeadSearchService';
import { meetingService } from './src/services/MeetingService';
import { clientCreatedService } from './src/services/ClientCreatedService';
import { clientHistoryService, hasPendingClientVerification, type ClientHistoryReadCycle } from './src/services/ClientHistoryService';
import { meetingApi } from './src/api/meeting';
import type { CreateLeadRequest } from './src/types/lead';
import type { MeetingFormSubmission } from './src/types/meeting';
import { PwaInstallPrompt } from './src/components/PwaInstallPrompt';
import { darkPalette, ThemeProvider, useAppTheme } from './src/theme/ThemeProvider';

import { toMeetingWorkflow } from './src/utils/meetingWorkflow';
import { getTopTabsForExperience, getModuleItemsForExperience } from './src/navigation/shellConfig';

registerTranslation('en', en);

type ScreenState =
  | 'rm-team-clients'
  | 'rm-team-prospects'
  | 'rm-team-not-met-8w'
  | 'rm-team-not-met-12w'
  | 'rm-team-met-last-week'
  | 'splash'
  | 'login'
  | 'dashboard'
  | 'reports'
  | 'business-list'
  | 'sales-team-prospects'
  | 'sales-team-pending'
  | 'sales-team-today'
  | 'sales-team-overdue'
  | 'sales-team-not-met-2'
  | 'sales-team-not-met-4'
  | 'sales-team-met-last-week'
  | 'sales-team-week'
  | 'sales-team-meetings'
  | 'sales-team-clients-made'
  | 'sales-team-meeting-count'
  | 'sales-team-joined-leads'
  | 'dashboard-list'
  | 'sales-task-details'
  | 'coming-soon'
  | NavigationRoute;

type SalesTaskView = 'all-task' | 'task-to-do' | 'today-task' | 'pending-task' | 'overdue-task' | 'future-3-days' | 'all-leads';

export default function App() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;

    const style = document.createElement('style');
    style.textContent = `
      [id^="team-task-scroll-"], #team-joined-leads-scroll {
        scrollbar-width: thin !important;
        scrollbar-color: #A9BDE1 #EEF3FC !important;
      }
      @supports selector(::-webkit-scrollbar) {
        [id^="team-task-scroll-"], #team-joined-leads-scroll {
          scrollbar-width: auto !important;
          scrollbar-color: auto !important;
        }
      }
      [id^="team-task-scroll-"]::-webkit-scrollbar,
      #team-joined-leads-scroll::-webkit-scrollbar {
        width: 6px;
      }
      [id^="team-task-scroll-"]::-webkit-scrollbar-track,
      #team-joined-leads-scroll::-webkit-scrollbar-track {
        background: #EEF3FC;
        border-radius: 999px;
      }
      [id^="team-task-scroll-"]::-webkit-scrollbar-thumb,
      #team-joined-leads-scroll::-webkit-scrollbar-thumb {
        background: #A9BDE1;
        border-radius: 999px;
        border: 1px solid #EEF3FC;
      }
      [id^="team-task-scroll-"]::-webkit-scrollbar-thumb:hover,
      #team-joined-leads-scroll::-webkit-scrollbar-thumb:hover {
        background: #718FC3;
      }
      [id^="team-task-scroll-"]::-webkit-scrollbar-button,
      #team-joined-leads-scroll::-webkit-scrollbar-button {
        display: none;
        width: 0;
        height: 0;
      }
      @supports (-webkit-touch-callout: none) {
        @media screen and (max-width: 768px) {
          input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]):not([type="submit"]),
          textarea {
            font-size: 16px !important;
          }
        }
      }
    `;
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  return (
    <ThemeProvider>
      <ThemeAwarePaperProvider />
    </ThemeProvider>
  );
}

function ThemeAwarePaperProvider() {
  const { isDark } = useAppTheme();
  const paperTheme = isDark && Platform.OS !== 'web'
    ? {
        ...MD3DarkTheme,
        colors: {
          ...MD3DarkTheme.colors,
          primary: '#60A5FA',
          secondary: '#A78BFA',
          surface: darkPalette.surface,
          surfaceVariant: darkPalette.surfaceRaised,
          background: darkPalette.page,
          onSurface: darkPalette.bodyText,
          onBackground: darkPalette.bodyText,
          outline: darkPalette.border,
        },
      }
    : MD3LightTheme;

  return (
    <PaperProvider theme={paperTheme}>
      <AuthProvider>
        <AppShell />
        <PwaInstallPrompt />
      </AuthProvider>
    </PaperProvider>
  );
}

function AppShell() {
  const { width: viewportWidth } = useWindowDimensions();
  const [businessSelection, setBusinessSelection] = useState<{ period: BusinessPeriod; entries: BusinessEntry[] } | null>(null);
  const [teamMeetingPeriod, setTeamMeetingPeriod] = useState<TeamMeetingPeriod>('today');
  const [dashboardMemberSelection, setDashboardMemberSelection] = useState<{ userKey: string | null; employeeId?: number } | null>(null);
  const [teamTaskEmployeeId, setTeamTaskEmployeeId] = useState<number | undefined>();
  const [teamMeetingCountMode, setTeamMeetingCountMode] = useState<'atLeast' | 'exact'>('atLeast');
  const [teamMeetingNumber, setTeamMeetingNumber] = useState(1);
  const [selectedTeamJoinedMember, setSelectedTeamJoinedMember] = useState<{ employeeId: number; employeeName: string } | null>(null);
  const [crmTab, setCrmTab] = useState<CrmTab>('assign');
  const [coordinatorTab, setCoordinatorTab] = useState<CoordinatorTab>('today');
  const { isDark } = useAppTheme();
  const auth = useAuth();
  const backendRole = auth.user?.role;
  const experience = getRoleExperience(backendRole);
  const [screen, setScreen] = useState<ScreenState>('splash');
  const [message, setMessage] = useState<string | null>(null);
  const [legalPage, setLegalPage] = useState<LegalPageKind | null>(null);
  const [followups, setFollowups] = useState<FollowupItem[]>(defaultFollowupItems);
  const [activeTab, setActiveTab] = useState<TopTabKey>('dashboard');
  const [activeModule, setActiveModule] = useState<ModuleKey>('sales');
  const [comingSoonModule, setComingSoonModule] = useState<string>('Module');
  const [selectedDashboardListId, setSelectedDashboardListId] = useState<DashboardListCard['id'] | null>(null);
  const [selectedDashboardListSelection, setSelectedDashboardListSelection] = useState<DashboardListSelection | null>(null);
  const [leadForm, setLeadForm] = useState<{
    type: 'new-lead' | 'meeting';
    lead?: SalesTask;
  } | null>(null);
  const [selectedSalesTask, setSelectedSalesTask] = useState<SalesTask | null>(null);
  const [clientMeetingTask, setClientMeetingTask] = useState<SalesTask | null>(null);
  const [salesTaskFilter, setSalesTaskFilter] = useState<'Today' | 'Pending' | 'Future 3 Days'>('Today');
  const [salesTaskView, setSalesTaskView] = useState<SalesTaskView>('task-to-do');
  const [salesTaskScreenKey, setSalesTaskScreenKey] = useState(0);
  const clientHistoryReloadCycle = useRef<ClientHistoryReadCycle | undefined>(undefined);
  const screenHistory = useRef<ScreenState[]>([]);
  const fade = useRef(new Animated.Value(0)).current;
  const authenticatedUserKey = auth.isAuthenticated && auth.user
    ? `${auth.user.role}:${auth.user.id}`
    : null;

  const openTaskWorkflowForm = async (task: SalesTask) => {
    setMessage(null);
    if (task.taskKind === 'CLIENT') {
      let scope: number | undefined;
      try {
        scope = clientHistoryService.captureScope();
        // A visible previous result must never authorize an update using stale verification.
        const history = task.clientCode ? await clientHistoryService.refresh(task.clientCode) : undefined;
        if (!clientHistoryService.isCurrentScope(scope)) return;
        const verificationPending = history !== undefined ? hasPendingClientVerification(history) : task.verificationPending === true;
        if (verificationPending) {
          setMessage('Verification is pending for this client. The update form will be available after Process Coordinator verification.');
          return;
        }
        setClientMeetingTask({ ...task, verificationPending });
      } catch (error) {
        if (scope === undefined || clientHistoryService.isCurrentScope(scope)) setMessage(error instanceof Error ? error.message : 'Client verification could not be refreshed. Please retry.');
      }
      return;
    }
    if (task.verificationPending) {
      setMessage('Verification is pending for this prospect. The update form will be available after Process Coordinator verification.');
      return;
    }
    const existingMeetingCode = task.meetingCode?.trim();
    if (existingMeetingCode) {
      const detail = await meetingApi.getMeeting(existingMeetingCode).catch(() => null);
      setLeadForm({
        type: 'meeting',
        lead: { ...task, meetingCode: existingMeetingCode, scheduledAt: detail?.data?.meetingDate ?? task.scheduledAt },
      });
      return;
    }

    const leadId = getTaskLeadIdentifier(task);
    if (!leadId) {
      setMessage('No backend prospect identifier is available for this meeting.');
      return;
    }
    try {
      const meetingCode = await meetingService.resolveActiveMeetingCode(leadId);
      if (!meetingCode) {
        setMessage('No active meeting is available for this prospect.');
        return;
      }
      const detail = await meetingApi.getMeeting(meetingCode).catch(() => null);
      const resolvedTask = { ...task, meetingCode, scheduledAt: detail?.data?.meetingDate ?? task.scheduledAt };
      setSelectedSalesTask((current) => current?.id === task.id ? resolvedTask : current);
      setLeadForm({ type: 'meeting', lead: resolvedTask });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Active meeting could not be loaded.');
    }
  };

  useEffect(() => {
    const isIndividualSalesWorkspace = isSalesWorkspaceExperience(getRoleExperience(backendRole));
    const assignedUserId = isIndividualSalesWorkspace && typeof auth.user?.id === 'number'
      ? auth.user.id
      : null;
    const employeeCode = isIndividualSalesWorkspace
      ? auth.user?.employeeId?.trim() || null
      : null;
    leadSearchService.setAssignedUserScope(assignedUserId, employeeCode);
    meetingService.setEmployeeScope(employeeCode);
    leadService.reset();
    leadSearchService.reset();
    meetingService.reset();
    clientCreatedService.reset();
    setFollowups(defaultFollowupItems);
    setBusinessSelection(null);
    setSelectedDashboardListId(null);
    setSelectedDashboardListSelection(null);
    setSelectedTeamJoinedMember(null);
    setSelectedSalesTask(null);
    setClientMeetingTask(null);
    clientHistoryReloadCycle.current = undefined;
    setLeadForm(null);
    if (isSalesWorkspaceExperience(getRoleExperience(backendRole))) {
      setSalesTaskView('task-to-do');
      setSalesTaskScreenKey(0);
    }
  }, [authenticatedUserKey, backendRole]);

  useEffect(() => {
    Animated.timing(fade, {
      toValue: 1,
      duration: 450,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform?.OS !== 'web',
    }).start();
  }, [fade, screen]);

  useEffect(() => {
    if (!auth.isInitialized) {
      setScreen('splash');
      return;
    }
    if (auth.isAuthenticated && auth.user?.role) {
      if (screen === 'splash' || screen === 'login') {
        setScreen(['SALES_MANAGER', 'RELATIONSHIP_MANAGER', 'SALES_COORDINATOR'].includes(auth.user.role)
          ? 'dashboard'
          : isSalesWorkspaceExperience(experience) ? 'leads' : 'dashboard');
      }
      return;
    }
    if (screen !== 'login') {
      screenHistory.current = [];
      setScreen('login');
    }
  }, [auth.isAuthenticated, auth.isInitialized, auth.user?.role, experience, screen]);

  useEffect(() => {
    if (isSalesWorkspaceExperience(experience)) {
      setActiveModule('sales');
    }
  }, [experience]);

  useEffect(() => {
    if (screen === 'dashboard' || screen === 'dashboard-list') setActiveTab('dashboard');
    if (screen === 'reports') setActiveTab('reports');
    if (screen === 'users-roles') setActiveTab('users-roles');
    if (screen === 'team-mapping') setActiveTab('team-mapping');
    if (screen === 'leads' || screen === 'lead-details' || screen === 'add-followup' || screen === 'sales-task-details') setActiveTab('all-tasks');
    if (screen === 'coming-soon') setActiveTab('dashboard');
  }, [screen]);

  const navigate = (next: ScreenState) => {
    setMessage(null);
    if (screen !== next) {
      screenHistory.current.push(screen);
    }
    setScreen(next);
  };

  const returnToDashboard = useCallback(() => {
    screenHistory.current = [];
    setMessage(null);
    setActiveModule('sales');
    setActiveTab('dashboard');
    setCoordinatorTab('today');
    setCrmTab('assign');
    setBusinessSelection(null);
    setSelectedDashboardListId(null);
    setSelectedDashboardListSelection(null);
    setSelectedTeamJoinedMember(null);
    setSelectedSalesTask(null);
    setLeadForm(null);
    setClientMeetingTask(null);
    setLegalPage(null);
    setScreen('dashboard');
  }, []);

  const goBack = () => {
    setMessage(null);
    const previous = screenHistory.current.pop();
    if (previous) {
      setScreen(previous);
    }
  };

  useEffect(() => {
    if (Platform.OS !== 'web' || screen !== 'dashboard-list'
      || !selectedDashboardListSelection?.meetingStatusCategory) return;
    const handleBrowserBack = () => {
      setSelectedDashboardListId(null);
      setSelectedDashboardListSelection(null);
      goBack();
    };
    window.addEventListener('popstate', handleBrowserBack);
    return () => window.removeEventListener('popstate', handleBrowserBack);
  }, [screen, selectedDashboardListSelection?.meetingStatusCategory]);

  const backFromMeetingStatusList = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.history.state?.meetingStatusListing) {
      window.history.back();
      return;
    }
    setSelectedDashboardListId(null);
    setSelectedDashboardListSelection(null);
    goBack();
  };

  const openLegalPage = (next: LegalPageKind) => {
    setMessage(null);
    setLegalPage(next);
  };

  const runAction = async (action: () => Promise<unknown>, next?: ScreenState) => {
    setMessage(null);
    try {
      await action();
      if (next) {
        setScreen(next);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Something went wrong.');
    }
  };

  const handleLogout = () => {
    void runAction(() => auth.logout(), 'login');
  };

  const submitNewLead = async (request: CreateLeadRequest) => {
    await leadService.createLead(request);
    return leadService.getState().success ?? 'Prospect created successfully.';
  };

  const submitMeeting = async (form: MeetingFormSubmission) => {
    const task = leadForm?.lead;
    if (!task) throw new Error('Prospect task is unavailable.');
    const meetingCode = form.meetingCode?.trim() || task.meetingCode?.trim() || null;
    if (!meetingCode) {
      throw new Error('No active meeting is available for this prospect. Please refresh and try again.');
    }
    const submission = toMeetingWorkflow({ ...form, meetingCode });
    await meetingService.submitWorkflow(submission.meetingCode, submission.workflow);
    if (form.leadStatus === 'Converted as Client' || form.leadStatus === 'Already Blueant Client') {
      const leadIdentity = {
        leadId: task.leadId,
        leadCode: task.leadCode,
        uniqueLeadId: task.uniqueLeadId,
      };
      leadSearchService.hideLeadFromTasks(leadIdentity);
      meetingService.hideLeadFromTasks(leadIdentity);
    }
    await leadSearchService.loadLeads();
    return 'Meeting submitted successfully.';
  };

  const content = useMemo(() => {
    const roleNavigation = getRoleNavigationConfig(backendRole);
    const topTabs = getTopTabsForExperience(experience);
    const moduleItems = getModuleItemsForExperience(experience);
    const salesPersonMenu = [
      { key: 'dashboard', label: 'Dashboard' },
      { key: 'all-task', label: backendRole === 'SALES_MANAGER' ? 'All Prospect' : 'All Task' },
      { key: 'task-to-do', label: 'Total Task Due' },
      { key: 'today-task', label: "Today's Task" },
      { key: 'pending-task', label: 'Pending Task' },
      { key: 'future-3-days', label: 'Upcoming Meetings' },
      ...(backendRole === 'SALES_MANAGER' ? [] : [{ key: 'all-leads', label: 'All Prospects' }]),
      ...(backendRole === 'RELATIONSHIP_MANAGER' || backendRole === 'SALES_COORDINATOR' ? [{ key: 'all-clients', label: 'All Clients' }] : []),
      { key: 'profile', label: 'My Profile' },
    ] as const;
    const onSalesPersonMenuSelect = (key: string) => {
      if (key === 'dashboard') {
        setActiveTab('dashboard');
        navigate('dashboard');
        return;
      }
      if (key === 'all-clients') {
        setActiveTab('all-tasks');
        navigate('client-work-follow');
        return;
      }
      const taskView = key as SalesTaskView;
      if (!['all-task', 'task-to-do', 'today-task', 'pending-task', 'future-3-days', 'all-leads'].includes(taskView)) return;
      if (key === 'today-task') setSalesTaskFilter('Today');
      if (key === 'pending-task') setSalesTaskFilter('Pending');
      if (key === 'future-3-days') setSalesTaskFilter('Future 3 Days');
      setSalesTaskView(taskView);
      if (taskView === 'all-leads') setSalesTaskScreenKey((current) => current + 1);
      setActiveTab('all-tasks');
      navigate('leads');
    };
    const currentDate = new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date());

    const renderShell = (children: ReactNode, options: {
      salesMenu?: boolean;
      scrollable?: boolean;
      bare?: boolean;
      headerOnly?: boolean;
      contentPaddingHorizontal?: number;
      onModulePress?: (module: ModuleItem) => void;
    } = {}) => (
      <ErpShell
        currentDate={currentDate}
        onLogoPress={returnToDashboard}
        {...(!options.bare ? {
          tabs: options.headerOnly ? [] : topTabs,
          activeTab,
          onTabPress: (tab: TopTabItem) => { setActiveTab(tab.key); navigate(tab.route); },
        } : {})}
        hideNavigation={options.headerOnly}
        {...(experience === 'CRM_ONBOARDING' && viewportWidth < 768
          ? { salesPersonMenu: [...CRM_TABS.map(item => ({ key: item.key, label: item.label })), { key: 'profile', label: 'My Profile' }], onSalesPersonMenuSelect: (key: string) => { if (CRM_TABS.some(item => item.key === key)) { setCrmTab(key as CrmTab); navigate('dashboard'); } } }
          : experience === 'SALES_COORDINATOR' && viewportWidth < 760
          ? { salesPersonMenu: [...COORDINATOR_TABS.map(item => ({ key: item.key, label: item.label })), { key: 'profile', label: 'My Profile' }], onSalesPersonMenuSelect: (key: string) => { if (COORDINATOR_TABS.some(item => item.key === key)) { setCoordinatorTab(key as CoordinatorTab); navigate('dashboard'); } } }
          : options.salesMenu && isSalesWorkspaceExperience(experience)
            ? { salesPersonMenu, onSalesPersonMenuSelect }
            : {})}
        contentScrollable={options.scrollable}
        contentPaddingHorizontal={options.contentPaddingHorizontal}
        onLogout={handleLogout}
        modules={options.headerOnly ? [] : moduleItems}
        activeModule={activeModule}
        onModulePress={options.onModulePress ?? ((module) => {
          setActiveModule(module.key);
          if (module.key === 'sales') {
            navigate('dashboard');
            return;
          }
          setComingSoonModule(module.label);
          navigate('coming-soon');
        })}
      >
        {children}
      </ErpShell>
    );

    const clientRole = backendRole === 'RELATIONSHIP_MANAGER' || backendRole === 'SALES_COORDINATOR';
    const returningList = screen === 'sales-task-details' ? screenHistory.current[screenHistory.current.length - 1] : screen;
    if (backendRole === 'RM_TL' && auth.user && ['rm-team-clients', 'rm-team-prospects', 'rm-team-not-met-8w', 'rm-team-not-met-12w', 'rm-team-met-last-week'].includes(returningList ?? '') && (screen === returningList || screen === 'sales-task-details')) {
      return renderShell(<View style={{ flex: 1, minHeight: 0 }}>
        <View style={{ flex: 1, minHeight: 0, display: screen === 'sales-task-details' ? 'none' : 'flex' }}>
          <RmTeamTotalListScreen key={`${authenticatedUserKey}:${returningList}:${teamTaskEmployeeId ?? 'all'}`} userId={auth.user.id} kind={returningList === 'rm-team-clients' ? 'clients' : returningList === 'rm-team-not-met-8w' ? 'notMet8w' : returningList === 'rm-team-not-met-12w' ? 'notMet12w' : returningList === 'rm-team-met-last-week' ? 'metLastWeek' : 'prospects'} employeeId={teamTaskEmployeeId} onBack={goBack} onOpenDetails={task => { setSelectedSalesTask(task); navigate('sales-task-details'); }} />
        </View>
        {screen === 'sales-task-details' && selectedSalesTask ? selectedSalesTask.taskKind === 'CLIENT' ? <RmTeamClientDetailScreen key={`${authenticatedUserKey}:${selectedSalesTask.id}`} client={selectedSalesTask} onBack={goBack} /> : <SalesManagerLeadDetailScreen key={`${authenticatedUserKey}:${selectedSalesTask.id}`} lead={selectedSalesTask} onBack={goBack} /> : null}
      </View>, { headerOnly: true, scrollable: false });
    }
    if (backendRole === 'SM_TL' && (['sales-team-prospects', 'sales-team-pending', 'sales-team-today', 'sales-team-overdue', 'sales-team-not-met-2', 'sales-team-not-met-4', 'sales-team-met-last-week', 'sales-team-week', 'sales-team-meetings', 'sales-team-clients-made', 'sales-team-meeting-count', 'sales-team-joined-leads'].includes(screen) || (screen === 'sales-task-details' && ['sales-team-prospects', 'sales-team-pending', 'sales-team-today', 'sales-team-overdue', 'sales-team-not-met-2', 'sales-team-not-met-4', 'sales-team-met-last-week', 'sales-team-week', 'sales-team-meetings', 'sales-team-clients-made', 'sales-team-meeting-count', 'sales-team-joined-leads'].includes(returningList ?? '')))) {
      return renderShell(<View style={{ flex: 1, minHeight: 0 }}>
        <View style={{ flex: 1, minHeight: 0, display: screen === 'sales-task-details' ? 'none' : 'flex' }}>
          {returningList === 'sales-team-joined-leads' ? selectedTeamJoinedMember ? <SalesTeamJoinedLeadsScreen key={`${authenticatedUserKey}:${selectedTeamJoinedMember.employeeId}`} userId={auth.user?.id} employeeId={selectedTeamJoinedMember.employeeId} employeeName={selectedTeamJoinedMember.employeeName} onBack={goBack} onOpenDetails={(task) => { setSelectedSalesTask(task); navigate('sales-task-details'); }} /> : null
            : returningList === 'sales-team-meeting-count' ? <SalesTeamMeetingCountScreen key={`${authenticatedUserKey}:${teamMeetingNumber}`} userId={auth.user?.id} employeeId={teamTaskEmployeeId} meetingCountMode={teamMeetingCountMode} meetingNumber={teamMeetingNumber} onBack={goBack} onOpenDetails={(task) => { setSelectedSalesTask(task); navigate('sales-task-details'); }} />
            : returningList === 'sales-team-meetings' || returningList === 'sales-team-clients-made' ? <SalesTeamMeetingsScreen key={`${authenticatedUserKey}:${teamTaskEmployeeId ?? 'all'}`} initialSmEmployeeId={teamTaskEmployeeId} userId={auth.user?.id} kind={returningList === 'sales-team-clients-made' ? 'clients' : 'meetings'} period={teamMeetingPeriod} onPeriodChange={setTeamMeetingPeriod} onBack={goBack} onOpenDetails={(task) => { setSelectedSalesTask(task); navigate('sales-task-details'); }} />
              : <SalesTeamProspectsScreen key={`${authenticatedUserKey}:${returningList}`} userId={auth.user?.id} initialSmEmployeeId={teamTaskEmployeeId} mode={returningList === 'sales-team-not-met-2' ? 'notMet2' : returningList === 'sales-team-not-met-4' ? 'notMet4' : returningList === 'sales-team-met-last-week' ? 'metLastWeek' : returningList === 'sales-team-week' ? 'week' : returningList === 'sales-team-pending' ? 'pending' : returningList === 'sales-team-today' ? 'today' : returningList === 'sales-team-overdue' ? 'overdue' : 'all'} onBack={goBack} onOpenDetails={(task) => { setSelectedSalesTask(task); navigate('sales-task-details'); }} />}
        </View>
        {screen === 'sales-task-details' && selectedSalesTask ? <SalesManagerLeadDetailScreen key={`${authenticatedUserKey}:${selectedSalesTask.id}`} lead={selectedSalesTask} onBack={goBack} /> : null}
      </View>, { headerOnly: true, scrollable: false, contentPaddingHorizontal: viewportWidth < 768 ? 0 : undefined });
    }
    // Keep only the originating RM/SC list alive during Details. Other routes and
    // explicit menu changes retain their existing mount/key lifecycle.
    if (clientRole && (screen === 'leads' || screen === 'client-work-follow' || screen === 'sales-task-details')
      && (returningList === 'leads' || returningList === 'client-work-follow')) {
      return renderShell(<View style={{ flex: 1, minHeight: 0 }}>
        <View style={{ flex: 1, minHeight: 0, display: screen === 'sales-task-details' ? 'none' : 'flex' }}>
          {returningList === 'leads' ? <SalesManagerTasksScreen
              historyCycle={clientHistoryReloadCycle.current}
              active={screen === 'leads'}
              includeClientTasks={backendRole === 'RELATIONSHIP_MANAGER' || backendRole === 'SALES_COORDINATOR'}
              key={backendRole === 'RELATIONSHIP_MANAGER' || backendRole === 'SALES_COORDINATOR' ? `${authenticatedUserKey}:${salesTaskScreenKey}` : salesTaskScreenKey}
              initialTaskType={salesTaskFilter}
              allTaskMode={salesTaskView === 'all-task'}
              taskToDoMode={salesTaskView === 'task-to-do'}
              todaysTaskMode={salesTaskView === 'today-task'}
              pendingTaskMode={salesTaskView === 'pending-task' || salesTaskView === 'overdue-task'}
              overdueTaskMode={salesTaskView === 'overdue-task'}
              future3DaysTaskMode={salesTaskView === 'future-3-days'}
              allLeadsMode={salesTaskView === 'all-leads'}
              onCreateNewLead={() => setLeadForm({ type: 'new-lead' })}
              onUpdateMeeting={(lead) => void openTaskWorkflowForm(lead)}
              onOpenLeadDetails={(lead) => {
                setSelectedSalesTask(lead);
                navigate('sales-task-details');
              }}
            /> : <ClientWorkFollowScreen
            historyCycle={clientHistoryReloadCycle.current}
            active={screen === 'client-work-follow'}
            key={authenticatedUserKey}
            refreshKey={salesTaskScreenKey}
            onUpdateMeeting={(client) => void openTaskWorkflowForm(client)}
            onOpenDetails={(client) => {
              setSelectedSalesTask(client);
              navigate('sales-task-details');
            }}
          />}
        </View>
        {screen === 'sales-task-details' && selectedSalesTask ? <SalesManagerLeadDetailScreen
            key={selectedSalesTask.taskKind === 'CLIENT' ? `${authenticatedUserKey}:${selectedSalesTask.clientCode}` : undefined}
            lead={selectedSalesTask}
            onBack={goBack}
            onUpdateMeeting={(lead) => void openTaskWorkflowForm(lead)}
          /> : null}
      </View>, { salesMenu: true, scrollable: false, onModulePress: screen === 'sales-task-details' || returningList === 'client-work-follow' ? (module) => { setActiveModule(module.key); navigate('dashboard'); } : undefined });
    }

    switch (screen) {
      case 'splash':
        return <SplashScreen />;
      case 'login':
        return (
          <LoginScreen
            onLogin={(credentials: LoginFormValues) => {
              void runAction(() => auth.login(credentials));
            }}
            onForgotPassword={(credentials) => auth.forgotPassword(credentials)}
            onResetPassword={(credentials) => auth.resetPassword(credentials)}
            onHelp={() => openLegalPage('help')}
            onContact={() => openLegalPage('contact')}
            onPrivacyPolicy={() => openLegalPage('privacyPolicy')}
            onTerms={() => openLegalPage('terms')}
            loading={auth.isLoading || auth.isRefreshing}
            errorMessage={message ?? auth.error}
            successMessage={auth.success}
          />
        );
      case 'business-list':
        return renderShell(businessSelection ? <BusinessGeneratedListScreen {...businessSelection} onBack={goBack} /> : null, { salesMenu: true, scrollable: false });
      case 'sales-team-today':
      case 'sales-team-clients-made':
      case 'sales-team-meeting-count':
      case 'sales-team-joined-leads':
      case 'sales-team-meetings':
      case 'sales-team-not-met-2':
      case 'sales-team-not-met-4':
      case 'sales-team-met-last-week':
      case 'sales-team-week':
      case 'sales-team-overdue':
      case 'sales-team-pending':
      case 'sales-team-prospects':
        return renderShell(null, { headerOnly: true, scrollable: false });
      case 'rm-team-clients':
      case 'rm-team-prospects':
      case 'rm-team-not-met-8w':
      case 'rm-team-not-met-12w':
      case 'rm-team-met-last-week':
        return null;
      case 'dashboard':
        if (backendRole === 'RM_TL' && auth.user) {
          return renderShell(<SalesTeamLeaderDashboard key={authenticatedUserKey} user={auth.user} uiOnly initialEmployeeId={dashboardMemberSelection?.userKey === authenticatedUserKey ? dashboardMemberSelection.employeeId : undefined} onSelectEmployee={employeeId => setDashboardMemberSelection({ userKey: authenticatedUserKey, employeeId })} onOpenTotalClients={employeeId => { setTeamTaskEmployeeId(employeeId); navigate('rm-team-clients'); }} onOpenProspects={employeeId => { setTeamTaskEmployeeId(employeeId); navigate('rm-team-prospects'); }} onOpenNotMet8w={employeeId => { setTeamTaskEmployeeId(employeeId); navigate('rm-team-not-met-8w'); }} onOpenNotMet12w={employeeId => { setTeamTaskEmployeeId(employeeId); navigate('rm-team-not-met-12w'); }} onOpenMetLastWeek={employeeId => { setTeamTaskEmployeeId(employeeId); navigate('rm-team-met-last-week'); }} onOpenTask={() => {}} onOpenMeetings={() => {}} onOpenClients={() => {}} onOpenMeetingCount={() => {}} onOpenJoinedLeads={() => {}} />, { headerOnly: true });
        }
        if (backendRole === 'SM_TL' && auth.user) {
          return renderShell(<SalesTeamLeaderDashboard key={authenticatedUserKey} user={auth.user} initialEmployeeId={dashboardMemberSelection?.userKey === authenticatedUserKey ? dashboardMemberSelection.employeeId : undefined} onSelectEmployee={employeeId => setDashboardMemberSelection({ userKey: authenticatedUserKey, employeeId })} onOpenProspects={(employeeId) => { setTeamTaskEmployeeId(employeeId); navigate('sales-team-prospects'); }} onOpenClients={(period, employeeId) => { setTeamTaskEmployeeId(employeeId); setTeamMeetingPeriod(period); navigate('sales-team-clients-made'); }} onOpenMeetings={(period, employeeId) => { setTeamTaskEmployeeId(employeeId); setTeamMeetingPeriod(period); navigate('sales-team-meetings'); }} onOpenMeetingCount={(meetingNumber, employeeId, mode = 'atLeast') => { setTeamMeetingCountMode(mode); setTeamTaskEmployeeId(employeeId); setTeamMeetingNumber(meetingNumber); navigate('sales-team-meeting-count'); }} onOpenJoinedLeads={(member) => { setSelectedTeamJoinedMember({ employeeId: member.employeeId, employeeName: member.employeeName }); navigate('sales-team-joined-leads'); }} onOpenTask={(mode, employeeId) => { setTeamTaskEmployeeId(employeeId); navigate(mode === 'notMet2' ? 'sales-team-not-met-2' : mode === 'notMet4' ? 'sales-team-not-met-4' : mode === 'metLastWeek' ? 'sales-team-met-last-week' : mode === 'week' ? 'sales-team-week' : mode === 'today' ? 'sales-team-today' : mode === 'overdue' ? 'sales-team-overdue' : 'sales-team-pending'); }} />, { headerOnly: true });
        }
        if (backendRole === 'SM_TL' || backendRole === 'SM_HEAD') {
          return renderShell(null, { headerOnly: true, scrollable: false });
        }
        return renderShell(
          experience === 'SALES_COORDINATOR' ? (
            <SalesCoordinatorScreen permissions={auth.user?.permissions} activeTab={coordinatorTab} onTabChange={setCoordinatorTab} />
          ) : experience === 'CRM_ONBOARDING' ? (
            <CrmOnboardingScreen activeTab={crmTab} onTabChange={setCrmTab} />
          ) : activeModule === 'sales' ? (
            <DashboardScreen
              role={roleNavigation.role}
              experience={experience}
              title={roleNavigation.title}
              subtitle={roleNavigation.subtitle}
              menuItems={roleNavigation.menuItems}
              user={auth.user}
              onMenuItemPress={(item) => navigate(item.route)}
              onLogout={() => runAction(() => auth.logout(), 'login')}
              onOpenBusiness={(period, entries) => { setBusinessSelection({ period, entries }); navigate('business-list'); }}
              onOpenDashboardList={(listId, selection) => {
                setSelectedDashboardListId(listId);
                setSelectedDashboardListSelection(selection ?? null);
                navigate('dashboard-list');
              }}
              onOpenMeetingStatus={(category) => {
                setSelectedDashboardListId('meeting-status-list');
                setSelectedDashboardListSelection({ meetingStatusCategory: category });
                if (Platform.OS === 'web' && typeof window !== 'undefined') {
                  window.history.pushState({ meetingStatusListing: true }, '', window.location.href);
                }
                navigate('dashboard-list');
              }}
              onOpenTaskFilter={(filter) => {
                setSalesTaskView(filter === 'Today' ? 'today-task' : filter === 'Pending' ? 'pending-task' : filter === 'Overdue' ? 'overdue-task' : filter === 'Task To Do' ? 'task-to-do' : filter === 'Future 3 Days' ? 'future-3-days' : 'all-task');
                if (filter === 'Today' || filter === 'Pending' || filter === 'Future 3 Days') setSalesTaskFilter(filter);
                setSalesTaskScreenKey((current) => current + 1);
                navigate('leads');
              }}
            />
          ) : (
            <ComingSoon title={comingSoonModule} />
          ),
          { salesMenu: true, scrollable: experience !== 'SALES_COORDINATOR' && experience !== 'CRM_ONBOARDING' }
        );
      case 'dashboard-list': {
        const selectedList = selectedDashboardListId === 'client-contact-cycle-list'
          ? { ...meetingNumberListData, id: 'client-contact-cycle-list' as const }
          : selectedDashboardListId === 'meeting-number-list'
          ? meetingNumberListData
          : selectedDashboardListId === 'meeting-status-list' && selectedDashboardListSelection?.meetingStatusCategory
            ? meetingStatusListCard(selectedDashboardListSelection.meetingStatusCategory)
            : selectedDashboardListId === 'other-meeting-list' ? otherMeetingListCard : dashboardListsData.find((list) => list.id === selectedDashboardListId);
        if (!selectedList) {
          return null;
        }

        return renderShell(
          selectedList.id === 'client-contact-cycle-list' && selectedDashboardListSelection?.contactCycle
            ? <ClientContactCycleListScreen key={JSON.stringify(selectedDashboardListSelection.contactCycle)}
                selection={selectedDashboardListSelection.contactCycle} employeeCode={auth.user?.employeeId} onBack={goBack}
                onOpenDetails={(task) => { setSelectedSalesTask(task); navigate('sales-task-details'); }} />
            : selectedList.id === 'meeting-status-list' && selectedDashboardListSelection?.meetingStatusCategory && (auth.user?.role === 'RELATIONSHIP_MANAGER' || auth.user?.role === 'SALES_COORDINATOR')
            ? <ClientMeetingStatusListScreen employeeCode={auth.user?.employeeId} category={selectedDashboardListSelection.meetingStatusCategory} onBack={backFromMeetingStatusList} />
            : (selectedList.id === 'meeting-done-list' || selectedList.id === 'meeting-number-list') && (auth.user?.role === 'RELATIONSHIP_MANAGER' || auth.user?.role === 'SALES_COORDINATOR')
              ? <ClientConductedMeetingListScreen
                key={`${selectedList.id}:${selectedDashboardListSelection?.period ?? ''}:${selectedDashboardListSelection?.meetingNumber ?? ''}`}
                list={selectedList} employeeCode={auth.user?.employeeId}
                onOpenDetails={(task) => { setSelectedSalesTask(task); navigate('sales-task-details'); }}
                initialPeriod={selectedDashboardListSelection?.period} meetingNumber={selectedDashboardListSelection?.meetingNumber}
                onBack={goBack} />
            : selectedList.id === 'other-meeting-list' ? <OtherMeetingsListScreen employeeCode={auth.user?.employeeId} fullName={auth.user?.fullName} onBack={goBack} /> : <DashboardListScreen
            key={`${selectedList.id}:${selectedDashboardListSelection?.period ?? ''}:${selectedDashboardListSelection?.meetingNumber ?? ''}`}
            list={selectedList}
            includeClientMeetings={auth.user?.role === 'RELATIONSHIP_MANAGER' || auth.user?.role === 'SALES_COORDINATOR'}
            userId={typeof auth.user?.id === 'number' ? auth.user.id : undefined}
            employeeCode={auth.user?.employeeId}
            initialPeriod={selectedDashboardListSelection?.period}
            meetingCountMode={selectedDashboardListSelection?.meetingCountMode}
            meetingNumber={selectedDashboardListSelection?.meetingNumber}
            meetingStatusCategory={selectedDashboardListSelection?.meetingStatusCategory}
            onOpenDetails={(task) => { setSelectedSalesTask(task); navigate('sales-task-details'); }}
            onBack={selectedDashboardListSelection?.meetingStatusCategory ? backFromMeetingStatusList : goBack}
          />,
          { salesMenu: true, scrollable: false, onModulePress: (module) => { setActiveModule(module.key); navigate('dashboard'); } }
        );
      }
      case 'reports':
        return renderShell(
          <ReportsScreen />,
          { onModulePress: (module) => { setActiveModule(module.key); if (module.key === 'sales') { navigate('reports'); return; } setComingSoonModule(module.label); navigate('coming-soon'); } }
        );
      case 'users-roles':
        return renderShell(<UsersRolesScreen />);
      case 'team-mapping':
        return renderShell(<TeamMappingScreen />);
      case 'leads':
        return renderShell(
          experience === 'CRM_ONBOARDING' ? (
            <CrmOnboardingScreen activeTab={crmTab} onTabChange={setCrmTab} />
          ) : isSalesWorkspaceExperience(experience) ? (
            <SalesManagerTasksScreen
              historyCycle={clientHistoryReloadCycle.current}
              includeClientTasks={backendRole === 'RELATIONSHIP_MANAGER' || backendRole === 'SALES_COORDINATOR'}
              key={backendRole === 'RELATIONSHIP_MANAGER' || backendRole === 'SALES_COORDINATOR' ? `${authenticatedUserKey}:${salesTaskScreenKey}` : salesTaskScreenKey}
              initialTaskType={salesTaskFilter}
              allTaskMode={salesTaskView === 'all-task'}
              taskToDoMode={salesTaskView === 'task-to-do'}
              todaysTaskMode={salesTaskView === 'today-task'}
              pendingTaskMode={salesTaskView === 'pending-task' || salesTaskView === 'overdue-task'}
              overdueTaskMode={salesTaskView === 'overdue-task'}
              future3DaysTaskMode={salesTaskView === 'future-3-days'}
              allLeadsMode={salesTaskView === 'all-leads'}
              onCreateNewLead={() => setLeadForm({ type: 'new-lead' })}
              onUpdateMeeting={(lead) => void openTaskWorkflowForm(lead)}
              onOpenLeadDetails={(lead) => {
                setSelectedSalesTask(lead);
                navigate('sales-task-details');
              }}
            />
          ) : (
            <LeadScreen onOpenLeadDetails={() => navigate('lead-details')} />
          ),
          { salesMenu: true, scrollable: !isSalesWorkspaceExperience(experience) && experience !== 'CRM_ONBOARDING' }
        );
      case 'client-work-follow':
        return renderShell(
          <ClientWorkFollowScreen
            historyCycle={clientHistoryReloadCycle.current}
            key={authenticatedUserKey}
            refreshKey={salesTaskScreenKey}
            onUpdateMeeting={(client) => void openTaskWorkflowForm(client)}
            onOpenDetails={(client) => {
              setSelectedSalesTask(client);
              navigate('sales-task-details');
            }}
          />,
          { salesMenu: true, scrollable: false, onModulePress: (module) => { setActiveModule(module.key); navigate('dashboard'); } }
        );
      case 'assigned-tasks':
        return renderShell(
          <AssignedLeadsScreen />,
          { salesMenu: true, scrollable: false, onModulePress: () => navigate('dashboard') }
        );
      case 'sales-task-details':
        if (!selectedSalesTask) return null;
        return renderShell(
          <SalesManagerLeadDetailScreen
            key={selectedSalesTask.taskKind === 'CLIENT' ? `${authenticatedUserKey}:${selectedSalesTask.clientCode}` : undefined}
            lead={selectedSalesTask}
            onBack={goBack}
            onUpdateMeeting={(lead) => void openTaskWorkflowForm(lead)}
          />,
          { salesMenu: true, scrollable: false, onModulePress: (module) => { setActiveModule(module.key); navigate('dashboard'); } }
        );
      case 'lead-details':
        return renderShell(<LeadDetailsScreen onBack={goBack} followups={followups} onAddFollowup={() => navigate('add-followup')} />);
      case 'add-followup':
        return renderShell(
          <AddFollowupScreen
            onCancel={goBack}
            onSave={(followup) => {
              setFollowups((current) => [followup, ...current]);
            }}
          />
        );
      case 'coming-soon':
        return renderShell(
          <ComingSoon title={comingSoonModule} />,
          { bare: true }
        );
      default:
        return null;
    }
  }, [businessSelection, crmTab, coordinatorTab, viewportWidth, activeModule, activeTab, auth, backendRole, comingSoonModule, experience, followups, message, salesTaskFilter, salesTaskScreenKey, salesTaskView, screen, selectedDashboardListId, selectedDashboardListSelection, selectedSalesTask]);

  return (
    <SafeAreaView style={[styles.root, isDark && Platform.OS !== 'web' && styles.rootDark]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={isDark ? darkPalette.page : theme.colors.secondary} />
      <Animated.View style={[styles.animatedShell, { opacity: fade }]}>
        {content}
        <LegalDocsScreen
          kind={legalPage}
          onClose={() => setLegalPage(null)}
          onNavigate={(next) => setLegalPage(next)}
        />
        <Modal
          transparent
          visible={Boolean(leadForm)}
          animationType="fade"
          onRequestClose={() => setLeadForm(null)}
        >
          <Pressable preserveLayout style={styles.newLeadBackdrop} onPress={() => setLeadForm(null)}>
            <Pressable preserveLayout style={styles.newLeadModal} onPress={() => {}}>
              {leadForm ? (
                <LeadWorkflowForm
                  key={`${leadForm.type}-${leadForm.lead?.id ?? 'new'}-${backendRole ?? 'unknown'}`}
                  type={leadForm.type}
                  lead={leadForm.lead}
                  role={backendRole}
                  onClose={() => setLeadForm(null)}
                  onSubmit={leadForm.type === 'new-lead' ? submitNewLead : submitMeeting}
                />
              ) : null}
            </Pressable>
          </Pressable>
        </Modal>
        <Modal transparent visible={Boolean(clientMeetingTask)} animationType="fade" onRequestClose={() => setClientMeetingTask(null)}>
          <Pressable preserveLayout style={styles.newLeadBackdrop} onPress={() => setClientMeetingTask(null)}>
            <Pressable preserveLayout style={styles.newLeadModal} onPress={() => {}}>
              {clientMeetingTask ? <ClientMeetingScheduleForm role={backendRole ?? undefined} client={clientMeetingTask} onClose={() => setClientMeetingTask(null)} onSuccess={(cycle) => { clientHistoryReloadCycle.current = cycle; setClientMeetingTask(null); setSalesTaskScreenKey((current) => current + 1); }} /> : null}
            </Pressable>
          </Pressable>
        </Modal>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  rootDark: {
    backgroundColor: darkPalette.page,
  },
  animatedShell: {
    flex: 1,
  },
  newLeadBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
  },
  newLeadModal: {
      width: '100%',
      maxWidth: 470,
      height: '92%',
      maxHeight: 900,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.42)',
      borderRadius: 20,
      backgroundColor: '#F8FAFC',
      elevation: 20,
      ...platformShadow({ shadowColor: '#000000',
          shadowOpacity: 0.3,
          shadowRadius: 34,
          shadowOffset: { width: 0, height: 16 } })
  },
});
